# FileWing — PDF ve Dosya Araçları

iOS 16+ için İngilizce, Türkçe ve Rusça destekli Capacitor uygulaması. iOS sürümünde Google AdMob reklamları bulunur. Dönüşümler cihazda çalışır. İndirme aracı izin verilen doğrudan HTTPS medya adreslerine bağlanır.

## Geliştirme

Node 24 ile depo kökünde `npm ci`, ardından `npm run dev`. Üretim çıktısı ve iOS eşitlemesi için `npm run ios`. macOS üzerinde Xcode ile ios/App/App.xcodeproj dosyasını açın. Swift paketlerini Xcode çözer.

Linux testinde Chromium, Python Playwright ve FFmpeg gerekir. `npm run build` sonrasında `npx vite preview --port 4174 --strictPort` çalışırken ikinci terminalde `python tests/smoke.py` çalıştırın. Medya bağlantı testleri yerel olarak üretilen içerik ve taklit HTTPS yanıtları kullanır.

## Codemagic

1. GitHub deposunu Codemagic'e bağlayın. codemagic.yaml bulunan dalı seçin. Önce ios-check ile imzasız derleyin.
2. Apple Developer'da app.dosyivo.mobile kimliğini ve App Store Connect'te uygulamayı kaydedin. Başka bir kimlik gerekiyorsa capacitor.config.json, project.pbxproj ve codemagic.yaml içindeki kimlikleri birlikte değiştirin.
3. Codemagic takımındaki App Store Connect entegrasyonuna Dosyivo adını verin veya YAML'daki entegrasyon adını mevcut adla değiştirin. Issuer ID, Key ID ve .p8 anahtarı yalnızca Codemagic'in güvenli entegrasyon ekranına girilir. iOS code signing bölümüne eşleşen Apple Distribution sertifikasını özel anahtarıyla ve App Store profilini ekleyin.
4. ios-testflight iş akışını elle başlatın. Bu akış imzalı IPA oluşturup TestFlight'a yüklemeyi dener. Üretim yayını ayrıdır.

## Yayın öncesi

- Fiziksel iPhone'da Dosyalar seçicisini, paylaşımı, gerçek HTTPS indirmelerini, uçak modunu, büyük belgelerde bellek kullanımını ve güvenli ekran alanlarını kontrol edin.
- DOCX ve PDF arasında metin aktarılır. Dönüşümde özgün sayfa düzeni korunmaz. Şifreli PDF desteklenmez. DOCX düzenleyici mevcut paragrafları değiştirir, karma biçimlerde yazı stili değişebilir.
- PDF düzenleyicide seçilebilen metin ve görselleri değiştirin, taşıyın veya silin. Sayfa oklarının yanındaki ↻ yalnızca açık sayfayı döndürür. Taranmış sayfalar tek görsel olabilir. Yeni metin farklı bir yazı tipiyle yerleşebilir. Bu araç gizli bilgileri kalıcı olarak karartmak için tasarlanmamıştır. Sıkıştırma sayfaları görsele çevirir.
- Tablo dönüştürücü ilk sayfayı kullanır. Excel düzenleyici birden fazla sayfayı destekler. Ses biçimleri cihaz kodeklerine bağlıdır. 100 MB yerel seçim sınırı vardır. Büyük arşivler ve uzun medya dosyaları bellek sınırlarını aşabilir. Link aracı doğrudan HTTPS dosyalarını destekler. YouTube bağlantısında kendi videonuzu YouTube Studio üzerinden indirip dosya olarak içe aktarabilirsiniz.
- Uygulama adının uygunluğunu, lisansları, gizlilik bildirimlerini, destek ve gizlilik URL'lerini, ekran görüntülerini ve mağaza açıklamasını yayın öncesinde tamamlayın.

## FileWing

Telefon diline göre en, tr veya ru seçilir. Diğer diller İngilizce açılır. Ayarlar ekranından değiştirilebilir. Çizim ve vurgu görsel katman olarak, eklenen yazılar seçilebilir PDF metni olarak kaydedilir. İmza çizimi sertifikalı elektronik imza değildir.

`tests/features.py` için PyMuPDF gerekir. Önizleme çalışırken `python tests/features.py` dil seçimini, QR üretimini, metinden PDF oluşturmayı, geçmişten tekrar açmayı ve PDF üzerine çizimi sınar.

