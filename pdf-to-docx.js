// Full-document PDF -> DOCX converter (layout, typography, tables, embedded images & scanned pages).

const mulMatrix = (m1, m2) => [
  m1[0] * m2[0] + m1[2] * m2[1],
  m1[1] * m2[0] + m1[3] * m2[1],
  m1[0] * m2[2] + m1[2] * m2[3],
  m1[1] * m2[2] + m1[3] * m2[3],
  m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
  m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
];

const applyMatrix = (m, x, y) => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

function getPdfObj(pool, name, timeoutMs = 1500) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      resolve(val || null);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    try {
      if (pool.has(name)) {
        const val = pool.get(name);
        clearTimeout(timer);
        finish(val);
        return;
      }
      pool.get(name, (val) => {
        clearTimeout(timer);
        finish(val);
      });
    } catch {
      clearTimeout(timer);
      finish(null);
    }
  });
}

async function pdfImageToBytes(img, maxDim = 1500) {
  if (!img || !img.width || !img.height) return null;
  const srcW = img.width;
  const srcH = img.height;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const out = document.createElement("canvas");
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext("2d");

  let tmp = null;
  try {
    if (img.bitmap) {
      ctx.drawImage(img.bitmap, 0, 0, outW, outH);
    } else if (img.data && img.data.length) {
      const pixels = srcW * srcH;
      const rgba = new Uint8ClampedArray(pixels * 4);
      const d = img.data;
      if (d.length >= pixels * 4) {
        rgba.set(d.subarray(0, pixels * 4));
      } else if (d.length >= pixels * 3) {
        for (let i = 0, j = 0; i < pixels; i++, j += 3) {
          rgba[i * 4] = d[j];
          rgba[i * 4 + 1] = d[j + 1];
          rgba[i * 4 + 2] = d[j + 2];
          rgba[i * 4 + 3] = 255;
        }
      } else if (d.length >= pixels) {
        for (let i = 0; i < pixels; i++) {
          const v = d[i];
          rgba[i * 4] = v;
          rgba[i * 4 + 1] = v;
          rgba[i * 4 + 2] = v;
          rgba[i * 4 + 3] = 255;
        }
      } else {
        return null;
      }
      tmp = document.createElement("canvas");
      tmp.width = srcW;
      tmp.height = srcH;
      tmp.getContext("2d").putImageData(new ImageData(rgba, srcW, srcH), 0, 0);
      ctx.drawImage(tmp, 0, 0, outW, outH);
    } else {
      return null;
    }

    // Paint white background for JPEG export so transparent PNGs don't turn black
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outW, outH);
    ctx.restore();

    const blob = await new Promise((resolve) =>
      out.toBlob((b) => resolve(b), "image/jpeg", 0.88),
    );
    if (!blob) return null;
    return {
      data: new Uint8Array(await blob.arrayBuffer()),
      type: "jpg",
      pixelWidth: outW,
      pixelHeight: outH,
    };
  } catch {
    return null;
  } finally {
    out.width = 0;
    out.height = 0;
    if (tmp) {
      tmp.width = 0;
      tmp.height = 0;
    }
  }
}

