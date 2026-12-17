import SwiftUI
import Capacitor
import AdMobPlugin

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        FileWingController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

import UIKit
import AVFoundation
import VisionKit
import Vision

final class FileWingController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        // Keep a static reference even when release linking strips runtime-only classes.
        if let bridge, bridge.plugin(withName: "AdMob") == nil {
            bridge.registerPluginInstance(AdMobPlugin())
        }
        bridge?.registerPluginInstance(PaperPlugin())
        bridge?.registerPluginInstance(NoAdsPlugin())
    }
}

@objc(PaperPlugin)
public final class PaperPlugin: CAPPlugin, CAPBridgedPlugin, VNDocumentCameraViewControllerDelegate {
    public let identifier = "PaperPlugin"
    public let jsName = "FileWingPaper"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "resizeVideo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "scan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recognize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "choosePrinter", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "printFile", returnType: CAPPluginReturnPromise)
    ]
    private var pending: CAPPluginCall?
    private var preferredPrinter: UIPrinter?

    @objc func resizeVideo(_ call: CAPPluginCall) {
        let presets = [480: AVAssetExportPreset640x480, 720: AVAssetExportPreset1280x720, 1080: AVAssetExportPreset1920x1080]
        guard let preset = presets[call.getInt("height") ?? 0],
              let raw = call.getString("data"), let data = Data(base64Encoded: raw) else {
            call.reject("Invalid video")
            return
        }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let source = folder.appendingPathComponent("source.mp4")
        let dest = folder.appendingPathComponent("export.mp4")
        func clean() { try? FileManager.default.removeItem(at: folder) }
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try data.write(to: source)
            let asset = AVURLAsset(url: source)
            guard let session = AVAssetExportSession(asset: asset, presetName: preset),
                  session.supportedFileTypes.contains(.mp4) else {
                clean()
                call.reject("Unsupported MP4 preset")
                return
            }
            session.outputURL = dest
            session.outputFileType = .mp4
            session.shouldOptimizeForNetworkUse = true
            session.exportAsynchronously {
                defer { clean() }
                guard session.status == .completed, let result = try? Data(contentsOf: dest) else {
                    call.reject(session.error?.localizedDescription ?? "MP4 export failed")
                    return
                }
                call.resolve(["data": result.base64EncodedString()])
            }
        } catch {
            clean()
            call.reject(error.localizedDescription)
        }
    }

    @objc func scan(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard VNDocumentCameraViewController.isSupported,
                  let host = self.bridge?.viewController,
                  self.pending == nil, host.presentedViewController == nil else {
                call.reject("Camera unavailable")
                return
            }
            self.pending = call
            let camera = VNDocumentCameraViewController()
            camera.delegate = self
            camera.isModalInPresentation = true
            host.present(camera, animated: true)
        }
    }

    public func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
        let call = pending
        pending = nil
        controller.dismiss(animated: true) { call?.resolve(["pages": [String]()]) }
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
        let call = pending
        pending = nil
        controller.dismiss(animated: true) { call?.reject(error.localizedDescription) }
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
        let call = pending
        pending = nil
        controller.dismiss(animated: true) {
            guard scan.pageCount <= 20 else { call?.reject("20 pages maximum"); return }
            DispatchQueue.global(qos: .userInitiated).async {
                var pages: [String] = []
                for index in 0..<scan.pageCount {
                    let page: String? = autoreleasepool {
                        let image = scan.imageOfPage(at: index)
                        let scale = min(1, 2200 / max(image.size.width, image.size.height))
                        let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
                        let format = UIGraphicsImageRendererFormat()
                        format.scale = 1
                        format.opaque = true
                        return UIGraphicsImageRenderer(size: size, format: format).jpegData(withCompressionQuality: 0.88) { _ in
                            image.draw(in: CGRect(origin: .zero, size: size))
                        }.base64EncodedString()
                    }
                    if let page = page { pages.append(page) }
                }
                call?.resolve(["pages": pages])
            }
        }
    }

    @objc func recognize(_ call: CAPPluginCall) {
        guard let encoded = call.getString("image"), let data = Data(base64Encoded: encoded) else {
            call.reject("Invalid image")
            return
        }
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let request = VNRecognizeTextRequest()
                request.recognitionLevel = .accurate
                request.automaticallyDetectsLanguage = true
                try VNImageRequestHandler(data: data, options: [:]).perform([request])
                let lines = request.results?.compactMap { $0.topCandidates(1).first?.string } ?? []
                call.resolve(["text": lines.joined(separator: "\n")])
            } catch { call.reject(error.localizedDescription) }
        }
    }

    @objc func choosePrinter(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let view = self.bridge?.viewController?.view, UIPrintInteractionController.isPrintingAvailable else {
                call.reject("AirPrint unavailable")
                return
            }
            let picker = UIPrinterPickerController(initiallySelectedPrinter: self.preferredPrinter)
            let completion: (UIPrinterPickerController, Bool, Error?) -> Void = { picker, selected, error in
                if let error = error { call.reject(error.localizedDescription); return }
                if selected { self.preferredPrinter = picker.selectedPrinter }
                call.resolve(["name": self.preferredPrinter?.displayName ?? ""])
            }
            let anchor = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            let shown = UIDevice.current.userInterfaceIdiom == .pad
                ? picker.present(from: anchor, in: view, animated: true, completionHandler: completion)
                : picker.present(animated: true, completionHandler: completion)
            if !shown { call.reject("AirPrint unavailable") }
        }
    }

    @objc func printFile(_ call: CAPPluginCall) {
        guard let encoded = call.getString("data"), let data = Data(base64Encoded: encoded) else {
            call.reject("Invalid file")
            return
        }
        DispatchQueue.main.async {
            guard let view = self.bridge?.viewController?.view,
                  UIPrintInteractionController.isPrintingAvailable,
                  UIPrintInteractionController.canPrint(data) else {
                call.reject("Cannot print this file")
                return
            }
            let panel = UIPrintInteractionController.shared
            let info = UIPrintInfo(dictionary: nil)
            info.jobName = call.getString("name") ?? "FileWing"
            info.outputType = call.getBool("photo") == true ? .photo : .general
            panel.printInfo = info
            panel.printingItem = data
            let completion: (UIPrintInteractionController, Bool, Error?) -> Void = { controller, completed, error in
                controller.printingItem = nil
                if let error = error { call.reject(error.localizedDescription) }
                else { call.resolve(["completed": completed]) }
            }
            if call.getBool("direct") == true, let printer = self.preferredPrinter {
                if !panel.print(to: printer, completionHandler: completion) { call.reject("AirPrint unavailable") }
            } else {
                let anchor = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
                let shown = UIDevice.current.userInterfaceIdiom == .pad
                    ? panel.present(from: anchor, in: view, animated: true, completionHandler: completion)
                    : panel.present(animated: true, completionHandler: completion)
                if !shown { call.reject("AirPrint unavailable") }
            }
        }
    }
}

