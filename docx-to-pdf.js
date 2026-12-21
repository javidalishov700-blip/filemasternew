// Full-document DOCX -> PDF converter (headings, bold/italic, lists, tables & embedded images).
import { PDFDocument, rgb } from "pdf-lib";

const PAGE_W = 595.28; // A4 width in pt
const PAGE_H = 841.89; // A4 height in pt
const MARGIN = 48;
const CONTENT_W = PAGE_W - MARGIN * 2;

const HEADING_SIZES = { H1: 20, H2: 16, H3: 13.5, H4: 12, H5: 11, H6: 10.5 };

async function decodeDataUrlToJpegOrPng(src, maxDim = 1600) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  try {
    const blob = await new Promise((resolve) =>
      c.toBlob((b) => resolve(b), "image/jpeg", 0.9),
    );
    if (!blob) return null;
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      width: w,
      height: h,
    };
  } finally {
    c.width = 0;
    c.height = 0;
  }
}

function collectRuns(node, style = { bold: false, italic: false }, out = []) {
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.nodeValue.replace(/\r/g, "");
      if (text) out.push({ text, bold: style.bold, italic: style.italic });
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const tag = child.tagName.toUpperCase();
      if (tag === "BR") {
        out.push({ text: "\n", bold: style.bold, italic: style.italic });
      } else if (tag === "IMG") {
        const src = child.getAttribute("src");
        if (src) out.push({ imgSrc: src });
      } else {
        const nextStyle = {
          bold: style.bold || tag === "STRONG" || tag === "B" || tag === "TH",
          italic: style.italic || tag === "EM" || tag === "I",
        };
        collectRuns(child, nextStyle, out);
      }
    }
  }
  return out;
}

