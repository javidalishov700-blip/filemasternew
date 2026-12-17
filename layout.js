import { degrees, rgb } from "pdf-lib";
import fontUrl from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
const fonts = new WeakMap();
let face;
export async function loadFont() {
  face ??= new FontFace("WingText", `url(${fontUrl})`)
    .load()
    .then((font) => document.fonts.add(font));
  await face;
}
const ctx = document.createElement("canvas").getContext("2d");
export function linesFor(item) {
  const { x, y, size, w, align, text, baseline } = item;
  ctx.font = size + "px WingText";
  const rows = [];
  function add(text) {
    const width = ctx.measureText(text).width;
    const left =
      x +
      (align === "center"
        ? (w - width) / 2
        : align === "right"
          ? w - width
          : 0);
    rows.push({
      x: left,
      y: y + (baseline ?? size) + rows.length * size * 1.22,
      text,
    });
  }
  for (const line of text.split("\n")) {
    let row = "";
    for (const part of line.split(/(\s+)/u)) {
      if (row && ctx.measureText(row + part).width > w) {
        add(row.trimEnd());
        row = "";
      }
      if (!row && !part.trim()) continue;
      for (const c of part) {
        if (row && ctx.measureText(row + c).width > w) {
          add(row);
          row = "";
        }
        row += c;
      }
    }
    add(row);
  }
  return rows;
}
export function visible(history = []) {
  const map = new Map();
  for (const item of history)
    if (item.mode !== "rotate") map.set(item.id, item);
  return [...map.values()].filter((item) => !item.deleted);
}
export function paintObject(context, item) {
  if (item.mode === "image")
    context.drawImage(item.image, item.x, item.y, item.w, item.h);
  else {
    context.fillStyle = item.color;
    context.font = item.size + "px WingText";
    for (const line of linesFor(item))
      context.fillText(line.text, line.x, line.y);
  }
}
async function getFont(doc) {
  if (!fonts.has(doc)) {
    doc.registerFontkit((await import("@pdf-lib/fontkit")).default);
    fonts.set(
      doc,
      await doc.embedFont(await (await fetch(fontUrl)).arrayBuffer(), {
        subset: true,
        features: { liga: false, kern: false },
      }),
    );
  }
  return fonts.get(doc);
}
export async function placeObjects(doc, page, items) {
  const box = page.getCropBox(),
    angle = ((page.getRotation().angle % 360) + 360) % 360;
  function position(x, y) {
    const [u, v] = {
      0: [x, box.height - y],
      90: [y, x],
      180: [box.width - x, y],
      270: [box.width - y, box.height - x],
    }[angle];
    return { x: box.x + u, y: box.y + v, rotate: degrees(angle) };
  }
  for (const item of items) {
    if (item.mode === "image") {
      const blob = await new Promise((resolve) =>
        item.image.toBlob(resolve, "image/png"),
      );
      const img = await doc.embedPng(await blob.arrayBuffer());
      page.drawImage(img, {
        ...position(item.x, item.y + item.h),
        width: item.w,
        height: item.h,
      });
    } else {
      const font = await getFont(doc);
      const [r, g, b] = item.color
        .match(/\w\w/g)
        .map((v) => parseInt(v, 16) / 255);
      for (const line of linesFor(item)) {
        if (line.text)
          page.drawText(line.text, {
            ...position(line.x, line.y),
            font,
            size: item.size,
            color: rgb(r, g, b),
          });
      }
    }
  }
}