import StoreKit

@objc(NoAdsPlugin)
public final class NoAdsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NoAdsPlugin"
    public let jsName = "FileWingStore"
    public let pluginMethods: [CAPPluginMethod] = ["status", "offer", "subscribe", "restore", "manage"].map {
        CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise)
    }
    private let productIDs = ["monthly": "app.dosyivo.mobile.noads.monthly", "yearly": "app.dosyivo.mobile.noads.yearly"]
    private var updates: Task<Void, Never>?
    private var displayedProducts: [String: Product] = [:]

    public override func load() {
        updates = Task { [weak self] in
            for await result in StoreKit.Transaction.updates {
                guard let self else { return }
                if case .verified(let transaction) = result, self.productIDs.values.contains(transaction.productID) {
                    self.notifyListeners("changed", data: [:])
                    await transaction.finish()
                }
            }
        }
    }

    deinit { updates?.cancel() }

    // Check the installed app, never a purchase or a web preference.
    private func isTestFlight() async -> Bool {
        #if DEBUG || targetEnvironment(simulator)
        return false
        #else
        guard Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision") == nil else {
            return false
        }
        if let result = try? await AppTransaction.shared, case .verified(let app) = result {
            return app.environment == .sandbox
        }
        return Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt"
        #endif
    }

    @objc func status(_ call: CAPPluginCall) {
        Task {
            let testFlight = await isTestFlight()
            // StoreKit includes subscribers in billing grace period here.
            for await result in StoreKit.Transaction.currentEntitlements {
                guard case .verified(let transaction) = result,
                      productIDs.values.contains(transaction.productID),
                      transaction.revocationDate == nil, !transaction.isUpgraded else { continue }
                call.resolve(["active": true, "testFlight": testFlight])
                return
            }
            call.resolve(["active": false, "testFlight": testFlight])
        }
    }

    @objc func offer(_ call: CAPPluginCall) {
        Task { @MainActor in
            displayedProducts.removeAll()
            do {
                let products = try await Product.products(for: Array(productIDs.values))
                var prices: [String: String] = [:]
                for (plan, id) in productIDs {
                    guard let product = products.first(where: { $0.id == id }),
                          product.type == .autoRenewable,
                          let period = product.subscription?.subscriptionPeriod,
                          period.value == 1,
                          period.unit == (plan == "monthly" ? .month : .year) else { continue }
                    displayedProducts[plan] = product
                    prices[plan] = product.displayPrice
                }
                call.resolve(["prices": prices])
            } catch { call.reject("App Store unavailable") }
        }
    }

    @objc func subscribe(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let plan = call.getString("plan"), let product = displayedProducts[plan] else {
                call.reject("Load the offer first")
                return
            }
            do {
                switch try await product.purchase() {
                case .success(.verified(let transaction)):
                    guard transaction.productID == product.id else {
                        call.reject("Unexpected product")
                        return
                    }
                    await transaction.finish()
                    call.resolve(["result": "verified"])
                case .pending: call.resolve(["result": "pending"])
                case .userCancelled: call.resolve(["result": "cancelled"])
                default: call.reject("Purchase not verified")
                }
            } catch { call.reject("Purchase failed") }
        }
    }

    @objc func restore(_ call: CAPPluginCall) {
        Task {
            do {
                try await AppStore.sync()
                call.resolve()
            } catch { call.reject("Restore failed") }
        }
    }

    @objc func manage(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = self.bridge?.viewController?.view.window?.windowScene else {
                call.reject("Window unavailable")
                return
            }
            do {
                try await AppStore.showManageSubscriptions(in: scene)
                call.resolve()
            } catch { call.reject("Subscriptions unavailable") }
        }
    }
}
