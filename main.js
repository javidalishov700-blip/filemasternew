import { openEditor } from "./editor";
let editor;
import { t, lang } from "./i18n";
import "@fontsource-variable/manrope";
import {
  createIcons,
  QrCode,
  House,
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
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { run, ext } from "./engine";
const icons = {
  QrCode,
  House,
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
    t("Sign, highlight and reorder pages"),
    "file-pen-line",
    "PDF",
    pdf,
  ],
  [
    "photos",
    t("Photos to PDF"),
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
    t("New document"),
    t("Type a PDF, DOCX or TXT"),
    "file-pen-line",
    t("Docs"),
    "",
    "pdf docx txt",
  ],
];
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
let tab = 0,
  cat = t("All"),
  stars = JSON.parse(localStorage.stars || "[]"),
  files = [],
  active,
  busy = false,
  outputs = [];
const tabs = [t("Home"), t("Favorites"), t("My files"), t("Settings")];
const star = (id) =>
  `<button aria-label="${t("Favorite")}" class="star ` +
  (stars.includes(id) ? "on" : "") +
  '" data-star="' +
  id +
  '">' +
  ic("star") +
  "</button>";
function cards() {
  const q = $("#search").value.toLocaleLowerCase(lang);
  $("#grid").innerHTML =
    tools
      .map(([id, title, desc, icon, group], i) =>
        (tab === 1 && !stars.includes(id)) ||
        (cat !== t("All") && group !== cat) ||
        !(title + " " + desc + " " + group).toLocaleLowerCase(lang).includes(q)
          ? ""
          : `<article><button class="card" data-id="${id}"><b class="badge c${i % 6}">${ic(icon)}</b><strong>${title}</strong><small>${desc}</small></button>${star(id)}</article>`,
      )
      .join("") ||
    '<p class="empty">' +
      (tab === 1 && !stars.length
        ? t("Star a tool to add it here.")
        : t("No matching tools.")) +
      "</p>";
  draw();
}
function home() {
  nav.innerHTML =
    '<div class="brand"><img src="/logo.svg">FileWing</div>' +
    tabs
      .map(
        (t, i) =>
          '<button data-tab="' +
          i +
          '" class="' +
          (tab === i ? "active" : "") +
          '">' +
          ic(["house", "star", "folder-open", "settings-2"][i]) +
          t +
          "</button>",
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
        : `<section><div><h2>${t("One place for every file.")}</h2><p>${t("Pick a file to see what you can do with it.")}</p><button data-id="auto">${ic("plus")} ${t("Choose file")}</button></div><img src="/art.svg"></section>`) +
      "<h3>" +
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
    cards();
  } else if (tab === 2) {
    main.innerHTML += `<h3>${t("My files")}</h3><p>${t("Up to 10 recent files are kept here. Export a copy to keep it permanently.")}</p><div id="recent"></div>`;
    recent();
  } else
    main.innerHTML +=
      `<h3>${t("Settings")}</h3><article class="settings"><label>${t("Language")}<select id="language"><option value="">${t("Device language")}</option><option value="en">English</option><option value="tr">Türkçe</option><option value="ru">Русский</option></select></label><label><input type="checkbox" id="keep" ` +
      (localStorage.keep === "no" ? "" : "checked") +
      `> ${t("Keep recent files on device")}</label><button id="clear">${t("Clear saved files")}</button><h3>${t("Privacy")}</h3><p>${t("Files are processed on your device. When downloading, the host sees your IP and the requested URL. No ads or tracking.")}</p><small>FileWing · 1.0</small></article>`;
  if (tab === 3) {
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
      }
    };
  }
  draw();
}
const row = (o, k, history = false) =>
  `<div class="row">${ic("file-text")}<span>${escape(o.name)}<small>${size(o.blob.size)}</small></span><button aria-label="${t("Export")}" data-save="${k}">${ic("download")}</button>${history ? `<button aria-label="${t("Use again")}" data-reuse="${k}">${ic("arrow-up-right")}</button><button aria-label="${t("Delete")}" data-del="` + k + '">' + ic("trash-2") + "</button>" : ""}</div>`;
