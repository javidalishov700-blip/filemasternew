// FileWing iOS production ad units.
const rewardUnit = "ca-app-pub-4448830215845263/9551426969";
const interstitialUnit = "ca-app-pub-4448830215845263/7683811522";
// Google iOS sample units. The plugin's isTesting override uses a different interstitial ID.
const samples = {
  banner: "ca-app-pub-3940256099942544/6300978111",
  interstitial: "ca-app-pub-3940256099942544/4411468910",
  rewarded: "ca-app-pub-3940256099942544/1712485313",
};
// Bound network loads only. Never time out a consent decision or award a video early.
async function loadWithDeadline(request) {
  let timer;
  try {
    return await Promise.race([
      request,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error("Ad load timed out")), 12000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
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
    requestingReward = false,
    finishAd = null,
    started = null,
    rewardReady = null,
    rewardLoading = null,
    subscriber = null,
    expirationTimer,
    notify = () => {},
    changing = false;

  let enabled = false,
    wantsBanner = false,
    banner = "none",
    generation = 0;
  let testFlight = false, testing = false, previewBusy = false;
  const sampleAds = () => testFlight || import.meta.env.DEV;
  const canRequest = () => enabled || testing;
  const options = {
    get adId() { return sampleAds() ? samples.banner : "ca-app-pub-4448830215845263/4612080574"; },
    adSize: "BANNER",
    position: "BOTTOM_CENTER",
    npa: true,
  };
  // Storage failures must not stop exports or discard earned time in this session.
  const cache = new Map();
  function read(key) {
    if (cache.has(key)) return cache.get(key);
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function write(key, value) {
    try {
      localStorage.setItem(key, String(value));
      cache.delete(key);
    } catch {
      cache.set(key, String(value));
    }
  }
  const pauseUntil = () => Number(read("adBreakUntil")) || 0;
  function syncAccess() {
    clearTimeout(expirationTimer);
    const left = pauseUntil() - now();
    if (left > 0)
      expirationTimer = setTimeout(
        () => {
          syncAccess();
          notify();
        },
        Math.min(left + 50, 1800050),
      );
    const next = subscriber === false && left <= 0;
    if (enabled === next) return;
    enabled = next;
    if (enabled && read("firstOutput")) void preload();
    if (!enabled) {
      remove();
      readyAt = rewardReady = null;
      completed = 0;
      allowed = false;
    }
  }
  function remove() {
    generation++;
    if (banner !== "none") void sdk.removeBanner().catch(() => {});
    banner = "none";
    document.body.classList.remove("banner");
  }
  async function updateBanner() {
    if (
      testing ||
      !read("firstOutput") ||
      !enabled ||
      !initialized ||
      !allowed ||
      changing
    )
      return;
    const token = generation;
    try {
      if (wantsBanner && idle() && banner === "none") {
        banner = "loading";
        await loadWithDeadline(sdk.prepareBanner(options));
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

  async function setup(requested, stage) {
    if (!allowed) {
      const token = generation;
      stage?.("UMP");
      let info = await loadWithDeadline(sdk.requestConsentInfo({}));
      if (!canRequest() || changing || token !== generation) return false;
      privacyChanged(info.privacyOptionsRequirementStatus === "REQUIRED");
      if (info.status === "REQUIRED") {
        stage?.("FORM");
        if (!info.isConsentFormAvailable || (!idle() && !requested)) return false;
        info = await sdk.showConsentForm();
      }
      if (!canRequest() || changing || token !== generation) return false;
      privacyChanged(info.privacyOptionsRequirementStatus === "REQUIRED");
      allowed = info.canRequestAds === true;
      if (!allowed) { stage?.("CONSENT"); return false; }
    }
    if (!initialized) {
      stage?.("SDK");
      await sdk.initialize(
        sampleAds() ? { initializeForTesting: true } : undefined,
      );
      for (const event of [
        "interstitialAdDismissed",
        "onRewardedVideoAdDismissed",
      ])
        await sdk.addListener(event, () => finishAd?.(true));
      for (const event of [
        "interstitialAdFailedToShow",
        "onRewardedVideoAdFailedToShow",
      ])
        await sdk.addListener(event, () => finishAd?.(false));
      await sdk.addListener("interstitialAdShowed", () => started?.());
      initialized = true;
    }
    return canRequest() && !changing && allowed;
  }
  let starting;
  function start(requested = false) {
    return (starting ??= setup(requested)
      .catch(() => false)
      .finally(() => {
        starting = null;
      }));
  }
  function preload() {
    if (testing || !enabled || changing) return Promise.resolve(false);
    if (loading) return loading;
    if (readyAt !== null && now() - readyAt < 50 * 60_000)
      return Promise.resolve(true);
    readyAt = null;
    loading = (async () => {
      if (!(await start()) || testing) return false;
      void updateBanner();
      const token = generation;
      await loadWithDeadline(sdk.prepareInterstitial({ adId: sampleAds() ? samples.interstitial : interstitialUnit, npa: true }));
      if (!enabled || changing || !allowed || token !== generation) return false;
      readyAt = now();
      return true;
    })()
      .catch(() => false)
      .finally(() => {
        loading = null;
      });
    return loading;
  }

  async function present(rewarded, preview = false) {
    if (!canRequest() || document.hidden || changing || !allowed || finishAd)
      return false;
    let timer;
    const closed = new Promise((resolve) => {
      finishAd = resolve;
    });
    const timeout = new Promise((resolve) => {
      started = () => {
        clearTimeout(timer);
        timer = setTimeout(() => resolve(false), 120000);
      };
      if (rewarded) started();
      else timer = setTimeout(() => resolve(false), 3000);
    });
    try {
      const result = rewarded
        ? sdk.showRewardVideoAd().then((r) => r?.amount > 0)
        : sdk.showInterstitial().then(() => true);
      return await Promise.race([
        Promise.all([result, closed]).then(
          ([ok, dismissed]) => ok && dismissed,
        ),
        timeout,
      ]);
    } catch (error) {
      if (preview) throw error;
      return false;
    } finally {
      clearTimeout(timer);
      started = finishAd = null;
    }
  }
  function slot(tool) {
    if (
      !enabled ||
      testing ||
      !conversions.has(tool) ||
      changing ||
      document.hidden ||
      (completed + 1) % 2 !== 0
    )
      return null;
    const time = now();
    const day = new Date(time).toDateString();
    const today = read("adDay") === day ? Number(read("adCount")) || 0 : 0;
    if (today >= 3 || time - Number(read("lastAd") || 0) < 180000) return null;
    return { day, today };
  }
  return {
    distribution(isBeta) {
      // Distribution is fixed for the lifetime of this installation's web view.
      if (isBeta && !testFlight) {
        testFlight = true;
        document.dispatchEvent(new Event("filewing-testflight"));
      }
    },
    get testFlight() { return testFlight; },
    testMode(on) {
      if (!testFlight || (on && (finishAd || changing || requestingReward || previewBusy))) return false;
      if (testing === on) return true;
      testing = on;
      remove();
      readyAt = rewardReady = null;
      if (!on && !enabled) allowed = false;
      return true;
    },
    async preview(kind) {
      if (!testing || !testFlight || !Object.hasOwn(samples, kind) ||
          previewBusy || finishAd || changing || !idle()) return "BUSY";
      let phase = "BUSY";
      previewBusy = true;
      const token = generation;
      const current = () => testing && token === generation && idle();
      try {
        await Promise.allSettled([starting, loading, rewardLoading]);
        if (!current()) return "BUSY";
        // Keep the failing stage instead of discarding native errors in start().
        if (!(await setup(true, name => { phase = name; }))) return phase;
        if (!current()) return "BUSY";
        phase = "LOAD";
        const sample = { adId: samples[kind], npa: true };
        if (kind === "banner") {
          if (banner === "shown") return true;
          banner = "loading";
          await loadWithDeadline(sdk.prepareBanner(options));
          if (!current()) return "BUSY";
          phase = "SHOW";
          await sdk.showBanner(options);
          if (!current()) return "BUSY";
          banner = "shown";
          document.body.classList.add("banner");
          return true;
        }
        const rewarded = kind === "rewarded";
        await loadWithDeadline(rewarded
          ? sdk.prepareRewardVideoAd(sample)
          : sdk.prepareInterstitial(sample));
        // Manual previews never award time or update conversion / impression counters.
        if (!current()) return "BUSY";
        phase = "SHOW";
        return await present(rewarded, true) || phase;
      } catch (error) {
        if (error?.code === "UNIMPLEMENTED" || /not implemented/i.test(error?.message)) return "BRIDGE";
        if (error?.code === "REWARDED_AD_CANCELLED") return "SKIP";
        if (error?.message === "Ad load timed out") return phase + " TIMEOUT";
        const code = String(error?.code ?? "");
        return /^-?\d{1,6}$/.test(code) ? phase + " " + code : phase;
      } finally {
        if (kind === "banner" && banner === "loading" && token === generation) remove();
        previewBusy = false;
      }
    },
    mayShow(tool) {
      return !!slot(tool);
    },
    subscription(value) {
      subscriber = value;
      syncAccess();
    },
    pauseUntil,
    onChange(fn) {
      notify = fn;
    },
    async reward(stillHere) {
      if (testing || !enabled || changing || finishAd || requestingReward) return false;
      requestingReward = true;
      try {
        if (!(await start(true)) || !stillHere()) return false;
        if (!rewardReady || now() - rewardReady >= 50 * 60000) {
          const token = generation;
          rewardLoading = loadWithDeadline(sdk.prepareRewardVideoAd({
            adId: sampleAds() ? samples.rewarded : rewardUnit,
            npa: true,
          }));
          await rewardLoading;
          if (token !== generation || !enabled || !allowed) return false;
          rewardReady = now();
        }
        if (!stillHere()) return false;
        rewardReady = null;
        if (!(await present(true))) return false;
        write("adBreakUntil", String(now() + 30 * 60000));
        syncAccess();
        notify();
        return true;
      } catch {
        return false;
      } finally {
        rewardLoading = null;
        requestingReward = false;
      }
    },
    banner(visible) {
      if (visible && !wantsBanner && read("firstOutput") && !allowed && enabled)
        void preload();
      wantsBanner = visible;
      void updateBanner();
    },
    async privacy() {
      if (testing || changing || !idle()) return false;
      changing = true;
      remove();
      try {
        await Promise.allSettled([starting, loading, rewardLoading]);
        remove();
        rewardReady = null;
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
    completed(tool) {
      write("firstOutput", "1");
      if (enabled && conversions.has(tool)) completed++;
    },
    async before(tool) {
      const opportunity = slot(tool);
      if (!opportunity) return;
      const { day, today } = opportunity;
      if (readyAt === null || now() - readyAt >= 50 * 60000) {
        void preload();
        return;
      }
      readyAt = null;
      if (await present(false)) {
        write("lastAd", String(now()));
        write("adDay", day);
        write("adCount", String(today + 1));
      }
      void preload();
    },
  };
}
