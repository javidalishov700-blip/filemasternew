import { pdfReader, render, ext } from "./engine";
import { t } from "./i18n";

export const canPreview = (o) =>
  [
    "png",
    "jpg",
    "jpeg",
    "webp",
    "pdf",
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
      const pdf = await pdfReader(o.blob);
      try {
        const page = await pdf.getPage(1),
          view = page.getViewport({ scale: 1 });
        const canvas = await render(
          page,
          1050 / Math.max(view.width, view.height),
        );
        target.replaceChildren(canvas);
        if (pdf.numPages > 1)
          target.append(t("First page") + " · 1 / " + pdf.numPages);
      } finally {
        await pdf.destroy();
      }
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
  for (const el of root.querySelectorAll('.preview [src^="blob:"]')) {
    el.pause?.();
    URL.revokeObjectURL(el.src);
  }
}
