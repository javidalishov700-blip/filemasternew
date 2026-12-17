import { Capacitor, registerPlugin } from "@capacitor/core";
import { ext, run, pdfReader, render, picture, encode } from "./engine";
import { t } from "./i18n";

export const native = Capacitor.getPlatform() === "ios";
export const paper = registerPlugin("FileWingPaper");
export const printable = "pdf png jpg jpeg webp bmp gif txt docx";
let selected = "";
export const base64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
export function scanControls() {
  return `<button type="button" id="camera">${t("Open camera")}</button><p>${t("Add up to 20 pages, then arrange them below.")}</p>
 <label>${t("Scan mode")}<select name="filter"><option value="color">${t("Color")}</option><option value="gray">${t("Grayscale")}</option><option value="bw">${t("Black and white")}</option></select></label>
 ${native ? `<label>${t("Output")}<select name="scanType"><option value="pdf">PDF</option><option value="ocr">${t("Extract text (OCR)")}</option></select></label>` : ""}`;
}
export function connectCamera(root, add) {
  const camera = root.querySelector("#camera");
  if (!native) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.setAttribute("capture", "environment");
    input.hidden = true;
    root.append(input);
    input.onchange = () => {
      if (input.files.length) add([...input.files]);
    };
    camera.onclick = () => input.click();
    return;
  }
  camera.onclick = async () => {
    camera.disabled = true;
    try {
      const { pages } = await paper.scan();
      if (camera.isConnected && pages.length)
        add(
          pages.map(
            (raw, i) =>
              new File(
                [Uint8Array.from(atob(raw), (x) => x.charCodeAt(0))],
                `Scan-${i + 1}.jpg`,
                { type: "image/jpeg" },
              ),
          ),
        );
    } catch (e) {
      root.querySelector("#error").textContent = t(e.message);
    } finally {
      camera.disabled = false;
    }
  };
}
export async function scanPages(files, { filter, scanType }) {
  if (files.length > 20)
    throw Error(t("Add up to 20 pages, then arrange them below."));
  const pages = [],
    lines = [];
  for (const f of files) {
    const canvas = await picture(f, 2400);
    const ctx = canvas.getContext("2d");
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (filter !== "color") {
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = pixels.data;
      for (let i = 0; i < d.length; i += 4) {
        const v = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
        d[i] = d[i + 1] = d[i + 2] = filter === "gray" ? v : v > 155 ? 255 : 0;
      }
      ctx.putImageData(pixels, 0, 0);
    }
    const jpg = await encode(canvas, "jpg", 0.91);
    canvas.width = 0;
    if (scanType === "ocr")
      lines.push((await paper.recognize({ image: await base64(jpg) })).text);
    else pages.push(new File([jpg], f.name, { type: "image/jpeg" }));
  }
  if (scanType === "ocr") {
    const text = lines.join("\n\n");
    if (!text.trim()) throw Error(t("No selectable text found."));
    return { name: "Scan.txt", blob: new Blob([text], { type: "text/plain" }) };
  }
  return { ...(await run("photos", pages, {})), name: "Scan.pdf" };
}
export function printerControls() {
  return `<aside class="printer"><p>${t("Connect to the same Wi-Fi as your printer. Choose paper and copies in the print dialog.")}</p>
 ${native ? `<button type="button" data-setup>${t("Choose AirPrint printer")}</button><output data-printer-name></output><button hidden data-direct type="submit">${t("Print to selected printer")}</button>` : ""}</aside>`;
}
export function bindPrinter(root) {
  const button = root.querySelector("[data-setup]");
  if (!button) return;
  const out = root.querySelector("[data-printer-name]");
  root.querySelector("[data-direct]").hidden = !selected || !button.form;
  out.textContent = selected;
  button.onclick = async () => {
    try {
      selected = (await paper.choosePrinter()).name;
      root.querySelector("[data-direct]").hidden = !selected || !button.form;
      out.textContent = selected;
    } catch (e) {
      out.textContent = t(e.message);
    }
  };
}
export async function printFiles(files, direct = false) {
  if (!files.length) return;
  const photos = files.every((f) =>
    ["jpg", "jpeg", "png", "webp", "gif", "bmp"].includes(ext(f)),
  );
  let blob = files[0],
    name = blob.name;
  if (photos) {
    if (native && files.length === 1) {
      const c = await picture(blob, 4096);
      const ctx = c.getContext("2d");
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, c.width, c.height);
      blob = await encode(c);
    } else blob = (await run("photos", files, {})).blob;
  } else if (files.length > 1) {
    if (!files.every((f) => ext(f) === "pdf"))
      throw Error(t("Select only photos or only PDFs for batch printing."));
    blob = (await run("merge", files, {})).blob;
  } else if (ext(blob) !== "pdf")
    blob = (await run("doc", files, { to: "pdf" })).blob;
  if (native) {
    const send = !!(direct && selected);
    if (send && !confirm(t("Print one copy now?") + " " + selected)) return;
    return paper.printFile({
      data: await base64(blob),
      name,
      photo: photos,
      direct: send,
    });
  }
  const pdf = await pdfReader(blob);
  const frame = document.createElement("iframe");
  frame.className = "print-frame";
  document.body.append(frame);
  const win = frame.contentWindow;
  try {
    const doc = frame.contentDocument;
    doc.title = name;
    doc.body.style.margin = "0";
    for (let n = 1; n <= pdf.numPages; n++) {
      const p = await pdf.getPage(n),
        v = p.getViewport({ scale: 1 });
      const c = await render(
        p,
        Math.min(2, 2000 / Math.max(v.width, v.height)),
      );
      c.style.cssText =
        "display:block;object-fit:contain;width:100%;height:98vh;break-inside:avoid;";
      if (n < pdf.numPages) c.style.breakAfter = "page";
      doc.body.append(c);
    }
    win.onafterprint = () => frame.remove();
    win.focus();
    win.print();
    setTimeout(() => frame.remove(), 120000);
  } catch (e) {
    frame.remove();
    throw e;
  } finally {
    await pdf.destroy();
  }
}

export async function readScan(page) {
  const v = page.getViewport({ scale: 1 });
  const canvas = await render(page, 2200 / Math.max(v.width, v.height));
  try {
    const image = await base64(await encode(canvas, "jpg", 0.92));
    return (await paper.recognize({ image })).text;
  } finally {
    canvas.width = 0;
  }
}
