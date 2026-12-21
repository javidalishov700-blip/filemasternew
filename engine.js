import { annotate } from "./marks";
import fontUrl from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import { t, lang } from "./i18n";
import { PDFDocument, degrees } from "pdf-lib";
import { zipSync, unzipSync } from "fflate";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
export const ext = (f) => f.name.split(".").pop().toLowerCase();
const fail = (m) => {
  throw Error(m);
};
const bytes = async (f) => new Uint8Array(await f.arrayBuffer());
const canvas = (w, h) =>
  Object.assign(document.createElement("canvas"), { width: w, height: h });
export const encode = (c, type = "jpg", q = 0.9) =>
  new Promise((resolve, reject) =>
    c.toBlob(
      (b) =>
        b?.type === "image/" + (type === "jpg" ? "jpeg" : type)
          ? resolve(b)
          : reject(Error(t("Unsupported output format."))),
      "image/" + (type === "jpg" ? "jpeg" : type),
      q,
    ),
  );
export async function picture(f, max) {
  const img = new Image(),
    url = URL.createObjectURL(f);
  try {
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.width, img.height)),
      c = canvas(Math.max(1, Math.round(img.width * scale)), Math.max(1, Math.round(img.height * scale))),
      ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function pdfReader(f) {
  const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")
  ).default;
  return pdf.getDocument({ data: await bytes(f), isEvalSupported: false })
    .promise;
}
export async function render(page, scale) {
  const v = page.getViewport({ scale });
  if (v.width * v.height > 16000000) fail(t("Page too large."));
  const c = canvas(v.width, v.height);
  await page.render({ viewport: v, canvasContext: c.getContext("2d") }).promise;
  return c;
}
async function addCanvas(pdf, c, quality) {
  const ctx = c.getContext("2d");
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "white";
  ctx.fillRect(0,0,c.width,c.height);
  const jpg = await encode(c, "jpg", quality);
  c.width = 0;
  const img = await pdf.embedJpg(await bytes(jpg));
  const page = pdf.addPage([img.width / 2, img.height / 2]);
  page.drawImage(img, {
    x: 0,
    y: 0,
    width: page.getWidth(),
    height: page.getHeight(),
  });
}
async function textOutput(t, to) {
  if (to === "txt") return t;
  if (to === "docx") {
    const { Document, Packer, Paragraph } = await import("docx");
    return Packer.toBlob(
      new Document({
        sections: [
          { children: t.split("\n").map((text) => new Paragraph({ text })) },
        ],
      }),
    );
  }
  const pdf = await PDFDocument.create();
  pdf.registerFontkit((await import("@pdf-lib/fontkit")).default);
  const font = await pdf.embedFont(await (await fetch(fontUrl)).arrayBuffer(), {
    subset: true,
  });
  let page = pdf.addPage(),
    y = 790;
  for (let row of t.replaceAll("\r", "").replaceAll("\t", "    ").split("\n")) {
    do {
      let n = Math.min(row.length, 96);
      while (n > 1 && font.widthOfTextAtSize(row.slice(0, n), 12) > 510) n--;
      if (n < row.length && row.lastIndexOf(" ", n) > 0)
        n = row.lastIndexOf(" ", n) + 1;
      if (y < 50) {
        page = pdf.addPage();
        y = 790;
      }
      page.drawText(row.slice(0, n), { font, size: 12, x: 42, y });
      row = row.slice(n);
      y -= 18;
    } while (row);
  }
  return pdf.save();
}
function cellFor(value) {
  if (typeof value === "number" && Number.isFinite(value))
    return { value, type: Number };
  if (typeof value === "boolean") return { value, type: Boolean };
  if (
    typeof value === "string" &&
    /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value.trim())
  ) {
    const n = Number(value.trim());
    if (Number.isSafeInteger(n) || value.includes("."))
      return { value: n, type: Number };
  }
  return { value: value == null ? "" : String(value), type: String };
}
function rowsFromJson(raw) {
  if (!Array.isArray(raw)) fail(t("First worksheet only. Use an array of rows for JSON."));
  if (!raw.length) return [];
  if (Array.isArray(raw[0])) return raw;
  if (typeof raw[0] === "object" && raw[0] !== null) {
    const headers = [...new Set(raw.flatMap((row) => Object.keys(row || {})))];
    return [headers, ...raw.map((row) => headers.map((k) => row?.[k] ?? ""))];
  }
  return raw.map((v) => [v]);
}
async function table(f, to) {
  const Papa = (await import("papaparse")).default;
  let data;
  if (ext(f) === "xlsx") {
    data = await (await import("read-excel-file/browser")).readSheet(f);
  } else if (ext(f) === "json") {
    data = rowsFromJson(JSON.parse(await f.text()));
  } else {
    data = Papa.parse(await f.text()).data;
  }
  if (to === "xlsx") {
    const write = (await import("write-excel-file/browser")).default;
    return write(data.map((row) => row.map(cellFor))).toBlob();
  }
  return to === "json"
    ? JSON.stringify(data, null, 2)
    : Papa.unparse(data, { escapeFormulae: true });
}
async function audio(f, to, bitrate = 192, onProgress) {
  const context = new AudioContext({ sampleRate: 44100 });
  try {
    const a = await context.decodeAudioData(await f.arrayBuffer()),
      channels = Math.min(a.numberOfChannels, 2);
    const samples = Array.from({ length: channels }, (_, i) =>
      Int16Array.from(
        a.getChannelData(i),
        (x) => Math.max(-1, Math.min(1, x)) * 32767,
      ),
    );
    if (to === "mp3") {
      const { Mp3Encoder } = await import("@breezystack/lamejs"),
        encoder = new Mp3Encoder(channels, a.sampleRate, Number(bitrate)),
        chunks = [];
      let step = 0;
      for (let i = 0; i < a.length; i += 1152) {
        chunks.push(
          encoder.encodeBuffer(...samples.map((s) => s.subarray(i, i + 1152))),
        );
        if (++step % 200 === 0) {
          onProgress?.(Math.min(99, Math.round((i / a.length) * 100)));
          await new Promise((r) => setTimeout(r, 0));
        }
      }
      onProgress?.(100);
      return new Blob([...chunks, encoder.flush()]);
    }
    const size = a.length * channels * 2,
      b = new ArrayBuffer(44 + size),
      v = new DataView(b);
    for (const [i, s] of [
      [0, "RIFF"],
      [8, "WAVEfmt "],
      [36, "data"],
    ])
      new Uint8Array(b, i, s.length).set(new TextEncoder().encode(s));
    for (const [i, x] of [
      [4, size + 36],
      [16, 16],
      [24, a.sampleRate],
      [28, a.sampleRate * channels * 2],
      [40, size],
    ])
      v.setUint32(i, x, true);
    for (const [i, x] of [
      [20, 1],
      [22, channels],
      [32, channels * 2],
      [34, 16],
    ])
      v.setUint16(i, x, true);
    for (let i = 0; i < a.length; i++)
      for (let j = 0; j < channels; j++)
        v.setInt16(44 + 2 * (i * channels + j), samples[j][i], true);
    return b;
  } finally {
    await context.close();
  }
}
export const isYoutube = (host) =>
  /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)\.?$/i.test(host);