async function extractPageGraphics(page, pageHeight, OPS) {
  const images = [];
  let vectorOps = 0;
  try {
    const opList = await page.getOperatorList();
    const stack = [];
    let ctm = [1, 0, 0, 1, 0, 0];

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];

      if (fn === OPS.save) {
        stack.push(ctm.slice());
      } else if (fn === OPS.restore) {
        ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
      } else if (fn === OPS.transform && args && args.length >= 6) {
        ctm = mulMatrix(ctm, args);
      } else if (
        fn === OPS.stroke ||
        fn === OPS.fill ||
        fn === OPS.eoFill ||
        fn === OPS.fillStroke ||
        fn === OPS.rectangle
      ) {
        vectorOps++;
      } else if (
        fn === OPS.paintImageXObject ||
        fn === OPS.paintInlineImageXObject ||
        fn === OPS.paintImageXObjectRepeat
      ) {
        const p0 = applyMatrix(ctm, 0, 0);
        const p1 = applyMatrix(ctm, 1, 0);
        const p2 = applyMatrix(ctm, 0, 1);
        const p3 = applyMatrix(ctm, 1, 1);
        const minX = Math.min(p0[0], p1[0], p2[0], p3[0]);
        const maxX = Math.max(p0[0], p1[0], p2[0], p3[0]);
        const minY = Math.min(p0[1], p1[1], p2[1], p3[1]);
        const maxY = Math.max(p0[1], p1[1], p2[1], p3[1]);
        const widthPt = maxX - minX;
        const heightPt = maxY - minY;
        // Skip tiny 1px spacer/mask artifacts
        if (widthPt < 16 || heightPt < 16) continue;

        let rawImg = null;
        if (fn === OPS.paintInlineImageXObject) {
          rawImg = args?.[0] || null;
        } else {
          const name = args?.[0];
          if (typeof name === "string") {
            rawImg = name.startsWith("g_")
              ? await getPdfObj(page.commonObjs, name)
              : await getPdfObj(page.objs, name);
          }
        }
        if (!rawImg) continue;
        const encoded = await pdfImageToBytes(rawImg);
        if (!encoded) continue;
        images.push({
          ...encoded,
          xPt: minX,
          topY: Math.max(0, pageHeight - maxY),
          widthPt,
          heightPt,
        });
      }
    }
  } catch {
    // Graceful fallback if operator list cannot be inspected
  }
  return { images, vectorOps };
}

function buildVisualLines(textContent, pageHeight) {
  const styles = textContent.styles || {};
  const items = [];
  for (const it of textContent.items || []) {
    if (!it.str) continue;
    const tr = it.transform || [11, 0, 0, 11, 0, 0];
    const fontSize = Math.max(
      6,
      Math.min(72, Math.hypot(tr[0], tr[1]) || it.height || 11),
    );
    const x = tr[4];
    const topY = pageHeight - tr[5];
    const width = Math.max(0, it.width || 0);
    const fontMeta = `${it.fontName || ""} ${styles[it.fontName]?.fontFamily || ""}`;
    const bold = /bold|black|heavy|demi|semibold/i.test(fontMeta);
    const italics = /italic|oblique|slant/i.test(fontMeta);
    items.push({ str: it.str, x, topY, width, fontSize, bold, italics });
  }

  items.sort((a, b) => a.topY - b.topY || a.x - b.x);

  const lines = [];
  for (const item of items) {
    let target = null;
    for (let i = lines.length - 1; i >= Math.max(0, lines.length - 5); i--) {
      const ln = lines[i];
      if (Math.abs(item.topY - ln.topY) <= Math.max(3, ln.fontSize * 0.45)) {
        target = ln;
        break;
      }
    }
    if (!target) {
      lines.push({
        topY: item.topY,
        fontSize: item.fontSize,
        items: [item],
      });
    } else {
      target.items.push(item);
      target.fontSize = Math.max(target.fontSize, item.fontSize);
    }
  }

  return lines
    .map((ln) => {
      ln.items.sort((a, b) => a.x - b.x);
      // Split into column cells if there are wide horizontal gaps (> 2.2 * fontSize)
      const cells = [];
      let current = [];
      for (let i = 0; i < ln.items.length; i++) {
        const cur = ln.items[i];
        const prev = ln.items[i - 1];
        if (prev) {
          const gap = cur.x - (prev.x + prev.width);
          if (gap > Math.max(18, ln.fontSize * 2.2)) {
            if (current.length) cells.push(current);
            current = [cur];
            continue;
          }
          if (
            gap > ln.fontSize * 0.16 &&
            !prev.str.endsWith(" ") &&
            !cur.str.startsWith(" ")
          ) {
            current.push({ ...cur, str: " " + cur.str });
            continue;
          }
        }
        current.push(cur);
      }
      if (current.length) cells.push(current);

      const first = ln.items[0];
      const last = ln.items[ln.items.length - 1];
      const text = ln.items
        .map((x) => x.str)
        .join("")
        .trim();
      return {
        topY: ln.topY,
        fontSize: ln.fontSize,
        minX: first.x,
        maxX: last.x + last.width,
        cells,
        text,
      };
    })
    .filter((ln) => ln.text.length > 0);
}

