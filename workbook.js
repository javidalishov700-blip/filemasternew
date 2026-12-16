import { ext } from "./engine";
import { t } from "./i18n";

function column(n) {
  let name = "";
  for (n++; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}
const display = (value) =>
  value instanceof Date
    ? value.toISOString().slice(0, 10)
    : String(value ?? "");
function typed(value) {
  if (value == null || value === "") return null;
  if (value instanceof Date) return { value, type: Date, format: "yyyy-mm-dd" };
  return {
    value,
    type:
      typeof value === "boolean"
        ? Boolean
        : typeof value === "number"
          ? Number
          : String,
  };
}
export function workbook(root, file) {
  let index = 0,
    books = [],
    dirty = false,
    selected = 0;
  const limit = 12000;
  root.innerHTML = `<p>${t("Edit values only. Formulas and formatting are not preserved. CSV saves the current sheet.")}</p><select aria-label="${t("Worksheet")}"></select><div class="sheet"></div><div class="sheetbar"><button type="button">+ ${t("Row")}</button><button type="button">+ ${t("Column")}</button><button type="button">+ ${t("Worksheet")}</button></div><small></small>`;
  const chooser = root.querySelector("select"),
    area = root.querySelector(".sheet"),
    stats = root.querySelector("small");
  const [row, col, sheet] = root.querySelectorAll("button");
  function statsUpdate() {
    const data = books[index].data;
    const sum = data.reduce((n, r) => n + (Number(r[selected]) || 0), 0);
    stats.textContent =
      column(selected) +
      " · " +
      t("Sum") +
      " " +
      parseFloat(sum.toPrecision(12));
  }
  function draw() {
    const { data } = books[index];
    chooser.replaceChildren(...books.map((s, i) => new Option(s.sheet, i)));
    chooser.value = index;
    const width = Math.max(1, ...data.map((r) => r.length));
    if (width * data.length > limit)
      throw Error(t("Use a sheet with up to 12,000 cells."));
    row.disabled = (data.length + 1) * width > limit;
    col.disabled = (width + 1) * data.length > limit;
    const table = document.createElement("table");
    const head = table.insertRow();
    head.insertCell();
    for (let j = 0; j < width; j++) head.insertCell().textContent = column(j);
    data.forEach((r, i) => {
      const tr = table.insertRow();
      tr.insertCell().textContent = i + 1;
      for (let j = 0; j < width; j++) {
        const input = document.createElement("input");
        input.value = display(r[j]);
        input.setAttribute("aria-label", column(j) + (i + 1));
        input.onfocus = () => {
          selected = j;
          statsUpdate();
        };
        input.oninput = () => {
          dirty = true;
          const value = input.value;
          r[j] =
            /^-?(0|[1-9]\d*)(\.\d+)?$/.test(value) && value.length <= 15
              ? Number(value)
              : value;
          statsUpdate();
        };
        tr.insertCell().append(input);
      }
    });
    area.replaceChildren(table);
    statsUpdate();
  }
  function blank() {
    return Array.from({ length: 8 }, () => Array(4).fill(null));
  }
  const ready = (async () => {
    if (!file) books = [{ sheet: "Sheet1", data: blank() }];
    else if (ext(file) === "csv") {
      const Papa = (await import("papaparse")).default;
      books = [
        {
          sheet: "Sheet1",
          data: Papa.parse(await file.text(), { skipEmptyLines: false }).data,
        },
      ];
    } else
      books = await (await import("read-excel-file/browser")).default(file);
    if (!books.length) throw Error(t("No files yet."));
    for (const book of books) {
      if (!book.data.length) book.data = blank();
      if (
        book.data.length > limit ||
        book.data.length * Math.max(...book.data.map((r) => r.length)) > limit
      )
        throw Error(t("Use a sheet with up to 12,000 cells."));
    }
    draw();
  })();
  ready.catch((e) => {
    root.textContent = e.message;
  });
  chooser.onchange = () => {
    index = Number(chooser.value);
    selected = 0;
    draw();
  };
  row.onclick = () => {
    const { data } = books[index];
    data.push(Array(Math.max(1, ...data.map((r) => r.length))).fill(null));
    dirty = true;
    draw();
    area.scrollTop = area.scrollHeight;
  };
  col.onclick = () => {
    const { data } = books[index];
    const n = Math.max(1, ...data.map((r) => r.length));
    data.forEach((r) => (r[n] = null));
    dirty = true;
    draw();
    area.scrollLeft = area.scrollWidth;
  };
  sheet.onclick = () => {
    let n = books.length + 1;
    while (books.some((b) => b.sheet.toLowerCase() === "sheet" + n)) n++;
    index = books.push({ sheet: "Sheet" + n, data: blank() }) - 1;
    dirty = true;
    selected = 0;
    draw();
  };
  return {
    get dirty() {
      return dirty;
    },
    async save(to) {
      await ready;
      const name =
        (file?.name.replace(/\.[^.]+$/, "") || "Workbook") + "-export." + to;
      if (to === "csv") {
        const Papa = (await import("papaparse")).default;
        return {
          name,
          blob: new Blob(
            [Papa.unparse(books[index].data, { escapeFormulae: true })],
            { type: "text/csv" },
          ),
        };
      }
      const write = (await import("write-excel-file/browser")).default;
      const blob = await write(
        books.map(({ sheet, data }) => ({
          sheet,
          data: data.map((r) => Array.from(r, typed)),
        })),
      ).toBlob();
      return { name, blob };
    },
  };
}
