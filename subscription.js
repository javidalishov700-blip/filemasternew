import { registerPlugin } from "@capacitor/core";
import { Crown, createElement } from "lucide";
import { t } from "./i18n";

const store = registerPlugin("FileWingStore");
const unavailable = "Unavailable right now. Try again later.";

export function membership(ads) {
  let active = null,
    revision = 0,
    panel,
    chip;
  function render() {
    ads.enable(active === false);
    if (chip)
      chip.querySelector("span").textContent = active ? t("Ad-free") : "No Ads";
    const test = document.querySelector("#testAd");
    if (test) test.hidden = active !== false;
    if (!panel) return;
    panel.querySelector("#buy").hidden = !!active;
    panel.querySelector("#manage").hidden = !active;
    panel.querySelector("#plan").textContent = active
      ? t("Your monthly subscription is active.")
      : t("One monthly subscription removes all banners and full-screen ads.");
    panel.querySelector("#renewal").hidden = !!active;
  }
  async function refresh() {
    const current = ++revision;
    try {
      const result = await store.status();
      if (current !== revision) return;
      active = typeof result.active === "boolean" ? result.active : null;
    } catch {
      if (current !== revision) return;
      active = null;
    }
    render();
  }
  function open() {
    const box = document.createElement("dialog");
    panel = box;
    box.className = "gold";
    box.setAttribute("aria-labelledby", "planName");
    box.innerHTML = `<button id="dismiss" aria-label="${t("Close")}">×</button>
      <div class="medal"></div><h2 id="planName">FileWing <em>No Ads</em></h2>
      <p id="plan"></p><button id="buy" disabled>…</button>
      <button id="manage">${t("Manage subscription")}</button>
      <p id="renewal">${t("Charged to your Apple Account. Renews monthly unless canceled at least 24 hours before renewal in App Store subscriptions.")}</p>
      <p role="status"></p><button id="restore">${t("Restore purchases")}</button>
      <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noopener">${t("Terms of use")}</a>
      <details><summary>${t("Privacy policy")}</summary><p>${t("Files stay on your device unless you share them. Download hosts receive your IP and URL. Google AdMob may process IP, device, diagnostic and interaction data for non-personalized ads. Apple handles billing. FileWing checks subscription status on your device and does not receive payment details.")}</p>
      <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google</a> · <a href="https://www.apple.com/legal/privacy/" target="_blank" rel="noopener">Apple</a></details>`;
    box.querySelector(".medal").append(createElement(Crown));
    const status = box.querySelector('[role="status"]'),
      buy = box.querySelector("#buy");
    let price = "",
      pending = false;
    function buttons() {
      buy.disabled = pending || !price;
      for (const id of ["restore", "manage"])
        box.querySelector("#" + id).disabled = pending;
    }
    box.onclose = () => {
      box.remove();
      if (panel === box) panel = null;
    };
    box.onclick = async (event) => {
      const id = event.target.closest("button")?.id;
      if (!id) return;
      if (id === "dismiss") return box.close();
      if (pending) return;
      pending = true;
      buttons();
      status.textContent = "";
      try {
        if (id === "manage") await store.manage();
        if (id === "restore") await store.restore();
        if (id === "buy") {
          const { result } = await store.subscribe();
          if (result === "pending")
            status.textContent = t("Awaiting purchase approval.");
          if (result !== "verified") return;
        }
        await refresh();
        if (active === null || (id === "buy" && !active))
          status.textContent = t(unavailable);
        if (id === "restore" && active === false)
          status.textContent = t("No active subscription found.");
      } catch {
        status.textContent = t(unavailable);
      } finally {
        pending = false;
        buttons();
      }
    };
    document.body.append(box);
    render();
    box.showModal();
    store
      .offer()
      .then((offer) => {
        if (!offer.price) throw Error();
        price = offer.price;
        buy.textContent = t("Subscribe") + " · " + price + " / " + t("month");
        buttons();
      })
      .catch(() => {
        buy.textContent = t(unavailable);
      });
  }
  void store.addListener("changed", refresh).catch(() => {});
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refresh();
  });
  setInterval(() => {
    if (!document.hidden) void refresh();
  }, 300000);
  void refresh();
  return function mount() {
    chip = document.createElement("button");
    chip.className = "noAds";
    chip.append(createElement(Crown), document.createElement("span"));
    chip.onclick = open;
    document.querySelector("header").append(chip);
    render();
  };
}