export async function pdfToDocx(pdf, { render, encode, bytes, readScan, onProgress }) {
  const [
    docx,
    pdfjs,
  ] = await Promise.all([
    import("docx"),
    import("pdfjs-dist/legacy/build/pdf.mjs"),
  ]);

  const {
    Document,
    Packer,
    Paragraph,
    TextRun,
    ImageRun,
    Table,
    TableRow,
    TableCell,
    WidthType,
    BorderStyle,
    AlignmentType,
    PageOrientation,
  } = docx;
  const OPS = pdfjs.OPS;

  const makeRuns = (items) =>
    items.map(
      (it) =>
        new TextRun({
          text: it.str,
          size: Math.round(it.fontSize * 2),
          bold: it.bold || undefined,
          italics: it.italics || undefined,
          font: "Calibri",
        }),
    );

  const sections = [];

  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    try {
      const vp = page.getViewport({ scale: 1 });
      const pageW = vp.width;
      const pageH = vp.height;
      const isLandscape = pageW > pageH;

      // Page margins (in PDF points): 36pt (0.5 in) for rich layout, 18pt for full-page image
      const marginPt = 36;
      const contentWidthPx = Math.round(((pageW - marginPt * 2) / 72) * 96);
      const contentHeightPx = Math.round(((pageH - marginPt * 2) / 72) * 96);

      const textContent = await page.getTextContent();
      const lines = buildVisualLines(textContent, pageH);
      const totalChars = lines.reduce((acc, l) => acc + l.text.length, 0);

      const { images, vectorOps } = await extractPageGraphics(page, pageH, OPS);

      const children = [];
      const isVisualOrScanned =
        totalChars < 15 || (vectorOps > 85 && images.length === 0 && totalChars < 350);

      if (isVisualOrScanned) {
        // Render full page as crisp high-resolution visual image so nothing is lost
        const c = await render(page, 1.8);
        try {
          const ctx = c.getContext("2d");
          ctx.save();
          ctx.globalCompositeOperation = "destination-over";
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.restore();
          const imgBytes = await bytes(await encode(c, "jpg", 0.88));
          const fitScale = Math.min(
            contentWidthPx / c.width,
            contentHeightPx / c.height,
          );
          children.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 80 },
              children: [
                new ImageRun({
                  data: imgBytes,
                  type: "jpg",
                  transformation: {
                    width: Math.max(40, Math.round(c.width * fitScale)),
                    height: Math.max(40, Math.round(c.height * fitScale)),
                  },
                }),
              ],
            }),
          );
        } finally {
          c.width = 0;
          c.height = 0;
        }

        // If scanned page has OCR text via readScan, append editable text below
        if (totalChars < 15 && readScan) {
          try {
            const ocrText = (await readScan(page)) || "";
            for (const row of ocrText.split("\n")) {
              if (!row.trim()) continue;
              children.push(
                new Paragraph({
                  spacing: { after: 80 },
                  children: [new TextRun({ text: row.trim(), size: 22, font: "Calibri" })],
                }),
              );
            }
          } catch {
            // Keep visual page image even if OCR fails
          }
        }
      } else {
        // Build ordered blocks (paragraphs + detected tables + embedded images) by Y position
        const blocks = [];
        let i = 0;
        while (i < lines.length) {
          const ln = lines[i];
          // Check for consecutive multi-column lines -> real Word Table
          if (ln.cells.length >= 2 && ln.cells.length <= 8) {
            const tableRows = [ln];
            let j = i + 1;
            while (
              j < lines.length &&
              lines[j].cells.length >= 2 &&
              lines[j].cells.length <= 8 &&
              lines[j].topY - lines[j - 1].topY < Math.max(32, ln.fontSize * 3.2)
            ) {
              tableRows.push(lines[j]);
              j++;
            }
            if (tableRows.length >= 2) {
              const colCount = Math.max(...tableRows.map((r) => r.cells.length));
              const border = {
                style: BorderStyle.SINGLE,
                size: 4,
                color: "D8DDE6",
              };
              const table = new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: {
                  top: border,
                  bottom: border,
                  left: border,
                  right: border,
                  insideHorizontal: border,
                  insideVertical: border,
                },
                rows: tableRows.map(
                  (r) =>
                    new TableRow({
                      children: Array.from({ length: colCount }, (_, ci) => {
                        const cellItems = r.cells[ci] || [];
                        return new TableCell({
                          margins: { top: 60, bottom: 60, left: 100, right: 100 },
                          children: [
                            new Paragraph({
                              spacing: { before: 0, after: 0 },
                              children: cellItems.length
                                ? makeRuns(cellItems)
                                : [new TextRun({ text: "" })],
                            }),
                          ],
                        });
                      }),
                    }),
                ),
              });
              blocks.push({ topY: tableRows[0].topY, node: table });
              i = j;
              continue;
            }
          }

          // Standard formatted paragraph
          const prevLine = i > 0 ? lines[i - 1] : null;
          const gapPt = prevLine ? Math.max(0, ln.topY - prevLine.topY - ln.fontSize) : 0;
          const spaceBefore = prevLine ? Math.min(360, Math.round(gapPt * 14)) : 0;

          const lineWidth = ln.maxX - ln.minX;
          const lineCenter = (ln.minX + ln.maxX) / 2;
          let alignment = AlignmentType.LEFT;
          if (lineWidth < pageW * 0.72 && Math.abs(lineCenter - pageW / 2) < 26) {
            alignment = AlignmentType.CENTER;
          } else if (ln.minX > pageW * 0.55 && pageW - ln.maxX < 70) {
            alignment = AlignmentType.RIGHT;
          }

          const flatItems = ln.cells.flatMap((cell, idx) =>
            idx === 0 ? cell : [{ ...cell[0], str: "   " + cell[0].str }, ...cell.slice(1)],
          );

          blocks.push({
            topY: ln.topY,
            node: new Paragraph({
              alignment,
              spacing: { before: spaceBefore, after: 60 },
              children: makeRuns(flatItems),
            }),
          });
          i++;
        }

        // Insert extracted embedded images at their exact vertical Y position
        for (const img of images) {
          const wPx = Math.round((img.widthPt / 72) * 96);
          const hPx = Math.round((img.heightPt / 72) * 96);
          const fit = Math.min(
            1,
            contentWidthPx / Math.max(1, wPx),
            (contentHeightPx * 0.85) / Math.max(1, hPx),
          );
          const finalW = Math.max(24, Math.round(wPx * fit));
          const finalH = Math.max(24, Math.round(hPx * fit));
          blocks.push({
            topY: img.topY,
            node: new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 100, after: 100 },
              children: [
                new ImageRun({
                  data: img.data,
                  type: img.type,
                  transformation: { width: finalW, height: finalH },
                }),
              ],
            }),
          });
        }

        blocks.sort((a, b) => a.topY - b.topY);
        for (const b of blocks) children.push(b.node);
      }

      const marginTwips = Math.round(marginPt * 20);
      sections.push({
        properties: {
          page: {
            size: {
              width: Math.round((isLandscape ? pageH : pageW) * 20),
              height: Math.round((isLandscape ? pageW : pageH) * 20),
              orientation: isLandscape
                ? PageOrientation.LANDSCAPE
                : PageOrientation.PORTRAIT,
            },
            margin: {
              top: marginTwips,
              bottom: marginTwips,
              left: marginTwips,
              right: marginTwips,
            },
          },
        },
        children: children.length ? children : [new Paragraph({ text: "" })],
      });

      onProgress?.(Math.min(99, Math.round((pageNum / pdf.numPages) * 100)));
    } finally {
      page.cleanup();
    }
  }

  onProgress?.(100);
  return Packer.toBlob(new Document({ sections }));
}
