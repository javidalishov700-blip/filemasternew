import { openWord } from "./word";
import { PDFDocument } from "pdf-lib";
let wordEditor;
import { isYoutube } from "./engine";
import { workbook } from "./workbook";
import {
  readScan,
  scanControls,
  connectCamera,
  scanPages,
  printerControls,
  bindPrinter,
  printFiles,
  printable,
  native,
} from "./paper";
import { mediaControls, bindMedia, resizeVideo, mb } from "./media";
let sheetEditor;
import { safeName, splitName, renamed } from "./filenames";
import { preview, canPreview, release } from "./preview";
import { openEditor } from "./editor";
let editor;
import { t, lang } from "./i18n";
import "@fontsource-variable/manrope";
import {
  createIcons,
  Pencil,
  Eye,
  ArrowUp,
  ArrowDown,
  Sparkles,
  ScanLine,
  Printer,
  Film,
  QrCode,
  House,
  LayoutGrid,
  Languages,
  FolderClosed,
  Settings,
  History,
  Star,
  Settings2,
  Search,
  Plus,
  ArrowUpRight,
  FileText,
  Files,
  FilePenLine,
  Image,
  Images,
  FileArchive,
  Music,
  Link,
  FileSpreadsheet,
  Minimize2,
  FolderOpen,
  X,
  Download,
  Trash2,
  ShieldCheck,
  Check,
  ChevronRight,
  FileImage,
  ArchiveRestore,
} from "lucide";
import { get, set, del, entries } from "idb-keyval";
import { AdMob } from "@capacitor-community/admob";
import { membership } from "./subscription";
import { mountAdPreview } from "./ad-preview";
import { createAds } from "./ads";
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { run, ext } from "./engine";
const icons = {
  Pencil,
  Eye,
  ArrowUp,
  ArrowDown,
  Sparkles,
  ScanLine,
  Printer,
  Film,
  QrCode,
  House,
  LayoutGrid,
  Languages,
  FolderClosed,
  Settings,
  History,
  Star,
  Settings2,
  Search,
  Plus,
  ArrowUpRight,
  FileText,
  Files,
  FilePenLine,
  Image,
  Images,
  FileArchive,
  Music,
  Link,
  FileSpreadsheet,
  Minimize2,
  FolderOpen,
  X,
  Download,
  Trash2,
  ShieldCheck,
  Check,
  ChevronRight,
  FileImage,
  ArchiveRestore,
};
const draw = () => createIcons({ icons }),
  ic = (name) => '<i data-lucide="' + name + '"></i>';
const pics = "jpg jpeg png webp bmp gif",
  pdf = "pdf";
const tools = [
  [
    "read",
    t("PDF to Word"),
    t("Save as DOCX or TXT"),
    "file-text",
    "PDF",
    pdf,
    "docx txt",
    t("Only selectable text is copied. Layout and images are omitted."),
  ],
  [
    "image",
    t("Convert image"),
    t("Resize or convert JPG, PNG and WebP"),
    "image",
    t("Images"),
    pics,
    "jpg png webp",
    t("Animated files use a single frame."),
  ],
  [
    "link",
    t("Download media"),
    t("Save MP3 and MP4 links"),
    "link",
    t("Media"),
    "",
    "",
    t(
      "Use direct HTTPS links you have permission to download. Video platform pages are unsupported.",
    ),
  ],
  [
    "merge",
    t("Merge PDFs"),
    t("Combine multiple documents"),
    "files",
    "PDF",
    pdf,
  ],
  [
    "doc",
    t("Word to PDF"),
    t("Convert DOCX and TXT files"),
    "file-text",
    t("Docs"),
    "docx txt",
    "pdf docx txt",
    t("Text only. Images and layout are omitted."),
  ],
  [
    "sound",
    t("Convert audio"),
    t("MP3, WAV or audio from video"),
    "music",
    t("Media"),
    "mp3 wav m4a aac mp4 mov ogg",
    "mp3 wav",
    t("Use short files with audio your device can decode."),
  ],
  [
    "edit",
    t("Edit PDF"),
    t("Edit text, photos and pages"),
    "file-pen-line",
    "PDF",
    pdf,
  ],
  [
    "photos",
    t("JPG to PDF"),
    t("Create a photo document"),
    "images",
    t("Images"),
    pics,
  ],
  [
    "table",
    t("Convert tables"),
    t("Excel, CSV and JSON"),
    "file-spreadsheet",
    t("Docs"),
    "xlsx csv json",
    "xlsx csv json",
    t("First worksheet only. Use an array of rows for JSON."),
  ],
  [
    "compress",
    t("Compress PDF"),
    t("Reduce page resolution"),
    "minimize-2",
    "PDF",
    pdf,
    "",
    t(
      "Pages become images. Links and text selection are lost. File size may increase.",
    ),
  ],
  [
    "zip",
    t("Create ZIP"),
    t("Bundle files in one archive"),
    "file-archive",
    t("Archives"),
    "*",
  ],
  [
    "unzip",
    t("Extract ZIP"),
    t("Unpack archived files"),
    "archive-restore",
    t("Archives"),
    "zip",
  ],
  [
    "raster",
    t("PDF to images"),
    t("Export pages in a ZIP"),
    "file-image",
    "PDF",
    pdf,
    "jpg png",
  ],
  [
    "qr",
    t("Create QR code"),
    t("Text or link to PNG"),
    "qr-code",
    t("Images"),
    "",
  ],
  [
    "new",
    t("Notes & documents"),
    t("Type a PDF, DOCX or TXT"),
    "file-pen-line",
    t("Docs"),
    "txt",
    "pdf docx txt",
  ],
];
tools.push([
  "rename",
  t("Rename file"),
  t("Save a copy with a new name"),
  "pencil",
  t("Docs"),
  "*",
]);
tools.splice(
  2,
  0,
  [
    "scan",
    t("Scan document"),
    t("Camera or photos to PDF"),
    "scan-line",
    "PDF",
    pics,
  ],
  [
    "sheet",
    t("Excel editor"),
    t("Edit XLSX and CSV cells"),
    "file-spreadsheet",
    t("Docs"),
    "xlsx csv",
    "xlsx csv",
  ],
  [
    "print",
    t("Print & setup"),
    t("Photos, documents and notes"),
    "printer",
    t("Docs"),
    printable,
    "",
    t("DOCX prints as plain text."),
  ],
  [
    "video",
    t("MP4 quality"),
    t("Resolution and estimated size"),
    "film",
    t("Media"),
    "mp4",
    "",
    t("Presets fit within the selected size. Actual MB may vary."),
  ],
);
tools.splice(3, 0, [
  "word",
  t("Edit DOCX"),
  t("Edit Word paragraphs"),
  "file-pen-line",
  t("Docs"),
  "docx",
  "",
  t(
    "Edit paragraph text, including table cells. Mixed styles and layout can change. Check the exported copy.",
  ),
]);
tools.unshift(
  ...tools.splice(
    tools.findIndex((row) => row[0] === "edit"),
    1,
  ),
);
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog"),
  nav = $("nav");
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const size = (n) =>
  n < 1e6 ? Math.ceil(n / 1024) + " KB" : (n / 1e6).toFixed(1) + " MB";
