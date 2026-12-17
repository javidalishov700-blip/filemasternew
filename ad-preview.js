import { t } from "./i18n";

const failures = {
  BRIDGE: "The iOS AdMob plugin is unavailable.",
  UMP: "Google consent check failed. Check your connection and AdMob privacy settings.",
  FORM: "Google consent form unavailable.",
  CONSENT: "Google has not enabled ad requests.",
  SDK: "AdMob could not start.",
  LOAD: "The test ad could not load.",
  SHOW: "The test ad could not be displayed.",
  SKIP: "Video closed before completion.",
  BUSY: "Return to Settings and retry.",
};

export function mountAdPreview(main, ads) {
  if (!ads?.testFlight || main.querySelector("#testAd")) return;
  const card = document.createElement("article");
  card.className = "settings ad-preview";
  card.innerHTML = `
    <label>TestFlight · ${t("Ad test mode")}
      <input type="checkbox" role="switch" id="testAd">
    </label>
    <p>${t("Google sample ads only. Your subscription stays unchanged. Leaving Settings ends the test.")}</p>
    <div hidden>
      <button data-preview-ad="banner">${t("Show banner")}</button>
      <button data-preview-ad="interstitial">${t("Show interstitial")}</button>
      <button data-preview-ad="rewarded">${t("Test rewarded video without a reward")}</button>
    </div>
    <small role="status" hidden></small>`;
  main.querySelector(".settings").after(card);
  const toggle = card.querySelector("input");
  const controls = card.querySelector("div");
  const status = card.querySelector("small");
  const privacy = main.querySelector("#adPrivacy");
  const message = text => {
    status.hidden = !text;
    status.textContent = text;
  };
  const unavailable = t("Unavailable right now. Try again later.");
  toggle.onchange = () => {
    const ok = ads.testMode(toggle.checked);
    if (!ok) toggle.checked = false;
    controls.hidden = !toggle.checked;
    if (privacy) privacy.disabled = toggle.checked;
    message(ok ? "" : unavailable);
  };
  controls.onclick = async event => {
    const kind = event.target.dataset.previewAd;
    if (!kind || !toggle.checked) return;
    const buttons = controls.querySelectorAll("button");
    buttons.forEach(button => button.disabled = true);
    message(t("Loading test ad…"));
    const result = await ads.preview(kind);
    buttons.forEach(button => button.disabled = false);
    if (toggle.checked && card.isConnected)
      message(result === true ? t("Test ad shown.") :
        `[${result}] ${t(failures[result.split(" ")[0]])}`);
  };
}