async function recent() {
  const items = await entries();
  if ($("#recent"))
    $("#recent").innerHTML =
      items
        .reverse()
        .map(([k, o]) => row(o, k, true))
        .join("") || `<p>${t("No files yet.")}</p>`;
  draw();
}
async function save({ name, blob }) {
  name = name.replace(/[^\p{L}\d_. -]/gu, "_");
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
  modal.innerHTML =
    `<button aria-label="${t("Close")}" id="close">` +
    ic("x") +
    "</button>" +
    html;
  if (!modal.open) modal.showModal();
  draw();
}
function form(id) {
  editor?.destroy();
  editor = null;
  modal.classList.toggle("editing", id === "edit" && !!files.length);
  active = id;
  const [, title, , , group, types, formats, hint] = tools.find(
    (t) => t[0] === id,
  ) || ["", t("Choose file"), "", "", "", "*"];
  const multi = ["zip", "merge", "photos"].includes(id);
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
  if (id === "table" && files.length && ext(files[0]) !== "csv") opts = ["csv"];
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
      (["new", "qr"].includes(id)
        ? `<label>${t(id === "qr" ? "Text or link" : "Text")}<textarea name="content" required maxlength="${id === "qr" ? 500 : 50000}" rows="6"></textarea></label>`
        : id === "link"
          ? `<label>${t("Media link")}<input required name="url" type="url" placeholder="https://…"></label>`
          : '<label class="upload">' +
            ic("folder-open") +
            (files.length ? t("Change selection") : t("Choose file")) +
            '<input hidden type="file" ' +
            (multi ? "multiple" : "") +
            (types === "*"
              ? ""
              : ' accept=".' + types.split(" ").join(",.") + '"') +
            "></label>") +
      files
        .map((f) => "<p>" + escape(f.name) + " · " + size(f.size) + "</p>")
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
      (formats ? select(t("Output"), "to", opts) : "") +
      (id === "edit"
        ? `<div id="editor"></div><label>${t("Pages in order · blank for all")}<input name="pages" placeholder="3,1,2"></label>` +
          select(t("Rotate clockwise (°)"), "angle", [
            "0",
            "90",
            "180",
            "270",
          ]) +
          `<label>${t("Footer note")}<input name="note" maxlength="90"></label><label>${t("Watermark")}<input name="watermark" maxlength="45"></label><label><input style="width:auto;display:inline" type="checkbox" name="numbers"> ${t("Page numbers")}</label>`
        : "") +
      (id === "image"
        ? select(t("Longest side (px)"), "width", [
            "4096",
            "1920",
            "1280",
            "800",
          ]) + select(t("Lossy quality (%)"), "quality", ["90", "75", "50"])
        : "") +
      (hint ? "<p>" + hint + "</p>" : "") +
      '<p id="error"></p>' +
      (id === "auto"
        ? ""
        : '<button class="primary">' +
          (id === "link" ? t("Download") : t("Start")) +
          ic("arrow-up-right") +
          "</button>") +
      "</form>",
  );
  if (id === "edit" && files.length && files[0].size <= 100e6)
    editor = openEditor($("#editor"), files[0]);
  const picker = $("[type=file]");
  if (picker)
    picker.onchange = () => {
      if (picker.files.length) {
        files = [...picker.files];
        form(id);
      }
    };
  $("form").onsubmit = submit;
}
async function submit(e) {
  e.preventDefault();
  if (busy || active === "auto") return;
  const btn = $(".primary");
  busy = true;
  btn.disabled = true;
  btn.textContent = t("Processing…");
  $("#close").disabled = true;
  try {
    if (!files.length && !["new", "qr", "link"].includes(active))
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
    const r = await run(active, files, {
      ...Object.fromEntries(new FormData(e.target)),
      marks: editor?.marks,
    });
    outputs = [r].flat();
    if (!outputs.length) throw Error(t("Empty archive."));
    let warning = "";
    if (localStorage.keep !== "no")
      try {
        const now = Date.now() * 1000;
        for (const [i, o] of outputs.slice(-10).entries())
          await set(now + i, o);
        for (const [k] of (await entries()).slice(0, -10)) await del(k);
      } catch {
        warning = t("Could not save locally. Export now.");
      }
    editor?.destroy();
    editor = null;
    modal.classList.remove("editing");
    show(
      `<h2>${t("Your file is ready")}</h2><p>${t("Tap the download icon to export.")}</p>` +
        warning +
        outputs.map((o, i) => row(o, i)).join(""),
    );
  } catch (err) {
    $("#error").textContent = err.message + t(" • Check your file or link.");
    btn.disabled = false;
    btn.textContent = t("Try again");
    $("#close").disabled = false;
  } finally {
    busy = false;
  }
}
modal.oncancel = (e) => {
  if (busy) e.preventDefault();
};
modal.onclose = () => {
  editor?.destroy();
  editor = null;
  files = [];
  outputs = [];
  modal.innerHTML = "";
};
document.onclick = async (e) => {
  const b = e.target.closest("button");
  if (!b || busy) return;
  const d = b.dataset;
  if (b.id === "close") modal.close();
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
  if (d.id) {
    files = [];
    form(d.id);
    if (d.id === "auto") $("[type=file]").click();
  }
  if (d.use) form(d.use);
  if (d.reuse) {
    const item = await get(+d.reuse);
    if (item) {
      files = [new File([item.blob], item.name)];
      form("auto");
    }
  }
  if (d.del) {
    await del(+d.del);
    recent();
  }
  if (d.save)
    try {
      await save(modal.open ? outputs[d.save] : await get(+d.save));
    } catch (err) {
      alert(err.message);
    }
};
home();
