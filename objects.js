import { init } from "@embedpdf/pdfium";
import wasm from "@embedpdf/pdfium/pdfium.wasm?url";
import { t } from "./i18n";
let instance;
async function start() {
  const lib = await init({
    wasmBinary: await (await fetch(wasm)).arrayBuffer(),
  });
  lib.PDFiumExt_Init();
  return lib;
}
function check(n) {
  if (!n) throw Error(t("Could not edit this PDF."));
  return n;
}
export async function inspect(file) {
  const api = await (instance ??= start());
  const m = api.pdfium,
    { malloc, free } = m.wasmExports;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const ptr = check(malloc(bytes.length));
  m.HEAPU8.set(bytes, ptr);
  const open = () => api.FPDF_LoadMemDocument(ptr, bytes.length, "");
  const doc = open();
  if (!doc) {
    free(ptr);
    check(false);
  }
  function objects(number, view) {
    const page = check(api.FPDF_LoadPage(doc, number - 1));
    const textPage = api.FPDFText_LoadPage(page);
    const a = check(malloc(32)),
      list = [];
    try {
      for (let id = 0; id < api.FPDFPage_CountObjects(page); id++) {
        const obj = api.FPDFPage_GetObject(page, id),
          type = api.FPDFPageObj_GetType(obj);
        if (type !== 1 && type !== 3) continue;
        if (!api.FPDFPageObj_GetBounds(obj, a, a + 4, a + 8, a + 12)) continue;
        const [x1, y1, x2, y2] = view.convertToViewportRectangle(
          Array.from({ length: 4 }, (_, i) => m.getValue(a + 4 * i, "float")),
        );
        const x = Math.min(x1, x2),
          y = Math.min(y1, y2),
          w = Math.abs(x2 - x1),
          h = Math.abs(y2 - y1);
        if (
          !w ||
          !h ||
          x > view.width ||
          y > view.height ||
          x + w < 0 ||
          y + h < 0
        )
          continue;
        const item = { id, x, y, w, h, mode: type === 1 ? "text" : "image" };
        if (type === 1) {
          const length = api.FPDFTextObj_GetText(obj, textPage, 0, 0);
          if (length <= 2) continue;
          const p = check(malloc(length));
          try {
            api.FPDFTextObj_GetText(obj, textPage, p, length);
            item.text = m.UTF16ToString(p).replace(/[\r\n]+$/, "");
          } finally {
            free(p);
          }
          if (!item.text.trim()) continue;
          item.color = "#111111";
          if (api.FPDFPageObj_GetFillColor(obj, a, a + 4, a + 8, a + 12))
            item.color =
              "#" +
              [0, 4, 8]
                .map((i) =>
                  m
                    .getValue(a + i, "i32")
                    .toString(16)
                    .padStart(2, "0"),
                )
                .join("");
          const matrix = api.FPDFPageObj_GetMatrix(obj, a)
            ? Array.from({ length: 6 }, (_, i) =>
                m.getValue(a + i * 4, "float"),
              )
            : [1, 0, 0, 1, 0, 0];
          const size = api.FPDFTextObj_GetFontSize(obj, a)
            ? m.getValue(a, "float") * Math.hypot(matrix[2], matrix[3])
            : h;
          item.size = Math.max(1, Math.min(size || h, Math.max(h * 2, 8)));
          const origin = view.convertToViewportPoint(matrix[4], matrix[5]);
          item.baseline =
            origin[1] > y && origin[1] < y + h * 1.8 ? origin[1] - y : h;
        }
        list.push(item);
      }
      return list;
    } finally {
      free(a);
      api.FPDFText_ClosePage(textPage);
      api.FPDF_ClosePage(page);
    }
  }
  // Work on a fresh document so undo and failed exports never mutate the source.
  function remove(document, number, ids, save, canvas, only) {
    const page = check(api.FPDF_LoadPage(document, number - 1));
    try {
      if (only != null) {
        for (let i = 0; i < api.FPDFPage_CountObjects(page); i++) {
          if (i !== only)
            check(
              api.FPDFPageObj_SetIsActive(
                api.FPDFPage_GetObject(page, i),
                false,
              ),
            );
        }
      }
      for (const id of [...ids].sort((a, b) => b - a)) {
        const obj = check(api.FPDFPage_GetObject(page, id));
        check(api.FPDFPage_RemoveObject(page, obj));
        api.FPDFPageObj_Destroy(obj);
      }
      if (save) check(api.FPDFPage_GenerateContent(page));
      if (canvas) {
        const { width: w, height: h } = canvas;
        const bitmap = check(api.FPDFBitmap_Create(w, h, 1));
        try {
          api.FPDFBitmap_FillRect(
            bitmap,
            0,
            0,
            w,
            h,
            only == null ? 0xffffffff : 0,
          );
          api.FPDF_RenderPageBitmap(
            bitmap,
            page,
            0,
            0,
            w,
            h,
            0,
            only == null ? 17 : 16,
          );
          const offset = api.FPDFBitmap_GetBuffer(bitmap);
          const pixels = new Uint8ClampedArray(
            m.HEAPU8.buffer,
            offset,
            4 * w * h,
          ).slice();
          if (only == null)
            for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
          canvas
            .getContext("2d")
            .putImageData(new ImageData(pixels, w, h), 0, 0);
        } finally {
          api.FPDFBitmap_Destroy(bitmap);
        }
      }
    } finally {
      api.FPDF_ClosePage(page);
    }
  }
  function preview(number, ids, canvas, only) {
    const copy = check(open());
    try {
      remove(copy, number, ids, false, canvas, only);
    } finally {
      api.FPDF_CloseDocument(copy);
    }
  }
  function exportFile(changes) {
    const copy = check(open()),
      writer = check(api.PDFiumExt_OpenFileWriter());
    try {
      for (const [number, ids] of changes) remove(copy, number, ids, true);
      api.PDFiumExt_SaveAsCopy(copy, writer);
      const size = check(api.PDFiumExt_GetFileWriterSize(writer)),
        p = check(malloc(size));
      try {
        api.PDFiumExt_GetFileWriterData(writer, p, size);
        return new File([m.HEAPU8.slice(p, p + size)], file.name, {
          type: "application/pdf",
        });
      } finally {
        free(p);
      }
    } finally {
      api.PDFiumExt_CloseFileWriter(writer);
      api.FPDF_CloseDocument(copy);
    }
  }
  return {
    objects,
    preview,
    exportFile,
    destroy() {
      api.FPDF_CloseDocument(doc);
      free(ptr);
    },
  };
}
