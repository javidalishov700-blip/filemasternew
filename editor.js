import { t } from "./i18n";
import { pdfReader, render } from "./engine";
import { paint } from "./marks";
export function openEditor(root, file) {
  root.innerHTML = `<div class="toolbar"><button type="button" aria-label="${t("Previous page")}" disabled>‹</button><output>…</output><button type="button" aria-label="${t("Next page")}" disabled>›</button><button type="button" id="undo">${t("Undo")}</button></div>
 <div class="toolbar"><select id="mode" aria-label="${t("Edit PDF")}"><option value="sign">${t("Sign")}</option><option value="text">${t("Text")}</option><option value="highlight">${t("Highlight")}</option></select><input aria-label="${t("Color")}" type="color" value="#3424bc"><input aria-label="${t("Size")}" type="range" min="1" max="6" value="3"></div>
 <input id="caption" hidden maxlength="95" placeholder="${t("Enter text")}">
 <p>${t("Tap to place text. Drag to sign or highlight.")}</p><div class="paper"></div>`;
  const [prev, next, undo] = root.querySelectorAll("button");
  const find = (s) => root.querySelector(s),
    mode = find("select"),
    color = find("[type=color]"),
    size = find("[type=range]"),
    caption = find("#caption"),
    paper = find(".paper"),
    counter = find("output");
  const marks = new Map();
  let pdf,
    page = 1,
    disposed = false,
    layer;
  mode.onchange = () => {
    caption.hidden = mode.value !== "text";
    color.value = mode.value === "highlight" ? "#ffcf00" : "#3424bc";
  };
  function redraw() {
    if (!layer) return;
    const ctx = layer.getContext("2d");
    ctx.clearRect(0, 0, layer.width, layer.height);
    paint(ctx, layer.width, layer.height, marks.get(page));
  }
  undo.onclick = () => {
    marks.get(page)?.pop();
    redraw();
  };
  async function load(n) {
    prev.disabled = next.disabled = true;
    paper.replaceChildren();
    layer = null;
    page = n;
    try {
      pdf ??= await pdfReader(file);
      if (disposed) {
        pdf.destroy();
        return;
      }
      const p = await pdf.getPage(n),
        v = p.getViewport({ scale: 1 });
      const base = await render(p, 1500 / Math.max(v.width, v.height));
      if (disposed) return;
      counter.textContent = n + " / " + pdf.numPages;
      prev.disabled = n === 1;
      next.disabled = n === pdf.numPages;
      layer = document.createElement("canvas");
      layer.width = base.width;
      layer.height = base.height;
      paper.append(base, layer);
      redraw();
      function point(e) {
        const box = layer.getBoundingClientRect();
        return [
          (e.clientX - box.left) / box.width,
          (e.clientY - box.top) / box.height,
        ];
      }
      let stroke;
      layer.onpointerdown = (e) => {
        if (!e.isPrimary) return;
        if (mode.value === "text" && !caption.value.trim()) {
          caption.focus();
          return;
        }
        layer.setPointerCapture(e.pointerId);
        stroke = {
          mode: mode.value,
          color: color.value,
          size: +size.value,
          text: caption.value,
          points: [point(e)],
        };
        if (!marks.has(page)) marks.set(page, []);
        marks.get(page).push(stroke);
        redraw();
      };
      layer.onpointermove = (e) => {
        if (
          e.isPrimary &&
          layer.hasPointerCapture(e.pointerId) &&
          stroke?.mode !== "text"
        ) {
          stroke.points.push(point(e));
          redraw();
        }
      };
    } catch {
      if (!disposed) paper.textContent = t("Could not open PDF.");
    }
  }
  prev.onclick = () => load(page - 1);
  next.onclick = () => load(page + 1);
  load(1);
  return {
    marks,
    destroy() {
      disposed = true;
      pdf?.destroy();
    },
  };
}
