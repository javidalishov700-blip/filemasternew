import "@fontsource-variable/manrope";
import {
  createIcons,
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
    "PDF’ten Word’e",
    "DOCX veya TXT olarak kaydet",
    "file-text",
    "PDF",
    pdf,
    "docx txt",
    "Yalnızca seçilebilir metin aktarılır. Düzen ve görseller korunmaz.",
  ],
  [
    "image",
    "Görsel dönüştür",
    "JPG, PNG, WebP ve boyutlandırma",
    "image",
    "Görsel",
    pics,
    "jpg png webp",
    "Hareketli görsellerin tek karesi kullanılır.",
  ],
  [
    "link",
    "Linkten indir",
    "MP3 ve MP4 dosyalarını al",
    "link",
    "Medya",
    "",
    "",
    "Yalnızca izinli, doğrudan HTTPS dosya linkleri. Video platformu sayfaları desteklenmez.",
  ],
  [
    "merge",
    "PDF birleştir",
    "Birden çok PDF’i tek dosya yap",
    "files",
    "PDF",
    pdf,
  ],
  [
    "doc",
    "Word’den PDF’e",
    "DOCX, TXT ve PDF dönüşümü",
    "file-text",
    "Belge",
    "docx txt",
    "pdf docx txt",
    "Metin aktarılır. Görseller ve sayfa düzeni korunmaz.",
  ],
  [
    "sound",
    "Ses dönüştür",
    "MP3, WAV veya videodan ses",
    "music",
    "Medya",
    "mp3 wav m4a aac mp4 mov ogg",
    "mp3 wav",
    "Cihazın çözebildiği kısa, ses içeren dosyalar için.",
  ],
  [
    "edit",
    "PDF düzenle",
    "Ayır, sırala, döndür ve not ekle",
    "file-pen-line",
    "PDF",
    pdf,
  ],
  [
    "photos",
    "Görsellerden PDF",
    "Fotoğrafları tek belgede topla",
    "images",
    "Görsel",
    pics,
  ],
  [
    "table",
    "Tablo dönüştür",
    "Excel, CSV ve JSON",
    "file-spreadsheet",
    "Belge",
    "xlsx csv json",
    "xlsx csv json",
    "İlk sayfanın verileri aktarılır. JSON için satır dizileri kullanın.",
  ],
  [
    "compress",
    "PDF sıkıştır",
    "Sayfaları düşük boyutta kaydet",
    "minimize-2",
    "PDF",
    pdf,
    "",
    "Sayfalar görsele dönüşür. Metin seçimi ve bağlantılar kaybolur. Boyut artabilir.",
  ],
  [
    "zip",
    "ZIP oluştur",
    "Dosyaları tek arşivde paketle",
    "file-archive",
    "Arşiv",
    "*",
  ],
  [
    "unzip",
    "ZIP aç",
    "Arşivden dosyaları çıkar",
    "archive-restore",
    "Arşiv",
    "zip",
  ],
  [
    "raster",
    "PDF’ten görsele",
    "Sayfaları ZIP içinde al",
    "file-image",
    "PDF",
    pdf,
    "jpg png",
  ],
];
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
  cat = "Tümü",
  stars = JSON.parse(localStorage.stars || "[]"),
  files = [],
  active,
  busy = false,
  outputs = [];
const tabs = ["Ana sayfa", "Favoriler", "Dosyalarım", "Ayarlar"];
const star = (id) =>
  '<button aria-label="Favori" class="star ' +
  (stars.includes(id) ? "on" : "") +
  '" data-star="' +
  id +
  '">' +
  ic("star") +
  "</button>";
function cards() {
  const q = $("#search").value.toLocaleLowerCase("tr");
  $("#grid").innerHTML =
    tools
      .map(([id, title, desc, icon, group], i) =>
        (tab === 1 && !stars.includes(id)) ||
        (cat !== "Tümü" && group !== cat) ||
        !(title + " " + desc + " " + group).toLocaleLowerCase("tr").includes(q)
          ? ""
          : `<article><button class="card" data-id="${id}"><b class="badge c${i % 6}">${ic(icon)}</b><strong>${title}</strong><small>${desc}</small></button>${star(id)}</article>`,
      )
      .join("") ||
    '<p class="empty">' +
      (tab === 1 && !stars.length
        ? "Araçları yıldızla işaretleyerek buraya ekleyin."
        : "Eşleşen araç yok.") +
      "</p>";
  draw();
}
function home() {
  nav.innerHTML =
    '<div class="brand"><img src="/logo.svg">Dosyivo</div>' +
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
    " Cihazda işlenir</small>";
  main.innerHTML =
    '<header><div class="brand"><img src="/logo.svg">Dosyivo</div><h1>' +
    (tab ? tabs[tab] : "Dosya araçları") +
    "</h1>" +
    (tab < 2
      ? '<label class="search">' +
        ic("search") +
        '<input type="search" id="search" placeholder="Araç ara…" aria-label="Araç ara"></label>'
      : "") +
    "</header>";
  if (tab < 2) {
    main.innerHTML +=
      (tab
        ? ""
        : `<section><div><h2>Her dosya, tek yerde.</h2><p>Dosyanı seç, sana uygun araçları gösterelim.</p><button data-id="auto">${ic("plus")} Dosya seç</button></div><img src="/art.svg"></section>`) +
      "<h3>" +
      (tab ? "Favoriler" : "Tüm araçlar") +
      '</h3><div class="chips">' +
      ["Tümü", "PDF", "Görsel", "Belge", "Medya", "Arşiv"]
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
    main.innerHTML +=
      '<h3>Dosyalarım</h3><p>Son 10 çıktı bu cihazda tutulur. Kalıcı bir kopya için dışa aktarın.</p><div id="recent"></div>';
    recent();
  } else
    main.innerHTML +=
      '<h3>Ayarlar</h3><article class="settings"><label><input type="checkbox" id="keep" ' +
      (localStorage.keep === "no" ? "" : "checked") +
      '> Son çıktıları cihazda sakla</label><button id="clear">Kaydedilen çıktıları sil</button><h3>Gizlilik</h3><p>Dosyalar cihazınızda işlenir. Linkten indirme sırasında ilgili sunucu IP adresinizi ve istediğiniz adresi görür. Reklam ve takip yoktur.</p><small>Dosyivo · 1.0</small></article>';
  if (tab === 3) {
    $("#keep").onchange = (e) =>
      (localStorage.keep = e.target.checked ? "yes" : "no");
    $("#clear").onclick = async (e) => {
      if (confirm("Tüm yerel çıktılar silinsin mi?")) {
        for (const [k] of await entries()) await del(k);
        e.target.textContent = "Silindi";
      }
    };
  }
  draw();
}
const row = (o, k, history = false) =>
  `<div class="row">${ic("file-text")}<span>${escape(o.name)}<small>${size(o.blob.size)}</small></span><button aria-label="Dışa aktar" data-save="${k}">${ic("download")}</button>${history ? '<button aria-label="Sil" data-del="' + k + '">' + ic("trash-2") + "</button>" : ""}</div>`;
