import { t } from "./i18n";

export function splitName(name) {
  const i = name.lastIndexOf(".");
  return i > 0 && i < name.length - 1
    ? [name.slice(0, i), name.slice(i)]
    : [name, ""];
}

export function renamed(original, value) {
  const [, suffix] = splitName(original);
  let base = value.trim().normalize("NFC");
  if (suffix && base.toLowerCase().endsWith(suffix.toLowerCase()))
    base = base.slice(0, -suffix.length).trim();
  const name = base + suffix;
  if (
    !base ||
    base.endsWith(".") ||
    /[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(name) ||
    new TextEncoder().encode(name).length > 240
  )
    throw Error(t("Enter a valid, shorter name without special characters."));
  return name;
}

export function safeName(raw) {
  const clean =
    raw
      .replace(
        /[<>:"/\\|?*\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu,
        "_",
      )
      .trim()
      .replace(/\.+$/, "") || "FileWing";
  const [base, suffix] = splitName(clean);
  const encoder = new TextEncoder();
  const chars = Array.from(base);
  const end = encoder.encode(suffix).length < 100 ? suffix : "";
  while (encoder.encode(chars.join("") + end).length > 240) chars.pop();
  return chars.join("") + end;
}