PDF nesneleri, bağlantı ve çift dokunma için `python tests/pdf_objects.py`, sayfa döndürme ve DOCX için `python tests/rotate_word.py` çalıştırın. Bu testler ayrıca PyMuPDF, Pillow ve python-docx kullanır.

[Mağaza araştırması](docs/store.md) ile [üç dilde mağaza metinleri](fastlane/metadata) depodadır. Codemagic bu metinleri otomatik yayımlamaz. Uygulama adı değişirken imzalama kimliği ve Codemagic bağlantı adı korunmuştur.

## Dosya akışı

Akıllı seçim, dosya uzantısına göre uygun araçları cihazda listeler. Ana ekrandaki dört kısayol önce favorilerden doldurulur. Geçmiş açıkken son dosya doğrudan açılabilir.

Sonuç kartındaki kalemle adı değiştirin. Biçim uzantısı korunur. Dosyalarım bölümünden kayıtlı kopyanın adı da değiştirilebilir. Ayrı ad değiştirme aracı özgün dosyayı değiştirmeden bir kopya oluşturur. PDF düzenleyicide örneğin `1-3,6,5` veya `3-1` girilebilir.

Üretim önizlemesi açıkken `python tests/workflow.py` ile ad değişikliği, geçmiş, çıktı ayarları, dosya sıralama ve PDF sayfa aralıklarını test edin. Test, Playwright ve PyMuPDF kullanır.

## Tarama, ofis ve medya

- iOS 16 ve üzerinde kamera için VisionKit, metin tanıma için Vision kullanılır. Tarayıcıda görüntü dosyalarından PDF oluşturulabilir. Bir tarama en fazla 20 sayfa içerir. OCR çıktısı düz metindir. PDF metin aktarımında seçilebilir metni olmayan sayfalarda iOS OCR kullanılabilir.
- Yazıcı ve baskı ekranı AirPrint yazıcılarını seçer. Seçim oturum boyunca korunur. Doğrudan yazdırma bir kopya için onay ister. Sistem baskı ekranı kopya sayısı ve yazıcının desteklediği seçenekleri sunar. DOCX baskısı metin tabanlıdır.
- XLSX ve CSV değer düzenleyicisi 10 MB ve sayfa başına 12.000 hücre ile sınırlıdır. XLSX çıktısı çalışma sayfalarını, CSV çıktısı açık sayfayı içerir. Formüller, biçimler ve grafikler korunmaz. Asıl dosyanın bir kopyasını saklayın.
- Kalite seçimi için bağlantıdaki dosya önce cihaza alınır. MB tahmini süre ve hedef bit hızından hesaplanır. Kaynak ve cihaz kodekleri sonucu etkiler. iOS video ayarları en boy oranını koruyan üst sınırlardır. Büyük videolar bellek sınırlarına takılabilir.
- Test için mevcut Python bağımlılıklarına Pillow ve openpyxl ekleyin. FFmpeg ve FFprobe gerekir. Önizleme çalışırken `python tests/office.py` ile XLSX, tarama filtreleri, baskıya hazırlanan sayfalar ve sesli MP4 ile MP3 çıktıları denetlenir.
- iOS doğrulaması için Codemagic ios-check sonrasında TestFlight üzerinde kamera izni, tarama ve iptal, OCR, AirPrint yazıcı seçimi, onay ve iptal, gerçek baskı ve AVFoundation video çıktısını cihazda sınayın.

## AdMob

AdMob kimlikleri projeye bağlandı. İlk çıktıdan sonra ana sayfada ve dolu favorilerde 320 × 50 banner gösterilebilir. Her oturumda 2., 4., 6. ve sonraki çift numaralı dönüşümler başlamadan önce hazır tam ekran reklam gösterilebilir. Atlanan reklam tek numaralı dönüşüme kaydırılmaz. Sınır cihazda üç dakika arayla takvim günü başına en fazla üç gösterimdir. Yüklenmemiş veya gösterilemeyen reklam işlemi durdurmaz. Tarama, yazdırma, düzenleme, kaydetme ve indirme sırasında otomatik tam ekran reklam gösterilmez.

Taç menüsünde isteğe bağlı bir ödüllü video 30 dakika reklamsız kullanım sağlar. Süre cihazda saklanır ve uygulama kapalıyken de geçer. Videoyu reddetmek veya tamamlamamak hiçbir aracı kilitlemez. Aktif abonelikte otomatik reklamlar kapalıdır.

