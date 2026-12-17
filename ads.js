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

  function preload() {
    if (loading) return loading;
    if (readyAt !== null && now() - readyAt < 50 * 60_000)
      return Promise.resolve(true);
    readyAt = null;
    loading = (async () => {
      let info = await sdk.requestConsentInfo();
      if (info.status === "REQUIRED" && info.isConsentFormAvailable && idle()) {
        info = await sdk.showConsentForm();
      }
      privacyChanged(info.privacyOptionsRequirementStatus === "REQUIRED");
      allowed = info.canRequestAds === true;
      if (!allowed) return false;
      if (!initialized) {
        await sdk.initialize();
        initialized = true;
      }
      await sdk.prepareInterstitial({ adId: testUnit, npa: true });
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
    if (!idle() || changing || !allowed || readyAt === null) return false;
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
    preload,
    async preview(stillHere = () => true) {
      return !changing && (await preload()) && stillHere() && present();
    },
    async privacy() {
      if (changing || !idle()) return false;
      changing = true;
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
      }
    },
    closed(tool) {
      if (!conversions.has(tool) || changing || !idle()) return;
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
