// Google iOS demo unit. The plugin's isTesting override uses an Android ID.
export const testUnit = "ca-app-pub-3940256099942544/4411468910";
const conversions = new Set([
  "read",
  "image",
  "merge",
  "doc",
  "sound",
  "photos",
  "table",
  "compress",
  "zip",
  "unzip",
  "raster",
  "video",
]);

export function createAds(sdk, idle, privacyChanged, now = Date.now) {
  let initialized = false,
    allowed = false,
    loading = null,
    readyAt = null;
  let completed = 0,
    lastShown = -Infinity,
    changing = false;

  let enabled = false,
    wantsBanner = false,
    banner = "none",
    generation = 0;
  const options = {
    adId: "ca-app-pub-3940256099942544/2934735716",
    adSize: "BANNER",
    position: "BOTTOM_CENTER",
    npa: true,
  };
  function remove() {
    generation++;
    if (banner !== "none") void sdk.removeBanner().catch(() => {});
    banner = "none";
    document.body.classList.remove("banner");
  }
  async function updateBanner() {
    if (!enabled || !initialized || !allowed || changing) return;
    const token = generation;
    try {
      if (wantsBanner && idle() && banner === "none") {
        banner = "loading";
        await sdk.prepareBanner(options);
        if (token !== generation) return;
        banner = "prepared";
      }
      const visible = wantsBanner && idle();
      if (visible && (banner === "prepared" || banner === "hidden")) {
        const prepared = banner === "prepared";
        banner = "shown";
        document.body.classList.add("banner");
        if (prepared) await sdk.showBanner(options);
        else await sdk.resumeBanner();
      } else if (!visible && banner === "shown") {
        banner = "hidden";
        document.body.classList.remove("banner");
        await sdk.hideBanner();
      }
    } catch {
      if (token === generation) remove();
    }
  }

  function preload() {
    if (!enabled || changing) return Promise.resolve(false);
    if (loading) return loading;
    if (readyAt !== null && now() - readyAt < 50 * 60_000)
      return Promise.resolve(true);
    readyAt = null;
    loading = (async () => {
      let info = await sdk.requestConsentInfo();
      if (!enabled || changing) return false;
      if (info.status === "REQUIRED" && info.isConsentFormAvailable && idle()) {
        info = await sdk.showConsentForm();
      }
      privacyChanged(info.privacyOptionsRequirementStatus === "REQUIRED");
      allowed = info.canRequestAds === true;
      if (!allowed || !enabled || changing) {
        remove();
        return false;
      }
      if (!initialized) {
        await sdk.initialize();
        initialized = true;
      }
      if (!enabled || changing) return false;
      void updateBanner();
      await sdk.prepareInterstitial({ adId: testUnit, npa: true });
      if (!enabled || changing) return false;
      readyAt = now();
      return true;
    })()
      .catch(() => false)
      .finally(() => {
        loading = null;
      });
    return loading;
  }

  async function present() {
    if (!enabled || !idle() || changing || !allowed || readyAt === null)
      return false;
    readyAt = null;
    try {
      await sdk.showInterstitial();
      lastShown = now();
      completed = 0;
      return true;
    } catch {
      return false;
    }
  }

  return {
    enable(value) {
      if (enabled === value) return;
      enabled = value;
      if (value) void preload();
      else {
        remove();
        allowed = false;
        readyAt = null;
        completed = 0;
      }
    },
    banner(visible) {
      wantsBanner = visible;
      void updateBanner();
    },
    async preview(stillHere = () => true) {
      return !changing && (await preload()) && stillHere() && present();
    },
    async privacy() {
      if (changing || !idle()) return false;
      changing = true;
      remove();
      try {
        await loading;
        allowed = false;
        readyAt = null;
        await sdk.showPrivacyOptionsForm();
        return true;
      } catch {
        return false;
      } finally {
        changing = false;
        void preload();
      }
    },
    closed(tool) {
      if (!enabled || !conversions.has(tool) || changing || !idle()) return;
      completed++;
      if (
        completed >= 3 &&
        now() - lastShown >= 180_000 &&
        readyAt !== null &&
        now() - readyAt < 50 * 60_000
      ) {
        void present();
      } else if (completed >= 2) {
        // If the break is missed, never interrupt the next operation.
        void preload();
      }
    },
  };
}