TestFlight kurulumunda **Ayarlar → TestFlight · Reklam test modu** anahtarını açın. Banner, geçiş reklamı ve ödüllü videoyu ayrı ayrı deneyebilirsiniz. Bu denemeler aboneliği, reklam sayaçlarını ve ödül süresini değiştirmez. Anahtarı kapattığınızda veya Ayarlar’dan çıktığınızda önizleme biter. TestFlight olarak tanınan kurulumlarda normal reklam akışı da Google’ın iOS örnek birimlerini kullanır. App Store dağıtımında test menüsü gösterilmez.

Google UMP izin durumunu denetler. Gerektiğinde Ayarlar altında reklam gizliliği seçenekleri görünür. Uygulama kişiselleştirilmemiş reklam ister ve dosya içeriğini veya dosya adını reklam isteğine eklemez. Önizleme sunucusu açıkken `python tests/admob.py` ile taklit iOS köprüsünde davranışı sınayın. Gerçek reklam ekranını ve kapattıktan sonra uygulamaya dönüşü ayrıca cihazda doğrulayın.

AdMob’da iOS uygulamasını, banner, geçiş ve ödüllü reklam birimlerini oluşturup kimlikleri projeye bağladık. Uygulama kimliği `ios/App/App/Info.plist`, reklam birimleri `ads.js` içindedir. Reklamlar ilk saatlerde sınırlı görünebilir. Gizlilik mesajlarını ve App Store Connect veri beyanlarını kullanılan SDK ve ayarlara göre tamamlayın.

## FileWing No Ads

App Store Connect → FileWing → Monetization → Subscriptions bölümünde bir abonelik grubu oluşturun. Aynı grubun aynı erişim seviyesinde iki otomatik yenilenen ürün tanımlayın. Aylık `app.dosyivo.mobile.noads.monthly` için ABD fiyatı 4,99 USD, yıllık `app.dosyivo.mobile.noads.yearly` için 29,99 USD seçin. Deneme teklifi eklemeyin. Apple’ın döndürdüğü yerel fiyat gösterilir. Ürün mağazada yoksa satın alma kapalı kalır. Ücretli uygulama sözleşmesini, vergi ve banka bilgilerini kontrol edin. Ürün yerelleştirmelerini ve inceleme ekran görüntüsünü tamamlayın. İlk aboneliği uygulama sürümüyle incelemeye ekleyin.

- EN • FileWing No Ads • Remove banners and full-screen ads during your subscription.
- TR • FileWing Reklamsız • Banner ve tam ekran reklamlarını abonelik boyunca kaldır.
- RU • FileWing без рекламы • Отключите баннеры и полноэкранную рекламу на время подписки.

Aktif abonelikte reklam yüklenmez. Ücretsiz kullanımda ana ekran ve favorilerde alt menünün altında 320 × 50 banner’ı kullanılır. Düzenleme, dosya kaydetme, satın alma ve yazdırma sırasında banner gizlenir. Abonelik ve reklam bilgilerini, gizlilik politikası bağlantısını ve [kullanım koşullarını](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/) mağaza sayfasına ekleyin.

TestFlight üzerinde önce taç simgesini açıp cihazın yerel fiyatını kontrol edin. Sandbox satın alımı, yeniden başlatma, geri yükleme, aboneliği yönetme, sürenin bitmesi ve reklamların geri gelmesini sınayın. `python tests/admob.py` bu akışların uygulama tarafını taklit edilmiş iOS yanıtlarıyla sınar.

[Destek](site/support.md) ve [gizlilik](site/privacy.md) sayfalarının bağlantıları her dilin fastlane/metadata dizinindedir. Siteyi kendi alan adınızda yayımlarsanız app-ads.txt dosyasını alan adının köküne koyun. AdMob uygulama doğrulaması için bu alanı mağazada geliştirici sitesi olarak kullanın.

## TestFlight dağıtımı

Codemagic ios-testflight iş akışı App Store Connect'e yükler. İç test grubu için otomatik dağıtımı açın veya gruba derlemeyi ekleyin. Dış beta incelemesi ayrı başlatılır. [Test bilgileri](https://appstoreconnect.apple.com/apps/6848387862/testflight/test-info) sayfasında Feedback Email ile Beta App Review Information bölümündeki ad, soyad, telefon ve e-posta alanlarını doldurun. Dış test grubuna işlenmiş derlemeyi ekleyip incelemeye gönderin.
