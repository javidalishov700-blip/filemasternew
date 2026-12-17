import { unzipSync, zipSync, strFromU8, strToU8 } from "fflate";
import { t } from "./i18n";

// Keep unedited runs, drawings, tables and relationships in the original package.
function replaceText(nodes, value) {
  const before = nodes.map((n) => n.textContent).join("");
  if (before === value) return;
  let start = 0,
    end = 0;
  while (
    start < Math.min(before.length, value.length) &&
    before[start] === value[start]
  )
    start++;
  while (
    end < Math.min(before.length, value.length) - start &&
    before.at(-1 - end) === value.at(-1 - end)
  )
    end++;
  let pos = 0,
    inserted = false;
  for (const node of nodes) {
    const old = node.textContent,
      next = pos + old.length;
    let text = old.slice(0, Math.max(0, start - pos));
    if (!inserted && (next > start || node === nodes.at(-1))) {
      text += value.slice(start, value.length - end);
      inserted = true;
    }
    text += old.slice(Math.max(0, before.length - end - pos));
    if (text !== old) {
      node.textContent = text;
      node.setAttributeNS(
        "http://www.w3.org/XML/1998/namespace",
        "xml:space",
        "preserve",
      );
    }
    pos = next;
  }
}
export function openWord(root, file) {
  let dirty = false;
  const path = "word/document.xml";
  const ready = (async () => {
    let total = 0;
    const entries = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (entry) => {
        total += entry.originalSize;
        if (total > 100e6) throw Error(t("Archive too large."));
        return true;
      },
    });
    if (!entries[path]) throw Error(t("Could not open DOCX."));
    const doc = new DOMParser().parseFromString(
      strFromU8(entries[path]),
      "application/xml",
    );
    if (doc.querySelector("parsererror"))
      throw Error(t("Could not open DOCX."));
    const ns = doc.documentElement.namespaceURI;
    const blocks = [];
    for (const paragraph of doc.getElementsByTagNameNS(ns, "p")) {
      const nodes = [...paragraph.getElementsByTagNameNS(ns, "t")].filter(
        (node) => {
          for (
            let parent = node.parentNode;
            parent !== paragraph;
            parent = parent.parentNode
          ) {
            if (parent.localName === "p") return false;
          }
          return true;
        },
      );
      if (!nodes.length) continue;
      const field = document.createElement("textarea");
      field.setAttribute(
        "aria-label",
        t("Paragraph") + " " + (blocks.length + 1),
      );
      field.value = nodes.map((node) => node.textContent).join("");
      field.rows = Math.max(1, Math.min(9, Math.ceil(field.value.length / 42)));
      field.oninput = () => {
        dirty = true;
        field.value = field.value.replace(/[\r\n]+/g, " ");
      };
      blocks.push({ nodes, field });
      root.append(field);
    }
    if (!blocks.length) throw Error(t("No selectable text found."));
    return { doc, entries, blocks };
  })();
  ready.catch((err) => (root.textContent = err.message));
  return {
    get dirty() {
      return dirty;
    },
    async save() {
      const { doc, entries, blocks } = await ready;
      for (const { nodes, field } of blocks) replaceText(nodes, field.value);
      entries[path] = strToU8(new XMLSerializer().serializeToString(doc));
      return {
        name: file.name.replace(/\.docx$/i, "") + "-edited.docx",
        blob: new Blob([zipSync(entries)], {
          type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        }),
      };
    },
  };
}
