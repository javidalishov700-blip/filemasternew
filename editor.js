import { t } from "./i18n";
import { pdfReader, render, picture } from "./engine";
import { paint } from "./marks";
import { loadFont, paintObject, visible, linesFor } from "./layout";
const clamp = (n, a, b) => Math.min(Math.max(n, a), Math.max(a, b));
const drawing = (item) => item.mode === "sign" || item.mode === "highlight";
const removed = (history) => [
  ...new Set(history.filter((item) => item.id >= 0).map((item) => item.id)),
];
export function openEditor(root, file) {
  root.innerHTML = `
 <div class="toolbar"><button type="button" id="prev" aria-label="${t("Previous page")}" disabled>‹</button><output>…</output><button type="button" id="next" aria-label="${t("Next page")}" disabled>›</button><button type="button" id="turn" aria-label="${t("Rotate page")}" disabled>↻</button><button type="button" id="undo">${t("Undo")}</button><button type="button" id="redo">${t("Redo")}</button></div>
 <div class="tools"><select id="mode" aria-label="${t("Edit PDF")}">
 ${[
   ["select", "Select & edit"],
   ["text", "Add text"],
   ["image", "Add image"],
   ["sign", "Sign"],
   ["highlight", "Highlight"],
 ]
   .map(([id, name]) => `<option value="${id}">${t(name)}</option>`)
   .join("")}
 </select><button type="button" id="deleteObject" hidden>${t("Delete")}</button></div>
 <select id="objects" aria-label="${t("Page objects")}" hidden></select>
 <textarea rows="2" id="caption" hidden maxlength="1500" placeholder="${t("Enter text")}"></textarea>
 <button type="button" id="replace" hidden></button>
 <div class="toolbar" id="settings" hidden>
 <input aria-label="${t("Color")}" type="color" value="#262446">
 <input aria-label="${t("Size")}" type="range" min="5" max="64" value="16">
 <select id="align" aria-label="${t("Align")}"><option value="left">${t("Left")}</option><option value="center">${t("Center")}</option><option value="right">${t("Right")}</option></select>
 </div>
 <label id="widthBox" hidden>${t("Width")}<input type="range" min="3" max="100" value="48"></label>
 <p id="help"></p><p id="pdfNotice" role="status" hidden></p><div class="paper"></div>`;
  const find = (s) => root.querySelector(s);
  const prev = find("#prev"),
    next = find("#next"),
    counter = find("output"),
    undo = find("#undo"),
    redo = find("#redo"),
    mode = find("#mode"),
    caption = find("#caption"),
    color = find("[type=color]"),
    size = find("#settings [type=range]"),
    align = find("#align"),
    width = find("#widthBox input"),
    remove = find("#deleteObject"),
    replace = find("#replace"),
    list = find("#objects"),
    help = find("#help"),
    paper = find(".paper");
  const history = new Map(),
    future = new Map();
  let pdf,
    model,
    disposed = false,
    page = 1,
    view,
    original,
    base,
    layer,
    items = [],
    selected = null,
    serial = -1,
    drag,
    signature = "",
    pendingImage,
    loading = false;
  const log = () => history.get(page) || [];
  const edits = () => visible(log()).filter((o) => !drawing(o));
  const current = () => {
    const changed = new Set(removed(log()));
    return [...items.filter((i) => !changed.has(i.id)), ...edits()];
  };
  const turn = find("#turn");
  const angle = () => log().filter((o) => o.mode === "rotate").length % 4;
  turn.onclick = () => {
    logRotation();
    select(null);
  };
  function logRotation() {
    if (!history.has(page)) history.set(page, []);
    history.get(page).push({ mode: "rotate", id: serial-- });
    future.set(page, []);
  }
  function redraw() {
    if (!layer) return;
    const a = angle();
    paper.style.aspectRatio =
      a % 2 ? view.height + "/" + view.width : view.width + "/" + view.height;
    for (const c of [base, layer]) {
      c.style.width = (a % 2 ? (100 * view.width) / view.height : 100) + "%";
      c.style.transform = "translate(-50%, -50%) rotate(" + a * 90 + "deg)";
    }
    const ids = removed(log()),
      key = ids.join(",");
    if (key !== signature) {
      if (ids.length) model.preview(page, ids, base);
      else base.getContext("2d").drawImage(original, 0, 0);
      signature = key;
    }
    const ctx = layer.getContext("2d"),
      w = layer.width,
      h = layer.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.scale(w / view.width, h / view.height);
    for (const item of edits()) paintObject(ctx, item);
    if (mode.value === "select") {
      for (const o of current()) {
        ctx.lineWidth =
          ((o.id === selected?.id ? 2 : 1) * view.width) /
          Math.max(300, layer.clientWidth);
        ctx.strokeStyle = o.id === selected?.id ? "#5835f9" : "#5639ff63";
        ctx.strokeRect(o.x, o.y, o.w, o.h);
      }
    }
    ctx.restore();
    paint(ctx, w, h, log().filter(drawing));
    undo.disabled = !log().length;
    redo.disabled = !future.get(page)?.length;
  }
  function menu() {
    const choices = current();
    list.hidden = mode.value !== "select" || !choices.length;
    list.replaceChildren(new Option(t("Page objects"), ""));
    for (const o of choices)
      list.add(
        new Option(
          (o.mode === "text" ? o.text.slice(0, 48) : t("Image")) +
            " · " +
            list.length,
          String(o.id),
        ),
      );
    list.value = selected ? String(selected.id) : "";
  }
  function controls() {
    const kind = selected?.mode || mode.value;
    const text = kind === "text",
      image = kind === "image";
    caption.setCustomValidity("");
    caption.hidden = !text;
    replace.hidden = !image;
    replace.textContent = t(selected ? "Replace image" : "Choose image");
    find("#settings").hidden = kind === "select" || image;
    find("#widthBox").hidden = !(text || image);
    align.hidden = !text;
    remove.hidden = !selected;
    size.min = text ? "5" : "1";
    size.max = text ? "96" : "8";
    size.value = selected?.size ?? (text ? 16 : 3);
    caption.value = selected?.text || "";
    color.value =
      selected?.color || (kind === "highlight" ? "#ffcf00" : "#222044");
    align.value = selected?.align || "left";
    width.value = selected ? (selected.w / view.width) * 100 : 48;
    help.textContent = t(
      kind === "select"
        ? "Select an outlined object. Scans may contain just one image."
        : selected
          ? "Drag to move. Edits apply immediately."
          : image
            ? "Choose an image, then tap the page."
            : text
              ? "Type text, then tap the page."
              : "Drag on the page to draw.",
    );
    menu();
    redraw();
  }
  function select(item) {
    selected = item;
    mode.value = "select";
    pendingImage = null;
    controls();
  }
  function record(item, combine = false) {
    if (!history.has(page)) history.set(page, []);
    const stack = log();
    if (combine && stack.at(-1)?.id === item.id) stack.pop();
    stack.push(item);
    future.set(page, []);
    if (!drawing(item)) selected = item.deleted ? null : item;
    redraw();
  }
  function fit(item) {
    item.w = clamp(item.w, 1, view.width);
    if (item.mode === "text") {
      item.h = linesFor(item).length * item.size * 1.22;
      if (item.h > view.height) {
        help.textContent = t("Text is too long for the page.");
        return false;
      }
    } else {
      item.h = (item.w * item.image.height) / item.image.width;
      if (item.h > view.height) {
        item.w *= view.height / item.h;
        item.h = view.height;
      }
    }
    item.x = clamp(item.x, 0, view.width - item.w);
    item.y = clamp(item.y, 0, view.height - item.h);
    return true;
  }
  function imageFor(o) {
    if (o.image) return o.image;
    // Render the image alone, excluding overlapping text and other page content.
    const isolated = original.cloneNode();
    model.preview(page, [], isolated, o.id);
    const sx = isolated.width / view.width,
      sy = isolated.height / view.height;
    const photo = document.createElement("canvas");
    photo.width = Math.max(1, Math.round(o.w * sx));
    photo.height = Math.max(1, Math.round(o.h * sy));
    photo.getContext("2d").drawImage(isolated, -o.x * sx, -o.y * sy);
    isolated.width = 0;
    o.image = photo;
    return photo;
  }
  function update() {
    if (!selected) {
      caption.setCustomValidity("");
      return;
    }
    const o = { ...selected, w: (view.width * Number(width.value)) / 100 };
    if (o.mode === "image") o.image = imageFor(selected);
    if (o.mode === "text")
      Object.assign(o, {
        text: caption.value,
        color: color.value,
        size: +size.value,
        align: align.value,
      });
    if (fit(o)) {
      caption.setCustomValidity("");
      help.textContent = t("Drag to move. Edits apply immediately.");
      record(o);
      menu();
    } else caption.setCustomValidity(t("Text is too long for the page."));
  }
  for (const field of [caption, color, size, align, width])
    field.oninput = update;
  mode.onchange = () => {
    selected = null;
    pendingImage = null;
    controls();
  };
  list.onchange = () =>
    select(current().find((o) => String(o.id) === list.value) || null);
  remove.onclick = () => {
    if (selected) {
      record({ ...selected, deleted: true });
      select(null);
    }
  };
  undo.onclick = () => {
    if (!log().length) return;
    if (!future.has(page)) future.set(page, []);
    future.get(page).push(log().pop());
    select(null);
  };
  redo.onclick = () => {
    const item = future.get(page)?.pop();
    if (item) {
      log().push(item);
      select(null);
    }
  };
  replace.onclick = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp";
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      const target = selected;
      try {
        const image = await picture(file, 2600);
        if (disposed || target !== selected) return;
        if (target) {
          const o = { ...target, image };
          fit(o);
          record(o);
          controls();
        } else {
          pendingImage = image;
          help.textContent = t("Tap the page to place your image.");
        }
      } catch {
        help.textContent = t("Preview unavailable");
      }
    };
    input.click();
  };
  function point(e) {
    const r = layer.getBoundingClientRect();
    return toPage(
      (e.clientX - r.left) / r.width,
      (e.clientY - r.top) / r.height,
    );
  }
  function toPage(x, y) {
    return [
      [x, y],
      [y, 1 - x],
      [1 - x, 1 - y],
      [1 - y, x],
    ][angle()];
  }
  function start(e) {
    if (!e.isPrimary) return;
    const coords = point(e),
      x = coords[0] * view.width,
      y = coords[1] * view.height;
    const kind = mode.value;
    if (kind === "select") {
      const matches = current().filter(
        (o) =>
          x >= o.x - 2 &&
          x <= o.x + o.w + 2 &&
          y >= o.y - 2 &&
          y <= o.y + o.h + 2,
      );
      const item = matches.reverse().sort((a, b) => a.w * a.h - b.w * b.h)[0];
      if (!item) {
        select(null);
        return;
      }
      const rect = layer.getBoundingClientRect();
      drag = { item, startX: e.clientX, startY: e.clientY, rect };
      layer.setPointerCapture(e.pointerId);
      select(item);
      return;
    }
    if (kind === "sign" || kind === "highlight") {
      const stroke = {
        mode: kind,
        id: serial--,
        size: +size.value,
        color: color.value,
        points: [coords],
      };
      record(stroke);
      drag = { stroke };
      layer.setPointerCapture(e.pointerId);
      return;
    }
    if (kind === "text" && !caption.value.trim()) {
      caption.focus();
      return;
    }
    if (kind === "image" && !pendingImage) {
      replace.click();
      return;
    }
    const item = {
      mode: kind,
      id: serial--,
      x,
      y: y - (kind === "text" ? +size.value : 0),
      w: (view.width * +width.value) / 100,
      image: pendingImage,
      text: caption.value,
      color: color.value,
      align: align.value,
      size: +size.value,
    };
    if (fit(item)) {
      record(item);
      select(item);
    } else caption.setCustomValidity(t("Text is too long for the page."));
  }
  function move(e) {
    if (!drag || !layer.hasPointerCapture(e.pointerId)) return;
    if (drag.stroke) {
      drag.stroke.points.push(point(e));
      redraw();
      return;
    }
    const { item, rect, startX, startY } = drag;
    if (Math.hypot(e.clientX - startX, e.clientY - startY) < 4 && !drag.moved)
      return;
    if (item.mode === "image") imageFor(item);
    const [u, v] = toPage(
      (e.clientX - startX) / rect.width,
      (e.clientY - startY) / rect.height,
    );
    const [u0, v0] = toPage(0, 0);
    const o = {
      ...item,
      x: item.x + (u - u0) * view.width,
      y: item.y + (v - v0) * view.height,
    };
    if (fit(o)) {
      record(o, drag.moved);
      drag.moved = true;
    }
  }
  async function load(n) {
    if (loading) return;
    loading = true;
    turn.disabled = prev.disabled = next.disabled = true;
    layer = null;
    drag = null;
    selected = null;
    page = n;
    signature = "";
    paper.replaceChildren();
    counter.textContent = "…";
    const notice = find("#pdfNotice");
    notice.hidden = true;
    root.closest("form").querySelector(".primary").disabled = true;
    try {
      if (!pdf) {
        await loadFont();
        if (disposed) return;
        pdf = await pdfReader(file);
        if (disposed) {
          pdf.destroy();
          return;
        }
        try {
          model = await (await import("./objects")).inspect(file);
        } catch (e) {
          console.warn(e);
        }
        if (disposed) {
          model?.destroy();
          return;
        }
      }
      const p = await pdf.getPage(n);
      view = p.getViewport({ scale: 1 });
      try {
        items = model?.objects(n, view) || [];
      } catch {
        items = [];
      }
      if (!items.some((item) => item.mode === "text")) {
        notice.textContent = t(
          "No editable text on this page. Add text here or use PDF to Word with OCR on iPhone.",
        );
        notice.hidden = false;
      }
      original = await render(p, 1600 / Math.max(view.width, view.height));
      p.cleanup();
      if (disposed) return;
      base = original.cloneNode();
      base.getContext("2d").drawImage(original, 0, 0);
      layer = base.cloneNode();
      paper.append(base, layer);
      layer.onpointerdown = start;
      layer.onpointermove = move;
      layer.onlostpointercapture = () => (drag = null);
      counter.textContent = n + " / " + pdf.numPages;
      turn.disabled = false;
      prev.disabled = n === 1;
      next.disabled = n === pdf.numPages;
      select(null);
      root.closest("form").querySelector(".primary").disabled = false;
      if (!model)
        help.textContent = t(
          "Object editing unavailable. You can still add text and images.",
        );
    } catch (e) {
      if (!disposed) {
        paper.textContent =
          e.name === "PasswordException"
            ? t("This PDF is locked. Open an unlocked copy to edit it.")
            : t("Could not open PDF.");
        prev.disabled = n <= 1;
        next.disabled = !pdf || n >= pdf.numPages;
        console.warn(e);
      }
    } finally {
      loading = false;
    }
  }
  prev.onclick = () => load(page - 1);
  next.onclick = () => load(page + 1);
  load(1);
  return {
    marks: history,
    source() {
      const changes = [...history]
        .map(([n, stack]) => [n, removed(stack)])
        .filter(([, ids]) => ids.length);
      return changes.length ? model.exportFile(changes) : file;
    },
    destroy() {
      disposed = true;
      pdf?.destroy();
      model?.destroy();
    },
  };
}
