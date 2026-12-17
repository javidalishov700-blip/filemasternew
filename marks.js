import { placeObjects, visible } from "./layout";
export function paint(ctx, w, h, marks = []) {
  for (const { mode, color, size, text, points } of marks) {
    ctx.save();
    ctx.fillStyle = ctx.strokeStyle = color;
    const [x, y] = points[0];
    ctx.beginPath();
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.lineWidth = (size * w) / 1000;
    if (mode === "highlight") {
      ctx.globalAlpha = 0.38;
      ctx.lineWidth *= 10;
    }
    ctx.moveTo(x * w, y * h);
    for (const [a, b] of points) ctx.lineTo(a * w, b * h);
    ctx.stroke();
    ctx.restore();
  }
}
// Map the displayed page back to the unrotated PDF crop box.
export async function annotate(doc, page, marks, watermark, number) {
  const changes = visible(marks);
  await placeObjects(
    doc,
    page,
    changes.filter((o) => o.mode === "text" || o.mode === "image"),
  );
  marks = changes.filter((o) => o.mode === "sign" || o.mode === "highlight");
  if (!marks.length && !watermark && !number) return;
  const box = page.getCropBox(),
    r = ((page.getRotation().angle % 360) + 360) % 360;
  const c = document.createElement("canvas"),
    s = 1900 / Math.max(box.width, box.height);
  c.width = box.width * s;
  c.height = box.height * s;
  const ctx = c.getContext("2d"),
    w = r % 180 ? c.height : c.width,
    h = r % 180 ? c.width : c.height;
  ctx.translate(
    r === 180 || r === 270 ? c.width : 0,
    r === 90 || r === 180 ? c.height : 0,
  );
  ctx.rotate((-r * Math.PI) / 180);
  paint(ctx, w, h, marks);
  ctx.textAlign = "center";
  if (number) {
    ctx.font = "bold " + w * 0.022 + "px sans-serif";
    ctx.fillText(number, w / 2, h * 0.98);
  }
  if (watermark) {
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.45);
    ctx.fillStyle = "#6555aa45";
    ctx.font = "bold " + w * 0.11 + "px sans-serif";
    ctx.fillText(watermark, 0, 0, w * 0.85);
  }
  const data = await new Promise((resolve) => c.toBlob(resolve));
  page.drawImage(await doc.embedPng(await data.arrayBuffer()), box);
  c.width = 0;
}