async function recent() {
  const items = await entries();
  if ($("#recent"))
    $("#recent").innerHTML =
      items
        .reverse()
        .map(([k, o]) => row(o, k, true))
        .join("") || "<p>Henüz dosya yok.</p>";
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
    '<button aria-label="Kapat" id="close">' + ic("x") + "</button>" + html;
  if (!modal.open) modal.showModal();
  draw();
}
function form(id) {
  active = id;
  const [, title, , , group, types, formats, hint] = tools.find(
    (t) => t[0] === id,
  ) || ["", "Dosya seç", "", "", "", "*"];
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
      (id === "link"
        ? '<label>Medya bağlantısı<input required name="url" type="url" placeholder="https://…"></label>'
        : '<label class="upload">' +
          ic("folder-open") +
          (files.length ? "Seçimi değiştir" : "Dosya seç") +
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
      (formats ? select("Çıktı", "to", opts) : "") +
      (id === "edit"
        ? '<label>Sayfalar · boşsa tümü<input name="pages" placeholder="3,1,2"></label>' +
          select("Saat yönünde döndür (°)", "angle", [
            "0",
            "90",
            "180",
            "270",
          ]) +
          '<label>Sayfa altı notu<input name="note" maxlength="90"></label>'
        : "") +
      (id === "image"
        ? select("Uzun kenar sınırı (px)", "width", [
            "4096",
            "1920",
            "1280",
            "800",
          ]) + select("Kayıplı kalite (%)", "quality", ["90", "75", "50"])
        : "") +
      (hint ? "<p>" + hint + "</p>" : "") +
      '<p id="error"></p>' +
      (id === "auto"
        ? ""
        : '<button class="primary">' +
          (id === "link" ? "İndir" : "Başlat") +
          ic("arrow-up-right") +
          "</button>") +
      "</form>",
  );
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
  btn.textContent = "İşleniyor…";
  $("#close").disabled = true;
  try {
    if (!files.length && active !== "link") throw Error("Dosya seçin.");
    if (active === "merge" && files.length < 2)
      throw Error("En az iki PDF seçin.");
    const allowed = tools.find((t) => t[0] === active)[5];
    if (
      allowed !== "*" &&
      files.some((f) => !allowed.split(" ").includes(ext(f)))
    )
      throw Error("Desteklenen biçimler • " + allowed);
    if (files.reduce((n, f) => n + f.size, 0) > 100e6)
      throw Error("Toplam seçim 100 MB altında olmalı.");
    const r = await run(
      active,
      files,
      Object.fromEntries(new FormData(e.target)),
    );
    outputs = [r].flat();
    if (!outputs.length) throw Error("Arşiv boş.");
    let warning = "";
    if (localStorage.keep !== "no")
      try {
        const now = Date.now() * 1000;
        for (const [i, o] of outputs.slice(-10).entries())
          await set(now + i, o);
        for (const [k] of (await entries()).slice(0, -10)) await del(k);
      } catch {
        warning = "Cihazda saklanamadı. Şimdi dışa aktarın.";
      }
    show(
      "<h2>Dosyan hazır</h2><p>Dışa aktarmak için indirme simgesine dokun.</p>" +
        warning +
        outputs.map((o, i) => row(o, i)).join(""),
    );
  } catch (err) {
    $("#error").textContent =
      err.message + " • Dosyayı veya bağlantıyı kontrol edin.";
    btn.disabled = false;
    btn.textContent = "Tekrar dene";
    $("#close").disabled = false;
  } finally {
    busy = false;
  }
}
modal.oncancel = (e) => {
  if (busy) e.preventDefault();
};
modal.onclose = () => {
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
    cat = "Tümü";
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