function urlBaseName(u) {
  try {
    const seg = decodeURIComponent(u.pathname.split("/").pop() || "")
      .replace(/\.[^.]+$/, "")
      .trim();
    return seg || "FileWing";
  } catch {
    return "FileWing";
  }
}
function detectMedia(data) {
  if (data.length < 12) return null;
  if (
    data[4] === 0x66 &&
    data[5] === 0x74 &&
    data[6] === 0x79 &&
    data[7] === 0x70
  ) {
    const brand = String.fromCharCode(data[8], data[9], data[10], data[11]);
    if (brand === "M4A " || brand === "M4B ") return "m4a";
    if (brand === "qt  ") return "mov";
    return "mp4";
  }
  if (data[0] === 0x49 && data[1] === 0x44 && data[2] === 0x33) return "mp3";
  if (data[0] === 0xff && (data[1] & 0xe0) === 0xe0 && (data[1] & 0x06) !== 0)
    return "mp3";
  return null;
}
async function download(url) {
  const u = new URL(url);
  if (u.protocol !== "https:" || u.username || u.password)
    fail(t("A direct HTTPS link is required."));
  if (isYoutube(u.hostname)) fail(t("Use YouTube Studio for your uploads."));
  let data;
  if (Capacitor.isNativePlatform()) {
    try {
      const head = await CapacitorHttp.request({
        method: "HEAD",
        url: u.href,
        connectTimeout: 15000,
        readTimeout: 15000,
      });
      const len = Number(
        head.headers?.["content-length"] ?? head.headers?.["Content-Length"],
      );
      if (len > 1e8) fail(t("File exceeds the 100 MB limit."));
    } catch (e) {
      if (e.message === t("File exceeds the 100 MB limit.")) throw e;
    }
    const r = await CapacitorHttp.get({
      url: u.href,
      responseType: "arraybuffer",
      connectTimeout: 15000,
      readTimeout: 60000,
    });
    if (r.status < 200 || r.status >= 300) fail(t("Cannot open link."));
    const raw = atob(r.data);
    if (raw.length > 1e8) fail(t("File exceeds the 100 MB limit."));
    data = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) data[i] = raw.charCodeAt(i);
  } else {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    let r;
    try {
      r = await fetch(u, { credentials: "omit", signal: controller.signal });
    } catch {
      fail(t("Download failed. The server may block browser downloads."));
    } finally {
      clearTimeout(timer);
    }
    if (!r.ok) fail(t("Download failed."));
    if (Number(r.headers.get("content-length")) > 1e8)
      fail(t("File exceeds the 100 MB limit."));
    data = new Uint8Array(await r.arrayBuffer());
  }
  if (data.length > 1e8) fail(t("File exceeds the 100 MB limit."));
  const kind = detectMedia(data);
  if (!kind || kind === "mov") fail(t("Link directly to an MP3 or MP4."));
  return [data, kind, urlBaseName(u)];
}
export async function run(
  id,
  files,
  {
    content,
    marks,
    watermark,
    numbers,
    to,
    pages,

    note,
    url,
    quality,
    bitrate,
    readScan,
    width,
    onProgress,
  },
) {
  const f = files[0],
    result = (data, suffix = to, baseName) => ({
      name:
        (baseName || f?.name.replace(/\.[^.]+$/, "") || "FileWing") +
        (baseName ? "." : "-export.") +
        suffix,
      blob: new Blob([data]),
    });
  if (id === "new") return result(await textOutput(content, to));
  if (id === "qr") {
    const qr = (await import("qrcode")).default;
    const c = await qr.toCanvas(content, {
      width: 1024,
      margin: 4,
      errorCorrectionLevel: "M",
    });
    return result(await encode(c, "png"), "png");
  }
  if (id === "link") return result(...(await download(url)));
  if (id === "zip") {
    const entries = Object.create(null);
    for (const file of files) {
      if (entries[file.name]) fail(t("Rename duplicate files."));
      entries[file.name] = await bytes(file);
    }
    return result(zipSync(entries), "zip");
  }
  if (id === "unzip") {
    let size = 0;
    const entries = unzipSync(await bytes(f), {
      filter: (e) => {
        if ((size += e.originalSize) > 100e6) fail(t("Archive too large."));
        return !e.name.endsWith("/");
      },
    });
    return Object.entries(entries).map(([name, data]) => ({
      name: name.split(/[\\/]/).pop(),
      blob: new Blob([data]),
    }));
  }
  if (id === "sound") return result(await audio(f, to, bitrate, onProgress));
  if (id === "table") return result(await table(f, to));
  if (id === "doc") {
    if (ext(f) === "docx" && to === "pdf") {
      const { docxToPdf } = await import("./docx-to-pdf");
      return result(await docxToPdf(f), "pdf");
    }
    if (ext(f) === "docx" && to === "docx") {
      return result(await bytes(f), "docx");
    }
    const text =
      ext(f) === "docx"
        ? (
            await (
              await import("mammoth/mammoth.browser.js")
            ).default.extractRawText({ arrayBuffer: await f.arrayBuffer() })
          ).value
        : await f.text();
    return result(await textOutput(text, to));
  }
  if (id === "image") {
    const c = await picture(f, +width || 4096);
    if (to === "jpg") {
      const ctx = c.getContext("2d");
      ctx.globalCompositeOperation = "destination-over";
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, c.width, c.height);
    }
    return result(await encode(c, to, +quality / 100));
  }
  const out = await PDFDocument.create();
  if (["read", "raster", "compress"].includes(id)) {
    const pdf = await pdfReader(f),
      images = {},
      lines = [];
    try {
      if (id === "read" && to === "docx") {
        const { pdfToDocx } = await import("./pdf-to-docx");
        const blob = await pdfToDocx(pdf, {
          render,
          encode,
          bytes,
          readScan,
          onProgress,
        });
        return result(blob, "docx");
      }
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        if (id === "read") {
          let text = (await page.getTextContent()).items
            .map((x) => x.str + (x.hasEOL ? "\n" : " "))
            .join("");
          if (!text.trim() && readScan) text = await readScan(page);
          lines.push(text);
        } else {
          const c = await render(page, id === "compress" ? 1.35 : 2);
          if (id === "raster")
            images[i + "." + to] = await bytes(await encode(c, to));
          else await addCanvas(out, c, 0.65);
          c.width = 0;
        }
        page.cleanup();
      }
      if (id === "read") {
        if (!lines.join("").trim()) fail(t("No selectable text found."));
        return result(await textOutput(lines.join("\n"), to));
      }
      if (id === "raster") return result(zipSync(images, { level: 0 }), "zip");
      if (id === "compress") {
        const origBytes = await bytes(f);
        let best = await out.save({ useObjectStreams: true });
        try {
          const lossless = await (
            await PDFDocument.load(origBytes)
          ).save({ useObjectStreams: true });
          if (lossless.length < best.length) best = lossless;
        } catch {
          // Ignore lossless optimization if source PDF uses unsupported encryption/features
        }
        if (origBytes.length < best.length) best = origBytes;
        return result(best, "pdf");
      }
    } finally {
      await pdf.destroy();
    }
  } else if (id === "photos") {
    for (const file of files)
      await addCanvas(out, await picture(file, 3000), 0.91);
  } else {
    for (const file of files) {
      const source = await PDFDocument.load(await file.arrayBuffer());
      const indices = pages?.trim()
        ? parsePages(pages, source.getPageCount())
        : source.getPageIndices();
      for (const [i, p] of (await out.copyPages(source, indices)).entries()) {
        out.addPage(p);
        await annotate(
          out,
          p,
          marks?.get(indices[i] + 1),
          watermark,
          numbers ? i + 1 : null,
        );
        const turns =
          marks?.get(indices[i] + 1)?.filter((o) => o.mode === "rotate")
            .length || 0;
        if (turns)
          p.setRotation(degrees((p.getRotation().angle + 90 * turns) % 360));
        if (note) {
          const c = canvas(1200, 70),
            ctx = c.getContext("2d");
          ctx.fillStyle = "#5437cc";
          ctx.font = "bold 38px sans-serif";
          ctx.fillText(note, 8, 50, 1180);
          const angle = ((p.getRotation().angle % 360) + 360) % 360;
          const pw = p.getWidth(),
            ph = p.getHeight();
          const w = (angle === 90 || angle === 270 ? ph : pw) * 0.8;
          const h = (w * 70) / 1200;
          const pos =
            angle === 90
              ? { x: pw - 10, y: ph * 0.1 }
              : angle === 180
                ? { x: pw * 0.9, y: ph - 10 }
                : angle === 270
                  ? { x: 10, y: ph * 0.9 }
                  : { x: pw * 0.1, y: 10 };
          p.drawImage(await out.embedPng(await bytes(await encode(c, "png"))), {
            ...pos,
            width: w,
            height: h,
            rotate: degrees(angle),
          });
        }
      }
    }
  }
  return result(await out.save(), "pdf");
}

function parsePages(value, count) {
  const indices = [];
  for (const part of value.split(",")) {
    const pair = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!pair) fail(t("Check the page numbers."));
    const start = Number(pair[1]),
      end = Number(pair[2] ?? pair[1]);
    if (
      Math.min(start, end) < 1 ||
      Math.max(start, end) > count ||
      indices.length + Math.abs(start - end) >= Math.max(10000, count)
    )
      fail(t("Check the page numbers."));
    for (let i = start; ; i += Math.sign(end - start)) {
      indices.push(i - 1);
      if (i === end) break;
    }
  }
  return indices;
}