let privacyRequired = false;
const ads =
  Capacitor.getPlatform() === "ios"
    ? createAds(
        AdMob,
        () => !busy && !document.hidden && !$("dialog[open]"),
        (required) => {
          privacyRequired = required;
          if ($("#adPrivacy")) $("#adPrivacy").hidden = !required;
        },
      )
    : null;
let tab = 0,
  cat = t("All"),
  stars = JSON.parse(localStorage.stars || "[]"),
  files = [],
  active,
  busy = false,
  outputs = [];
const tabs = [
  t("Home"),
  t("Favorites"),
  t("My files"),
  t("Settings"),
  t("Print"),
];
const star = (id) =>
  `<button aria-label="${t("Favorite")}" class="star ` +
  (stars.includes(id) ? "on" : "") +
  '" data-star="' +
  id +
  '">' +
  ic("star") +
  "</button>";
const shortNames = {
  word: "DOCX",
  scan: "Scan",
  sheet: "Excel",
  print: "Print",
  video: "MP4",
  edit: "Edit PDF",
  read: "PDF → Word",
  image: "Image",
  link: "Download",
  merge: "Merge",
  doc: "Word → PDF",
  sound: "Audio",
  photos: "JPG → PDF",
  table: "Tables",
  compress: "Compress",
  zip: "ZIP",
  unzip: "Unzip",
  raster: "PDF → JPG",
  new: "New",
  qr: "QR",
  rename: "Rename",
};
function toolIcon(id, fallback) {
  const paths = {
    edit: "M17 35l2-7 13-13 5 5-13 13z M29 18l5 5",
    scan: "M7 15V8h8 M27 8h8v7 M7 27v7h8 M35 27v7h-8 M4 21h34",
    photos: "M5 32l10-11 6 6 6-7 10 12 M25 13a3 3 0 1 0 .01 0",
    image: "M5 32l10-11 6 6 6-7 10 12 M25 13a3 3 0 1 0 .01 0",
    print: "M13 16V6h16v10 M12 29H5V16h32v13h-7 M12 24h18v12H12z M31 20h1",
    sheet: "M11 17h20v15H11z M11 22h20 M11 27h20 M18 17v15",
    word: "M11 17h19 M11 23h19 M11 29h12",
    read: "M11 17h13 M11 23h9 M19 30h18 M31 24l6 6-6 6",
  };
  if (!paths[id]) return ic(fallback);
  const paper = !["scan","photos","image","print"].includes(id);
  return `<svg class="glyph" aria-hidden="true" viewBox="0 0 42 42" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linejoin="round" stroke-linecap="round">
    ${paper ? '<path fill="currentColor" fill-opacity=".12" d="M6 7q0-4 4-4h14l10 10v22q0 4-4 4H10q-4 0-4-4z"/><path d="M24 3v10h10"/>' :
      id==="print" ? '<rect x="5" y="16" width="32" height="13" fill="currentColor" opacity=".15"/>' :
      '<rect x="5" y="7" width="32" height="28" rx="5" fill="currentColor" fill-opacity=".14" stroke-opacity="'+(id==="scan"?0:1)+'"/>'}
    <path d="${paths[id]}" fill="${id==="edit"?"white":"none"}"/></svg>`;
}
function shortcuts() {
  const ids = [...new Set([...stars, "edit", "scan", "photos", "print"])]
    .filter((id) => tools.some((tool) => tool[0] === id))
    .slice(0, 4);
  return ids
    .map((id, i) => {
      const tool = tools.find((tool) => tool[0] === id);
      return `<button data-shortcut="${id}" title="${tool[1]}"><b class="quick q${i}">${toolIcon(id,tool[3])}</b>${t(shortNames[id])}</button>`;
    })
    .join("");
}
const aliases = {
  scan: "scanner scan belge tara kamera ocr сканер",
  sheet: "excel tablo düzenle hesap xlsx spreadsheet",
  print:
    "airprint setup printer yazıcı print photo print text belge yazdır печать",
  video: "mp4 video çözünürlük compress resize",
  edit: "signature sign split rotate stamp watermark highlight draw annotate reorder imza ayır sayfa döndür filigran not подпись разделить повернуть текст",
  merge: "combine join birleştirme объединить",
  image: "photo resize compress küçült fotoğraf boyut сжать фото",
  link: "url indir video скачать",
  sound: "extract audio video to mp3 mp4 to mp3 ses çıkar звук видео в mp3",
  photos: "pictures foto pdf jpg to pdf png to pdf фото в пдф resim pdf",
  raster: "pdf to jpg pdf to png пдф в фото görsel resim",
  word: "docx edit word editor düzenle metin редактировать ворд",
  compress: "pdf küçült boyut azalt reduce file size сжать пдф",
  rename: "name isim değiştir название",
  doc: "word to pdf docx to pdf ворд в пдф",
  read: "pdf to word pdf to docx пдф в ворд",
  new: "write notes yaz not заметки",
};
const normalize = (value) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("ı", "i");
function matches(tool, query) {
  const [id, title, description, , group, inputs, formats] = tool;
  const index = normalize(
    [title, description, group, inputs, formats, aliases[id]].join(" "),
  );
  return query.split(/\s+/).every((word) => index.includes(word));
}
function cards() {
  const q = normalize($("#search").value.trim().replace(/^\./, ""));
  const directed = q
    .replace(/\s*(?:→|->| to | в )\s*/g, " ")
    .replace(/\s+/g, " ");
  const preferred = {
    "word pdf": "doc",
    "docx pdf": "doc",
    "pdf word": "read",
    "pdf docx": "read",
    "pdf jpg": "raster",
    "pdf png": "raster",
    "jpg pdf": "photos",
    "jpeg pdf": "photos",
    "png pdf": "photos",
    "mp4 mp3": "sound",
    "video mp3": "sound",
  }[directed];
  if ($("#welcome")) {
    $("#welcome").hidden = !!q || cat !== t("All");
    $("#quick").innerHTML = shortcuts();
  }
  $(".chips").hidden = !!q;
  $("#listTitle").textContent = q
    ? t("Search results")
    : tab
      ? t("Favorites")
      : t("All tools");
  $("#grid").innerHTML =
    [...tools]
      .sort((a, b) => Number(b[0] === preferred) - Number(a[0] === preferred))
      .map((tool) => {
        const [id, title, desc, icon, group] = tool;
        const i = tools.indexOf(tool);
        return (tab === 1 && !stars.includes(id)) ||
          (!q && cat !== t("All") && group !== cat) ||
          !matches(tool, directed)
          ? ""
          : `<article><button class="card" data-id="${id}"><b class="badge c${i % 6}">${toolIcon(id,icon)}</b><strong>${title}</strong><small>${desc}</small></button>${star(id)}</article>`;
      })
      .join("") ||
    '<p class="empty">' +
      (tab === 1 && !stars.length
        ? t("Star a tool to add it here.")
        : t("No matching tools.")) +
      "</p>";
  draw();
  syncBanner();
}
const mountPlan = ads && membership(ads);
function syncBanner() {
  ads?.banner(
    (tab === 0 || (tab === 1 && stars.length > 0)) &&
      innerHeight >= 560 &&
      innerWidth >= 320 &&
      !$("#search")?.value.trim() &&
      !document.hidden &&
      !$("dialog[open]") &&
      !document.activeElement?.matches("input, textarea"),
  );
}
if (ads) {
  new MutationObserver(syncBanner).observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["open"],
  });
  for (const event of ["focusin", "focusout", "resize", "visibilitychange"]) {
    window.addEventListener(event, () => requestAnimationFrame(syncBanner));
  }
}
document.addEventListener("filewing-testflight", () => {
  if (tab === 3) mountAdPreview(main, ads);
});
function home() {
  if (ads?.testFlight) ads.testMode(false);
  main.classList.toggle("listView", localStorage.layout !== "grid");
  release(main);
  nav.innerHTML =
    '<div class="brand"><img src="/logo.svg">FileWing</div>' +
    [0, 1, 4, 2, 3]
      .map(
        (i) =>
          `<button data-tab="${i}" ${tab === i ? 'class="active" aria-current="page"' : ""}>${ic(["layout-grid", "star", "folder-closed", "settings", "printer"][i])}${tabs[i]}</button>`,
      )
      .join("") +
    "<small>" +
    ic("shield-check") +
    ` ${t("Processed on device")}</small>`;
  main.innerHTML =
    '<header><div class="brand"><img src="/logo.svg">FileWing</div><h1>' +
    (tab ? tabs[tab] : t("File tools")) +
    "</h1>" +
    (tab < 2
      ? '<label class="search">' +
        ic("search") +
        `<input type="search" id="search" placeholder="${t("Search tools…")}" aria-label="${t("Search tools")}"></label>`
      : "") +
    "</header>";
  if (tab < 2) {
    main.innerHTML +=
      (tab
        ? ""
        : `<div id="welcome"><div class="desk"><button data-id="new">${ic("pencil")} ${t("Write a note")}</button><button data-id="auto">${ic("folder-open")} ${t("Choose file")}</button></div>
 <div id="quick" aria-label="${t("Quick access")}"></div><div id="last"></div>${localStorage.welcomeSeen ? "" : `<aside class="intro"><button id="gotIt" aria-label="${t("Close")}">${ic("x")}</button><strong>${t("Your files stay on this device")}</strong><p>${t("Choose a file to see matching tools. Export a copy to keep it. All tools are free with ads. Tap the crown for No Ads.")}</p></aside>`}</div>`) +
      '<h3 id="listTitle">' +
      (tab ? t("Favorites") : t("All tools")) +
      '</h3><div class="chips">' +
      [t("All"), "PDF", t("Images"), t("Docs"), t("Media"), t("Archives")]
        .map(
          (c) =>
            '<button data-cat="' +
            c +
            '" class="' +
            (c === cat ? "chosen" : "") +
            '">' +
            c +
            "</button>",
        )
        .join("") +
      '</div><div id="grid"></div>';
    $("#search").oninput = cards;
    if (!tab && localStorage.keep !== "no") recent();
    cards();
  } else if (tab === 4) {
    const options = [
      ["photo", "images", "Print photos", "JPG, PNG, WebP"],
      ["document", "file-text", "Print documents", "PDF, DOCX, TXT"],
      ["note", "file-pen-line", "Print note", t("Write a note")],
      ["scan", "scan-line", "Scan document", t("Camera or photos to PDF")],
    ];
    main.innerHTML += `<div class="print-center"><h2>${t("Print & setup")}</h2>
 ${options.map(([kind, icon, label, info], i) => `<button data-job="${kind}"><b class="quick q${i}">${ic(icon)}</b><span>${t(label)}<small>${info}</small></span>${ic("chevron-right")}</button>`).join("")}
 ${printerControls()}</div>`;
    bindPrinter(main);
  } else if (tab === 2) {
    main.innerHTML += `<h3>${t("My files")}</h3><p>${localStorage.keep === "no" ? t("History is off. Existing files remain until deleted.") : t("Up to 10 recent files are kept here. Export a copy to keep it permanently.")}</p><div id="recent"></div>`;
    recent();
  } else
    main.innerHTML +=
      `<h3>${t("Settings")}</h3><article class="settings"><label>${ic("house")} ${t("Home layout")}<select id="layout"><option value="list">${t("List")}</option><option value="grid">${t("Grid")}</option></select></label><label>${ic("file-text")} ${t("New documents")}<select id="defaultDoc"><option>PDF</option><option>DOCX</option><option>TXT</option></select></label><label>${t("Language")}<select id="language"><option value="">${t("Device language")}</option><option value="en">English</option><option value="tr">Türkçe</option><option value="ru">Русский</option></select></label></article><h3>${t("My files")}</h3><article class="settings"><button data-tab="2">${ic("folder-open")} ${t("Recent")} <span id="usage">…</span>${ic("chevron-right")}</button><label><input type="checkbox" id="keep" ` +
      (localStorage.keep === "no" ? "" : "checked") +
      `> ${t("Keep recent files on device")}</label><button id="clear">${t("Clear saved files")}</button><h3>${t("Privacy")}</h3><p>${t("Files are processed on your device. Download hosts see your IP and the requested URL. On iOS, Google AdMob may process your IP, device information, diagnostics and ad interactions to deliver non-personalized ads.")}</p>${ads ? `<button id="adPrivacy" ${privacyRequired ? "" : "hidden"}>${t("Ad privacy options")}</button><p role="status" id="adStatus"></p>` : ""}<a href="https://javidalishov700-blip.github.io/filemasternew/" target="_blank" rel="noopener">${t("Support")}</a><a href="https://javidalishov700-blip.github.io/filemasternew/privacy.html" target="_blank" rel="noopener">${t("Privacy policy")}</a><small>FileWing · 1.0</small></article>`;
  if (tab === 3) {
    mountAdPreview(main, ads);
    $("#language").parentElement.insertAdjacentHTML("afterbegin",ic("languages"));
    main.querySelectorAll(".settings a").forEach(link =>
      link.insertAdjacentHTML("beforeend",ic("arrow-up-right")));
    const usage = $("#usage");
    entries().then(items => {
      usage.textContent = items.length + " · " + size(items.reduce((n,[,o]) => n + o.blob.size,0));
    }).catch(() => usage.textContent = "—");
    $("#layout").value = localStorage.layout || "list";
    $("#layout").onchange = e => localStorage.layout = e.target.value;
    $("#defaultDoc").value = localStorage.defaultDoc || "PDF";
    $("#defaultDoc").onchange = e => localStorage.defaultDoc = e.target.value;
    $("#language").value = localStorage.language || "";
    $("#language").onchange = (e) => {
      localStorage.language = e.target.value;
      location.reload();
    };
    $("#keep").onchange = (e) =>
      (localStorage.keep = e.target.checked ? "yes" : "no");
    $("#clear").onclick = async (e) => {
      if (confirm(t("Delete all saved files?"))) {
        for (const [k] of await entries()) await del(k);
        e.target.textContent = t("Deleted");
        usage.textContent = "0 · 0 B";
      }
    };
  }
  mountPlan?.();
  syncBanner();
  draw();
}
function action(key, k, icon, label) {
  return `<button title="${t(label)}" aria-label="${t(label)}" data-${key}="${k}">${ic(icon)}</button>`;
}
function row(o, k, history = false) {
  return `<article class="row">
 <div class="filename">${ic("file-text")}<span>${escape(o.name)}<small>${["mp3", "mp4"].includes(ext(o)) ? mb(o.blob.size) : size(o.blob.size)}</small></span>${action("rename", k, "pencil", "Rename")}</div>
 <div class="actions">
 ${canPreview(o) ? action("preview", k, "eye", "Preview") : ""}
 ${printable.split(" ").includes(ext(o)) ? action("print", k, "printer", "Print") : ""}
 ${["mp3", "mp4"].includes(ext(o)) ? action("quality", k, "settings-2", "Quality") : ""}
 ${history ? action("del", k, "trash-2", "Delete") : ""}
 ${history || outputs.length > 1 ? action("reuse", k, "arrow-up-right", "Use again") : ""}
 <button class="export" aria-label="${t("Export")}" data-save="${k}">${ic("download")}${t("Export")}</button></div>
 <div class="preview" hidden></div></article>`;
}
async function recent() {
  const list = $("#recent"),
    last = $("#last");
  if (!list && (!last || localStorage.keep === "no")) return;
  if (list) release(list);
  try {
    const items = (await entries()).reverse();
    if (list)
      list.innerHTML =
        items.map(([k, o]) => row(o, k, true)).join("") ||
        `<p>${t("No files yet.")}</p>`;
    if (last) {
      const [k, o] = items[0] || [];
      last.innerHTML = o
        ? `<button data-reuse="${k}">${ic("history")}<span>${t("Recent")}</span><b>${escape(o.name)}</b>${ic("chevron-right")}</button>`
        : "";
    }
    draw();
  } catch {
    if (list) list.textContent = t("History unavailable");
  }
}
function nameField(name) {
  const [base, suffix] = splitName(name);
  return `<label>${t("File name")}<span class="name-field"><input required autocomplete="off" name="filename" value="${escape(base)}"><b>${escape(suffix)}</b></span></label>`;
}
function results() {
  const warning =
    localStorage.keep === "no"
      ? t("History is off. Export a copy before closing.")
      : outputs.some((o) => !o.key)
        ? t("Not saved to history")
        : "";
  const bigger = active === "compress" && outputs[0].blob.size > files[0].size;
  show(`<div class="success">${ic("check")}</div><h2>${t("Your file is ready")}</h2>
 ${warning ? `<p>${warning}</p>` : ""}
 ${bigger ? `<p>${t("The result is larger than the original.")}</p>` : ""}
 ${outputs.map((o, i) => row(o, i)).join("")}
 ${outputs.length === 1 ? `<button class="continue" data-reuse="0">${t("Use another tool")}${ic("arrow-up-right")}</button>` : ""}`);
}
function renameItem(item, key, source) {
  const box = document.createElement("dialog");
  box.innerHTML = `<h2>${t("Rename")}</h2><form>${nameField(item.name)}<p role="alert"></p><button class="primary">${t("Save name")}</button><button type="button">${t("Cancel")}</button></form>`;
  document.body.append(box);
  box.onclose = () => box.remove();
  box.querySelector("[type=button]").onclick = () => box.close();
  box.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    const button = box.querySelector(".primary");
    button.disabled = true;
    try {
      const name = renamed(item.name, e.target.elements.filename.value);
      if (key != null) await set(key, { name, blob: item.blob });
      item.name = name;
      source.querySelector(".filename span").firstChild.textContent = name;
      box.close();
    } catch (err) {
      box.querySelector("p").textContent = err.message;
      button.disabled = false;
    }
  };
  box.showModal();
  box.querySelector("input").select();
}
async function save({ name, blob }) {
  name = safeName(name);
  if (Capacitor.isNativePlatform()) {
    const data = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result.split(",")[1]);
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
    const { uri } = await Filesystem.writeFile({
      path: Date.now() + "/" + name,
      directory: Directory.Cache,
      recursive: true,
      data,
    });
    try {
      await Share.share({ files: [uri] });
    } finally {
      await Filesystem.deleteFile({ path: uri }).catch(() => {});
    }
  } else {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
}
function show(html) {
  release(modal);
  modal.scrollTop = 0;
  modal.innerHTML =
    `<button aria-label="${t("Close")}" id="close">` +
    ic("x") +
    "</button>" +
    html;
  if (!modal.open) modal.showModal();
  draw();
}
function hasEdits() {
  return wordEditor?.dirty || sheetEditor?.dirty ||
    (editor && ([...editor.marks.values()].some(a => a.length) ||
      modal.querySelector(".advanced input:checked") ||
      [...modal.querySelectorAll(".advanced input:not([type=checkbox])")].some(input => input.value)));
}
// Keep output options when the file list changes, but never copy document content.
function refreshFiles() {
  const options = [...modal.querySelectorAll("form select[name],form input.ocr")];
  form(active, printKind);
  for (const old of options) {
    const field = modal.querySelector("form").elements.namedItem(old.name);
    if (!field) continue;
    if (old.type === "checkbox") field.checked = old.checked;
    else if ([...field.options].some(o => o.value === old.value && !o.disabled))
      field.value = old.value;
    field.dispatchEvent(new Event("change"));
  }
}
function bindLinks(root) {
  const url = root.elements.url;
  function update() {
    let host = "";
    try {
      host = new URL(url.value).hostname;
    } catch {}
    const youtube = isYoutube(host);
    root.querySelector("#studio").hidden = !youtube;
    for (const field of root.querySelectorAll("#inspect,.primary")) {
      field.hidden = youtube;
      field.disabled = youtube;
    }
    root.querySelector("#error").textContent = "";
  }
  url.oninput = update;
  root.querySelector("#importClip").onclick = () => {
    const picker = document.createElement("input");
    picker.type = "file";
    picker.accept = ".mp4,.mov";
    picker.onchange = () => {
      const file = picker.files[0];
      if (file) {
        files = [file];
        form(ext(file) === "mp4" ? "video" : "sound");
      }
    };
    picker.click();
  };
}
function openQuality(o) {
  files = [
    new File([o.blob], o.name, {
      type: ext(o) === "mp4" ? "video/mp4" : "audio/mpeg",
    }),
  ];
  outputs = [];
  form(ext(o) === "mp4" ? "video" : "sound");
}
let printKind;
function form(id, kind) {
  printKind = kind;
  wordEditor = null;
  editor?.destroy();
  editor = null;
  sheetEditor = null;
  modal.classList.toggle(
    "editing",
    id === "word" || id === "sheet" || (id === "edit" && !!files.length),
  );
  active = id;
  let [, title, , , group, types, formats, hint] = tools.find(
    (t) => t[0] === id,
  ) || ["", t("Choose file"), "", "", "", "*"];
  if (id === "edit" && !files.length)
    hint = t(
      "Edit selectable text and images. Fonts and spacing may change. Scans may be a single image. Use an unlocked PDF.",
    );
  if (kind === "photo") {
    title = t("Print photos");
    types = pics;
    hint = "";
  }
  if (kind === "document") {
    title = t("Print documents");
    types = "pdf docx txt";
  }
  const multi = ["zip", "merge", "photos", "scan", "print"].includes(id);
  const select = (label, name, opts) =>
    "<label>" +
    label +
    '<select name="' +
    name +
    '">' +
    opts
      .map((o) => '<option value="' + o + '">' + o.toUpperCase() + "</option>")
      .join("") +
    "</select></label>";
  let opts = formats?.split(" ");
  if (id === "table" && files.length)
    opts = opts.filter((x) => x !== ext(files[0]));
  if (id === "doc" && files.length)
    opts = opts.filter((x) => x !== ext(files[0]));
  if (
    id === "image" &&
    !document
      .createElement("canvas")
      .toDataURL("image/webp")
      .startsWith("data:image/webp")
  )
    opts.pop();
  show(
    "<h2>" +
      title +
      "</h2><form>" +
      (id === "scan"
        ? scanControls()
        : id === "print"
          ? printerControls()
          : "") +
      (["new", "qr"].includes(id)
        ? `<label>${t(id === "qr" ? "Text or link" : "Text")}<textarea name="content" required maxlength="${id === "qr" ? 500 : 50000}" rows="6"></textarea></label>`
        : id === "link"
          ? `<label>${t("Media link")}<input required name="url" type="url" placeholder="https://…"></label>`
          : (!files.length && ["edit","word"].includes(id)
              ? `<button type="button" id="blankDoc">${ic("plus")} ${t(id==="edit"?"Blank PDF":"New Word document")}</button>` : "") +
            '<label class="upload">' +
            ic("folder-open") +
            (files.length
              ? multi
                ? t("Add files")
                : t("Change selection")
              : types === pics ? t("Choose photos") :
                t("Choose file") + (types === "*" ? "" : " · " + types.toUpperCase().replaceAll(" ", " / "))) +
            '<input hidden type="file" ' +
            (multi ? "multiple" : "") +
            (types === "*"
              ? ""
              : ' accept=".' + types.split(" ").join(",.") + '"') +
            "></label>") +
      files
        .map(
          (f, i) =>
            `<div class="selected"><span>${escape(f.name)}<small>${size(f.size)}</small></span>${
              multi
                ? [
                    i ? action("up", i, "arrow-up", "Move up") : "",
                    i < files.length - 1
                      ? action("down", i, "arrow-down", "Move down")
                      : "",
                    action("remove", i, "x", "Remove"),
                  ]
                    .join("")
                    .replaceAll("<button ", "<button type='button' ")
                : ""
            }</div>`,
        )
        .join("") +
      (id === "auto" && files.length
        ? tools
            .filter(
              (t) => t[5].split(" ").includes(ext(files[0])) || t[5] === "*",
            )
            .map(
              (t) =>
                '<button type="button" data-use="' +
                t[0] +
                '">' +
                t[1] +
                ic("chevron-right") +
                "</button>",
            )
            .join("")
        : "") +
      (id === "word" && files.length ? '<div id="word"></div>' : "") +
      (id === "sheet" ? '<div id="sheet"></div>' : "") +
      (id === "print" && !kind
        ? `<button type="button" data-note="1">${t("Write a note")}</button>`
        : "") +
      (id === "new"
        ? `<button type="button" id="printText">${ic("printer")}${t("Print note")}</button>`
        : "") +
      (id === "rename" && files.length ? nameField(files[0].name) : "") +
      (native && id === "read"
        ? `<label><input type="checkbox" class="ocr" name="ocr" checked> ${t("OCR for scanned pages")}</label>`
        : "") +
      (formats ? select(t("Output"), "to", opts) : "") +
      (["sound", "video"].includes(id) ? mediaControls(id) : "") +
      (id === "edit" && files.length
        ? `<div id="editor"></div><details class="advanced"><summary>${t("Page settings")}</summary><label>${t("Pages in order · blank for all")}<input name="pages" placeholder="1-3, 6, 5"></label>` +
          `<label>${t("Footer note")}<input name="note" maxlength="90"></label><label>${t("Watermark")}<input name="watermark" maxlength="45"></label><label><input style="width:auto;display:inline" type="checkbox" name="numbers"> ${t("Page numbers")}</label></details>`
        : "") +
      (id === "image"
        ? select(t("Longest side (px)"), "width", [
            "4096",
            "1920",
            "1280",
            "800",
          ]) + select(t("Lossy quality (%)"), "quality", ["90", "75", "50"])
        : "") +
      (id === "video" && files.length
        ? `<button type="button" data-use="sound">${t("Extract MP3")}</button>`
        : "") +
      (id === "link"
        ? `<div id="studio" hidden><p>${t("For your uploads, open YouTube Studio, select Content, then ⋮ and Download. Import the saved MP4 below.")}</p><a href="https://studio.youtube.com/" target="_blank" rel="noopener noreferrer">YouTube Studio ↗</a><button type="button" id="importClip">${t("Import video")}</button></div><button type="button" id="inspect">${t("Load quality options")}</button>`
        : "") +
      (hint ? "<p>" + hint + "</p>" : "") +
      (ads?.mayShow(id)
        ? `<small class="adNotice">${t("A short ad may appear before this conversion.")}</small>`
        : "") +
      '<p role="alert" id="error"></p>' +
      (id === "auto" || (["word", "edit"].includes(id) && !files.length)
        ? ""
        : '<button class="primary">' +
          (id === "edit"
            ? t("Save PDF")
            : id === "print"
              ? t("Print options")
              : id === "link"
                ? t("Download")
                : id === "merge" ? t("Merge PDFs")
                : id === "qr" ? t("Create QR code")
                : id === "rename" ? t("Save name")
                : id === "zip" ? t("Create ZIP")
                : id === "unzip" ? t("Extract ZIP")
                : ["photos","scan"].includes(id) ? t("Create PDF")
                : id === "word" ? t("Save DOCX")
                : id === "compress" ? t("Compress PDF")
                : id === "raster" ? t("Export pages in a ZIP")
                : t("Start")) +
          ic("arrow-up-right") +
          "</button>") +
      "</form>",
  );
  if (id === "edit" && files.length && files[0].size <= 100e6) {
    editor = openEditor($("#editor"), files[0]);
  }
  const root = modal.querySelector("form");
  const picker = root.querySelector("[type=file]");
  const submitButton = root.querySelector(".primary");
  const goal = root.elements.to || root.elements.scanType;
  if (goal && submitButton) {
    const updateLabel = () => {
      const format = goal.value === "ocr" ? "TXT" : goal.value.toUpperCase();
      submitButton.firstChild.textContent = t("Save as {format}").replace("{format}",format);
    };
    goal.addEventListener("change", updateLabel);
    updateLabel();
  }
  if (picker && submitButton && id !== "sheet") {
    submitButton.disabled = files.length < (id === "merge" ? 2 : 1);
    if (id === "merge" && files.length === 1)
      submitButton.firstChild.textContent = t("Choose at least two PDFs.");
  }
  if (["scan","photos","print","image"].includes(id)) {
    root.querySelectorAll(".selected").forEach((row,i) => {
      if (!pics.split(" ").includes(ext(files[i]))) return;
      const thumb = document.createElement("img");
      thumb.className = "thumbnail";
      thumb.alt = "";
      thumb.loading = "lazy";
      thumb.onload = thumb.onerror = event => {
        URL.revokeObjectURL(thumb.src);
        if (event.type === "error") thumb.remove();
      };
      thumb.src = URL.createObjectURL(files[i]);
      row.prepend(thumb);
    });
  }
  if (id === "new" && localStorage.defaultDoc)
    {
      root.elements.to.value = localStorage.defaultDoc.toLowerCase();
      root.elements.to.dispatchEvent(new Event("change"));
    }
  if (id === "new" && files.length) {
    const text = root.elements.content;
    text.disabled = true;
    files[0]
      .text()
      .then((value) => {
        text.value = value;
        text.disabled = false;
      })
      .catch((err) => (root.querySelector("#error").textContent = err.message));
  }
  if (id === "scan")
    connectCamera(root, selectFiles);
  if (id === "word" && files.length)
    wordEditor = openWord($("#word"), files[0]);
  if (id === "sheet") sheetEditor = workbook($("#sheet"), files[0]);
  if (id === "print") {
    bindPrinter(root);
    if (root.querySelector("[data-direct]"))
      root.querySelector("[data-direct]").disabled = !files.length;
  }
  if (id === "video" || id === "sound") bindMedia(root, files[0]);
  if (id === "new")
    $("#printText").onclick = async () => {
      if (!root.reportValidity()) return;
      try {
        await printFiles([new File([root.elements.content.value], "Note.txt")]);
      } catch (e) {
        $("#error").textContent = t(e.message);
      }
    };
  if (id === "link") bindLinks(root);
  if (id === "link")
    $("#inspect").onclick = async (e) => {
      if (!root.reportValidity()) return;
      const btn = e.currentTarget;
      root.querySelector(".primary").disabled = true;
      btn.disabled = true;
      btn.textContent = t("Processing…");
      try {
        const o = await run("link", [], { url: root.elements.url.value });
        if (btn.isConnected) openQuality(o);
      } catch (err) {
        root.querySelector("#error").textContent = t(err.message);
      } finally {
        btn.disabled = false;
        root.querySelector(".primary").disabled = false;
        btn.textContent = t("Load quality options");
      }
    };

  function selectFiles(incoming) {
    if (!incoming.length || busy || !root.isConnected) return;
    const next = multi ? [...files,...incoming] : incoming;
    const error = root.querySelector("#error");
    if (types !== "*" && incoming.some(f => !types.split(" ").includes(ext(f))))
      error.textContent = t("Supported formats • ") + types.toUpperCase();
    else if (id === "scan" && next.length > 20)
      error.textContent = t("Add up to 20 pages, then arrange them below.");
    else if (next.reduce((sum,f) => sum + f.size,0) > 100e6)
      error.textContent = t("Select up to 100 MB in total.");
    else if (id === "sheet" && next[0].size > 10e6)
      error.textContent = t("Choose a workbook under 10 MB.");
    else {
      if (hasEdits() && !confirm(t("Changes will be lost. Continue?"))) return;
      files = next;
      refreshFiles();
      return;
    }
    error.scrollIntoView({block:"nearest"});
  }
  if (picker) picker.onchange = () => {
    const incoming = [...picker.files];
    picker.value = "";
    selectFiles(incoming);
  };
  const blank = root.querySelector("#blankDoc");
  if (blank) blank.onclick = async () => {
    if (id === "word") {
      form("new");
      modal.querySelector("[name=to]").value = "docx";
      modal.querySelector("[name=to]").dispatchEvent(new Event("change"));
      modal.querySelector("textarea").focus();
      return;
    }
    blank.disabled = true;
    try {
      const pdf = await PDFDocument.create();
      pdf.addPage();
      const bytes = await pdf.save();
      if (!root.isConnected) return;
      files = [new File([bytes], "Document.pdf", {type:"application/pdf"})];
      form("edit");
    } catch (error) {
      root.querySelector("#error").textContent = error.message;
      blank.disabled = false;
    }
  };
  if (picker && !files.length && localStorage.keep !== "no") {
    const recentFiles = document.createElement("div");
    recentFiles.className = "sources";
    picker.parentElement.after(recentFiles);
    entries().then(items => {
      if (!root.isConnected) return;
      for (const [,item] of items.reverse().filter(([,o]) =>
        types === "*" || types.split(" ").includes(ext(o))).slice(0,3)) {
        if (!recentFiles.childElementCount) recentFiles.textContent = t("Recent");
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = item.name;
        button.onclick = () => {
          selectFiles([new File([item.blob],item.name,{type:item.blob.type})]);
        };
        recentFiles.append(button);
      }
    }).catch(() => recentFiles.remove());
  }
  $("form").onsubmit = submit;
}
async function submit(e) {
  e.preventDefault();
  if (busy || active === "auto" || e.target.elements.content?.disabled) return;
  if (e.target.elements.content && !e.target.elements.content.value.trim()) {
    e.target.elements.content.value = "";
    e.target.reportValidity();
    return;
  }
  const btn = $("dialog .primary");
  if (!btn) return;
  busy = true;
  btn.disabled = true;
  btn.textContent = t("Processing…");
  $("#close").disabled = true;
  try {
    if (!files.length && !["new", "qr", "link", "sheet"].includes(active))
      throw Error(t("Choose a file."));
    if (active === "merge" && files.length < 2)
      throw Error(t("Choose at least two PDFs."));
    const allowed = tools.find((t) => t[0] === active)[5];
    if (
      allowed !== "*" &&
      files.some((f) => !allowed.split(" ").includes(ext(f)))
    )
      throw Error(t("Supported formats • ") + allowed);
    if (files.reduce((n, f) => n + f.size, 0) > 100e6)
      throw Error(t("Select up to 100 MB in total."));
    const params = Object.fromEntries(new FormData(e.target));
    e.target.inert = true;
    if (active === "print") {
      try {
        await printFiles(files, e.submitter?.hasAttribute("data-direct"));
      } finally {
        btn.disabled = false;
        btn.textContent = t("Print options");
        $("#close").disabled = false;
      }
      return;
    }
    await ads?.before(active);
    const r =
      active === "word"
        ? await wordEditor.save()
        : active === "sheet"
          ? await sheetEditor.save(params.to)
          : active === "scan"
            ? await scanPages(files, params)
            : active === "video"
              ? await resizeVideo(
                  files[0],
                  Number(params.height),
                  (n) => (btn.textContent = n + "%"),
                )
              : active === "rename"
                ? {
                    name: renamed(
                      files[0].name,
                      e.target.elements.filename.value,
                    ),
                    blob: files[0],
                  }
                : await run(active, editor ? [editor.source()] : files, {
                    ...params,
                    readScan: params.ocr && native ? readScan : null,
                    marks: editor?.marks,
                    onProgress: (n) => (btn.textContent = n + "%"),
                  });
    outputs = [r].flat();
    if (!outputs.length) throw Error(t("Empty archive."));
    for (const o of outputs) o.name = safeName(o.name);
    if (localStorage.keep !== "no")
      try {
        const now = Date.now() * 1000;
        for (const [i, o] of outputs.slice(-10).entries()) {
          await set(now + i, o);
          o.key = now + i;
        }
        for (const [k] of (await entries()).slice(0, -10)) await del(k);
      } catch {
        for (const o of outputs) delete o.key;
      }
    editor?.destroy();
    editor = null;
    modal.classList.remove("editing");
    sheetEditor = null;
    wordEditor = null;
    results();
    ads?.completed(active);
  } catch (err) {
    $("#error").textContent = t(err.message) + t(" • Check your file or link.");
    btn.disabled = false;
    btn.textContent = t("Try again");
    $("#close").disabled = false;
  } finally {
    e.target.inert = false;
    busy = false;
  }
}
function discard() {
  const changed = hasEdits();
  return (
    !(
      changed ||
      $("dialog textarea[name=content]")?.value ||
      outputs.some((o) => !o.key && !o.exported)
    ) || confirm(t("Changes will be lost. Continue?"))
  );
}
modal.oncancel = (e) => {
  if (busy || !discard()) e.preventDefault();
};
modal.onclose = () => {
  release(modal);
  if (tab === 4) bindPrinter(main);
  recent();
  editor?.destroy();
  editor = null;
  wordEditor = null;
  files = [];
  sheetEditor = null;
  outputs = [];
  modal.innerHTML = "";
};
document.onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b || busy) return;
  if (ads && b.id === "adPrivacy") {
    const status = $("#adStatus");
    status.textContent = "…";
    b.disabled = true;
    const success = await ads.privacy();
    status.textContent = success
      ? ""
      : t("Unavailable right now. Try again later.");
    b.disabled = false;
    return;
  }
  const d = b.dataset;
  if (b.id === "gotIt") {
    localStorage.welcomeSeen = "1";
    b.closest("aside").remove();
    return;
  }
  if (b.id === "close" && discard()) modal.close();
  if (d.tab) {
    tab = +d.tab;
    cat = t("All");
    home();
    scrollTo(0, 0);
  }
  if (d.cat) {
    cat = d.cat;
    document
      .querySelectorAll("[data-cat]")
      .forEach((x) => x.classList.toggle("chosen", x === b));
    cards();
  }
  if (d.star) {
    stars = stars.includes(d.star)
      ? stars.filter((x) => x !== d.star)
      : [...stars, d.star];
    localStorage.stars = JSON.stringify(stars);
    cards();
  }
  if (d.job) {
    files = [];
    if (d.job === "note") form("new");
    else if (d.job === "scan") form("scan");
    else form("print", d.job);
  }
  if (d.id) {
    files = [];
    form(d.id);
    if (d.id === "auto") $("[type=file]").click();
  }
  if (d.shortcut) {
    files = [];
    form(d.shortcut);
  }
  if (d.use) {
    if (d.use === "sheet" && files[0]?.size > 10e6) {
      $("#error").textContent = t("Choose a workbook under 10 MB.");
      return;
    }
    form(d.use);
  }
  if (d.up || d.down || d.remove) {
    const i = Number(d.up ?? d.down ?? d.remove);
    const [file] = files.splice(i, 1);
    if (!d.remove) files.splice(i + (d.up ? -1 : 1), 0, file);
    refreshFiles();
  }
  if (d.del && confirm(t("Delete this saved copy?"))) {
    await del(+d.del);
    release(main);
    recent();
  }
  if (d.note) {
    files = [];
    form("new");
  }
  const id = d.print ?? d.quality ?? d.rename ?? d.preview ?? d.save ?? d.reuse;
  if (id == null) return;
  try {
    const isResult = modal.contains(b);
    const item = isResult ? outputs[id] : await get(+id);
    if (!item) {
      recent();
      return;
    }
    const source = b.closest(".row");
    if (d.print) await printFiles([new File([item.blob], item.name)]);
    if (d.quality) openQuality(item);
    if (d.rename) renameItem(item, isResult ? item.key : +id, source);
    if (d.preview) {
      const target = source.querySelector(".preview");
      target.hidden = !target.hidden;
      if (!target.hidden) {
        target.textContent = "…";
        await preview(target, item);
      } else {
        release(source);
        target.replaceChildren();
      }
    }
    if (d.reuse) {
      if (
        isResult &&
        outputs.some((o) => o !== item && !o.key && !o.exported) &&
        !discard()
      )
        return;
      files = [new File([item.blob], item.name)];
      outputs = [];
      form("auto");
    }
    if (d.save) {
      await save(item);
      item.exported = true;
    }
  } catch (err) {
    alert(err.message);
  }
};
home();