function wrapRuns(runs, maxWidth, fontSize, fonts) {
  // Split runs into word tokens while preserving bold/italic styles and explicit newlines
  const lines = [[]];
  let lineW = 0;

  const pickFont = (r) =>
    r.bold ? fonts.bold : r.italic ? fonts.italic : fonts.regular;

  for (const run of runs) {
    if (!run.text) continue;
    const font = pickFont(run);
    const parts = run.text.split(/(\n|\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (part === "\n") {
        lines.push([]);
        lineW = 0;
        continue;
      }
      const isSpace = /^\s+$/.test(part);
      if (isSpace && lines[lines.length - 1].length === 0) continue;

      const partW = font.widthOfTextAtSize(part, fontSize);
      if (lineW + partW <= maxWidth || lines[lines.length - 1].length === 0) {
        // Handle single very long word exceeding maxWidth
        if (partW > maxWidth && !isSpace) {
          let rem = part;
          while (rem.length > 0) {
            let n = rem.length;
            while (n > 1 && font.widthOfTextAtSize(rem.slice(0, n), fontSize) > maxWidth) {
              n--;
            }
            const slice = rem.slice(0, n);
            lines[lines.length - 1].push({ text: slice, font });
            rem = rem.slice(n);
            if (rem.length > 0) {
              lines.push([]);
              lineW = 0;
            } else {
              lineW = font.widthOfTextAtSize(slice, fontSize);
            }
          }
        } else {
          lines[lines.length - 1].push({ text: part, font });
          lineW += partW;
        }
      } else {
        if (isSpace) continue;
        lines.push([{ text: part, font }]);
        lineW = partW;
      }
    }
  }
  return lines.filter((l, idx) => l.length > 0 || idx < lines.length - 1);
}

export async function docxToPdf(file) {
  const [mammothMod, fontkitMod, regUrl, boldUrl, italicUrl] = await Promise.all([
    import("mammoth/mammoth.browser.js"),
    import("@pdf-lib/fontkit"),
    import("dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url"),
    import("dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf?url"),
    import("dejavu-fonts-ttf/ttf/DejaVuSans-Oblique.ttf?url"),
  ]);

  const mammoth = mammothMod.default || mammothMod;
  const htmlResult = await mammoth.convertToHtml({
    arrayBuffer: await file.arrayBuffer(),
  });
  const doc = new DOMParser().parseFromString(
    htmlResult.value || "",
    "text/html",
  );

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkitMod.default || fontkitMod);

  const [regBuf, boldBuf, italicBuf] = await Promise.all([
    fetch(regUrl.default).then((r) => r.arrayBuffer()),
    fetch(boldUrl.default).then((r) => r.arrayBuffer()),
    fetch(italicUrl.default).then((r) => r.arrayBuffer()),
  ]);

  const fonts = {
    regular: await pdf.embedFont(regBuf, { subset: true }),
    bold: await pdf.embedFont(boldBuf, { subset: true }),
    italic: await pdf.embedFont(italicBuf, { subset: true }),
  };

  let page = pdf.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;

  const ensureSpace = (needed) => {
    if (y - needed < MARGIN) {
      page = pdf.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - MARGIN;
    }
  };

  const drawImageSrc = async (src) => {
    try {
      const decoded = await decodeDataUrlToJpegOrPng(src);
      if (!decoded) return;
      const embedded = await pdf.embedJpg(decoded.bytes);
      const maxW = CONTENT_W;
      const maxH = PAGE_H - MARGIN * 2 - 16;
      const scale = Math.min(1, maxW / decoded.width, maxH / decoded.height);
      const drawW = Math.max(20, decoded.width * scale);
      const drawH = Math.max(20, decoded.height * scale);
      ensureSpace(drawH + 10);
      const x = MARGIN + (CONTENT_W - drawW) / 2;
      page.drawImage(embedded, {
        x,
        y: y - drawH,
        width: drawW,
        height: drawH,
      });
      y -= drawH + 12;
    } catch {
      // Skip unreadable/corrupt embedded images without failing whole document
    }
  };

  const drawWrappedRuns = async (
    runs,
    { fontSize = 11, indent = 0, spaceBefore = 0, spaceAfter = 7, color = rgb(0.1, 0.12, 0.16) } = {},
  ) => {
    if (spaceBefore > 0 && y < PAGE_H - MARGIN) y -= spaceBefore;
    const lineHeight = fontSize * 1.42;
    const maxWidth = Math.max(80, CONTENT_W - indent);

    // Split around inline images so images render in exact document flow
    let textBatch = [];
    const flushText = () => {
      if (!textBatch.length) return;
      const lines = wrapRuns(textBatch, maxWidth, fontSize, fonts);
      for (const line of lines) {
        ensureSpace(lineHeight);
        let x = MARGIN + indent;
        for (const seg of line) {
          page.drawText(seg.text, {
            x,
            y: y - fontSize,
            size: fontSize,
            font: seg.font,
            color,
          });
          x += seg.font.widthOfTextAtSize(seg.text, fontSize);
        }
        y -= lineHeight;
      }
      textBatch = [];
    };

    for (const r of runs) {
      if (r.imgSrc) {
        flushText();
        await drawImageSrc(r.imgSrc);
      } else {
        textBatch.push(r);
      }
    }
    flushText();
    y -= spaceAfter;
  };

  const drawTable = async (tableEl) => {
    const trs = [...tableEl.querySelectorAll("tr")];
    if (!trs.length) return;
    const colCount = Math.max(
      1,
      ...trs.map((tr) => tr.querySelectorAll("th, td").length),
    );
    const colW = CONTENT_W / colCount;
    const padX = 6;
    const padY = 5;
    const fontSize = colCount > 5 ? 8.5 : 9.5;
    const lineH = fontSize * 1.35;

    if (y < PAGE_H - MARGIN) y -= 6;

    for (let rIdx = 0; rIdx < trs.length; rIdx++) {
      const tr = trs[rIdx];
      const cellEls = [...tr.querySelectorAll("th, td")];
      const isHeader =
        rIdx === 0 && cellEls.some((c) => c.tagName.toUpperCase() === "TH");

      const wrappedCells = Array.from({ length: colCount }, (_, ci) => {
        const el = cellEls[ci];
        if (!el) return [];
        const runs = collectRuns(el, { bold: isHeader, italic: false }).filter(
          (r) => r.text,
        );
        return wrapRuns(runs, Math.max(20, colW - padX * 2), fontSize, fonts);
      });

      const maxLines = Math.max(1, ...wrappedCells.map((l) => l.length));
      const rowH = maxLines * lineH + padY * 2;
      ensureSpace(rowH);

      for (let ci = 0; ci < colCount; ci++) {
        const cellX = MARGIN + ci * colW;
        const cellY = y - rowH;
        if (isHeader) {
          page.drawRectangle({
            x: cellX,
            y: cellY,
            width: colW,
            height: rowH,
            color: rgb(0.94, 0.95, 0.98),
          });
        }
        page.drawRectangle({
          x: cellX,
          y: cellY,
          width: colW,
          height: rowH,
          borderColor: rgb(0.8, 0.83, 0.88),
          borderWidth: 0.6,
        });

        let ty = y - padY - fontSize;
        for (const line of wrappedCells[ci]) {
          let tx = cellX + padX;
          for (const seg of line) {
            page.drawText(seg.text, {
              x: tx,
              y: ty,
              size: fontSize,
              font: seg.font,
              color: rgb(0.1, 0.12, 0.16),
            });
            tx += seg.font.widthOfTextAtSize(seg.text, fontSize);
          }
          ty -= lineH;
        }
      }
      y -= rowH;
    }
    y -= 10;
  };

  const renderElement = async (el, listDepth = 0) => {
    const tag = el.tagName?.toUpperCase();
    if (!tag) return;

    if (HEADING_SIZES[tag]) {
      const runs = collectRuns(el, { bold: true, italic: false });
      await drawWrappedRuns(runs, {
        fontSize: HEADING_SIZES[tag],
        spaceBefore: tag === "H1" ? 10 : 7,
        spaceAfter: 6,
      });
    } else if (tag === "P" || tag === "BLOCKQUOTE") {
      const runs = collectRuns(el);
      await drawWrappedRuns(runs, {
        fontSize: 11,
        indent: tag === "BLOCKQUOTE" ? 18 : 0,
        spaceAfter: 7,
      });
    } else if (tag === "UL" || tag === "OL") {
      let idx = 1;
      for (const child of el.children) {
        if (child.tagName.toUpperCase() === "LI") {
          const prefix = tag === "OL" ? `${idx++}. ` : "• ";
          const runs = [{ text: prefix, bold: true, italic: false }];
          for (const n of child.childNodes) {
            if (
              n.nodeType === Node.ELEMENT_NODE &&
              (n.tagName.toUpperCase() === "UL" ||
                n.tagName.toUpperCase() === "OL")
            ) {
              continue;
            }
            collectRuns(
              { childNodes: [n] },
              { bold: false, italic: false },
              runs,
            );
          }
          await drawWrappedRuns(runs, {
            fontSize: 11,
            indent: 16 + listDepth * 14,
            spaceAfter: 4,
          });
          for (const sub of child.children) {
            const st = sub.tagName.toUpperCase();
            if (st === "UL" || st === "OL") {
              await renderElement(sub, listDepth + 1);
            }
          }
        }
      }
      y -= 4;
    } else if (tag === "TABLE") {
      await drawTable(el);
    } else if (tag === "IMG") {
      const src = el.getAttribute("src");
      if (src) await drawImageSrc(src);
    } else {
      for (const child of el.children) {
        await renderElement(child, listDepth);
      }
    }
  };

  for (const child of doc.body.children) {
    await renderElement(child);
  }

  return pdf.save({ useObjectStreams: true });
}
