import messages from "./messages.json";
export const languages = ["en", "tr", "ru"];
const preferred = localStorage.language || navigator.language.split("-")[0];
export const lang = languages.includes(preferred) ? preferred : "en";
export const t = (english) => messages[english]?.[lang] || english;
document.documentElement.lang = lang;
document.title = "FileWing • " + t("File tools");
window.addEventListener("languagechange", () => {
  if (!localStorage.language) location.reload();
});
