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
  ads.onChange(render);
  function render() {
    ads.subscription(active);
    const until = ads.pauseUntil();
    const paused = until > Date.now() && active === false;
    const remaining = Math.ceil((until - Date.now()) / 60000);
    if (chip)
      chip.querySelector("span").textContent = active
        ? t("Ad-free")
        : paused
          ? t("No Ads · {n} min").replace("{n}", remaining)
          : t("No Ads");
    if (!panel) return;
    panel.querySelector("#reward").hidden = active !== false || paused;
    panel.querySelector("#remaining").textContent = paused
      ? t("Ad-free until {time}").replace(
          "{time}",
          new Date(until).toLocaleTimeString(document.documentElement.lang, {
            hour: "2-digit",
            minute: "2-digit",
          }),
        )
      : "";
    panel.querySelector("#offers").hidden = !!active;
    panel.querySelector("#manage").hidden = !active;
    panel.querySelector("#plan").textContent = active
      ? t("Your subscription is active.")
      : t("One subscription removes all banners and full-screen ads.");
    panel.querySelector("#renewal").hidden = !!active;
  }
  async function refresh() {
    const current = ++revision;
    try {
      const result = await store.status();
      if (current !== revision) return;
      ads.distribution(result.testFlight === true);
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
      <div class="medal"></div><h2 id="planName">FileWing <em>${t("No Ads")}</em></h2>
      <p id="plan"></p><div id="offers"><button id="buy" disabled>…</button><button id="yearly" hidden disabled></button></div>
      <button id="manage">${t("Manage subscription")}</button>
      <p id="renewal">${t("Charged to your Apple Account. Renews automatically unless canceled at least 24 hours before renewal in App Store subscriptions.")}</p>
      <button id="reward"><span>▷</span> ${t("Watch 1 video for 30 ad-free minutes")}</button>
      <p id="remaining"></p>
      <p role="status"></p><button id="restore">${t("Restore purchases")}</button>
      <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noopener">${t("Terms of use")}</a>
      <details><summary>${t("Privacy policy")}</summary><p>${t("Files stay on your device unless you share them. Download hosts receive your IP and URL. Google AdMob may process IP, device, diagnostic and interaction data for non-personalized ads. Apple handles billing. FileWing checks subscription status on your device and does not receive payment details.")}</p>
      <a href="https://javidalishov700-blip.github.io/filemasternew/privacy.html" target="_blank" rel="noopener">FileWing</a> · <a href="https://policies.google.com/privacy" target="_blank" rel="noopener">Google</a> · <a href="https://www.apple.com/legal/privacy/" target="_blank" rel="noopener">Apple</a></details>`;
    box.querySelector(".medal").append(createElement(Crown));
    const status = box.querySelector('[role="status"]'),
      buy = box.querySelector("#buy");
    const yearly = box.querySelector("#yearly");
    let prices = {},
      pending = false;
    function buttons() {
      buy.disabled = pending || !prices.monthly;
      yearly.disabled = pending || !prices.yearly;
      for (const id of ["restore", "manage", "reward"])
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
        if (id === "reward") {
          status.textContent = t("Loading video…");
          const ok = await ads.reward(() => box.open && panel === box);
          status.textContent = ok
            ? ""
            : t("No reward this time. You can keep using all tools.");
          return;
        }
        if (id === "manage") await store.manage();
        if (id === "restore") await store.restore();
        let verified = false;
        if (id === "buy" || id === "yearly") {
          const { result } = await store.subscribe({
            plan: id === "yearly" ? "yearly" : "monthly",
          });
          if (result === "pending")
            status.textContent = t("Awaiting purchase approval.");
          if (result !== "verified") return;
          verified = true;
        }
        await refresh();
        if (verified && !active) {
          await new Promise((r) => setTimeout(r, 400));
          await refresh();
          if (!active) {
            active = true;
            render();
          }
        }
        if (active === null) status.textContent = t(unavailable);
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
        prices = offer.prices || {};
        if (!prices.monthly && !prices.yearly) throw Error();
        buy.hidden = !prices.monthly;
        yearly.hidden = !prices.yearly;
        buy.textContent =
          t("Subscribe") + " · " + prices.monthly + " / " + t("month");
        yearly.textContent =
          t("Subscribe") + " · " + prices.yearly + " / " + t("year");
        buttons();
      })
      .catch(() => {
        buy.textContent = t("Plans unavailable");
      });
  }
  void store.addListener("changed", refresh).catch(() => {});
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refresh();
  });
  setInterval(() => {
    if (!document.hidden && ads.pauseUntil() > Date.now()) render();
  }, 30000);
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
