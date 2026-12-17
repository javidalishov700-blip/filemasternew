import { pdfReader, render, ext } from "./engine";
import { t } from "./i18n";

const sessions = new WeakMap();
async function previewPdf(target, blob) {
  let pdf, pageNumber = 1, closed = false;
  sessions.set(target, () => {
    closed = true;
    pdf?.destroy();
  });
  pdf = await pdfReader(blob);
  if (closed) return pdf.destroy();
  const viewport = document.createElement("div");
  const controls = document.createElement("div");
  controls.className = "preview-pages";
  controls.innerHTML = `<button type="button" aria-label="${t("Previous page")}">‹</button><output></output><button type="button" aria-label="${t("Next page")}">›</button>`;
  const [prev,next] = controls.querySelectorAll("button");
  target.replaceChildren(viewport);
  if (pdf.numPages > 1) target.append(controls);
  async function display(n) {
    prev.disabled = next.disabled = true;
    viewport.textContent = "…";
    controls.querySelector("output").textContent = n + " / " + pdf.numPages;
    pageNumber = n;
    try {
      const page = await pdf.getPage(n);
      const view = page.getViewport({scale:1});
      const canvas = await render(page,1050 / Math.max(view.width,view.height));
      if (!closed) viewport.replaceChildren(canvas);
      page.cleanup();
    } catch {
      if (!closed) viewport.textContent = t("Preview unavailable");
    } finally {
      prev.disabled = n === 1;
      next.disabled = n === pdf.numPages;
    }
  }
  prev.onclick = () => display(pageNumber - 1);
  next.onclick = () => display(pageNumber + 1);
  await display(1);
}

export const canPreview = (o) =>
  [
    "png",
    "jpg",
    "jpeg",
    "webp",
    "pdf",
    "docx",
    "mp3",
    "wav",
    "mp4",
    "txt",
    "csv",
    "json",
  ].includes(ext(o));
export async function preview(target, o) {
  const type = ext(o);
  try {
    if (type === "pdf") {
      await previewPdf(target, o.blob);
    } else if (type === "docx") {
      const mammoth = (await import("mammoth/mammoth.browser.js")).default;
      const {value} = await mammoth.extractRawText({arrayBuffer:await o.blob.arrayBuffer()});
      const pre = document.createElement("pre");
      pre.textContent = value.trim() || t("No selectable text found.");
      target.replaceChildren(t("Text only. Images and layout are omitted."), pre);
    } else if (["txt", "json", "csv"].includes(type)) {
      const pre = document.createElement("pre");
      pre.textContent =
        (await o.blob.slice(0, 4000).text()) + (o.blob.size > 4000 ? "…" : "");
      target.replaceChildren(pre);
    } else {
      const media = document.createElement(
        type === "mp4"
          ? "video"
          : ["wav", "mp3"].includes(type)
            ? "audio"
            : "img",
      );
      media.controls = true;
      media.playsInline = true;
      media.onerror = () => (target.textContent = t("Preview unavailable"));
      media.src = URL.createObjectURL(o.blob);
      target.replaceChildren(media);
    }
  } catch {
    target.textContent = t("Preview unavailable");
  }
}
export function release(root) {
  for (const target of root.querySelectorAll(".preview")) {
    sessions.get(target)?.();
    sessions.delete(target);
  }
  for (const el of root.querySelectorAll('.preview [src^="blob:"],.thumbnail[src^="blob:"]')) {
    el.pause?.();
    URL.revokeObjectURL(el.src);
  }
}
