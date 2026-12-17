"""Run against vite preview. Mock the Capacitor iOS bridge, never contact AdMob."""
from playwright.sync_api import sync_playwright
import plistlib
from pathlib import Path

info = plistlib.loads(Path("ios/App/App/Info.plist").read_bytes())
assert info["GADApplicationIdentifier"] == "ca-app-pub-4448830215845263~4155630055"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    p = browser.new_page(locale="tr", viewport={"width": 375, "height": 812})
    p.set_default_timeout(4000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.add_init_script("""
    window.CapacitorCustomPlatform = {name:"ios"};
    window.calls = [];
    window.Capacitor = {
      PluginHeaders: [{name:"FileWingPaper", methods:[{name:"printFile",rtype:"promise"}]},{name:"FileWingStore", methods:["status","offer","subscribe","restore","manage"].map(name=>({name,rtype:"promise"})).concat({name:"addListener",rtype:"callback"})},{name:"AdMob",methods:[
        "requestConsentInfo","showConsentForm","initialize","prepareRewardVideoAd","prepareInterstitial","showInterstitial",
        "showRewardVideoAd","showPrivacyOptionsForm","prepareBanner","showBanner","hideBanner","resumeBanner","removeBanner"
      ].map(name=>({name,rtype:"promise"})).concat({name:"addListener",rtype:"callback"})}],
      nativeCallback: (name,method,opts,cb)=>{if(name==="AdMob") window[opts.eventName]=cb; else window.onStatusChange=cb;return 1;},
      nativePromise: async (name, method, opts) => {
        if (name==="FileWingStore") {
          if(method==="status") return {active:localStorage.owned==="yes",testFlight:window.beta===true};
          if(method==="offer") return {prices:{monthly:"$4.99",yearly:"$29.99"}};
          if(method==="subscribe"){
            window.chosenPlan=opts.plan;
            if(window.response==="verified") localStorage.owned="yes";
            return {result:window.response};
          }
          if(method==="restore") localStorage.owned="yes";
          return;
        }
        calls.push(method);
        if(window.inject===method) throw Object.assign(Error("mock"),{code:window.errorCode});
        if(method==="initialize") window.initialization=opts;
        if(method==="prepareInterstitial" && window.hold) await new Promise(r=>window.releaseAd=r);
        if(method==="showInterstitial" && window.fail) throw Error("Failed to present");
        if(method==="prepareInterstitial") window.full = opts;
        if(method==="showRewardVideoAd" && window.rejectShow) throw Error("Unavailable");
        if(method==="showRewardVideoAd" && window.skip) {
          window.onRewardedVideoAdDismissed();
          throw Error("REWARDED_AD_CANCELLED");
        }
        if(method==="showRewardVideoAd") return {amount:1,type:"action"};
        if(method==="prepareRewardVideoAd" && window.offline) throw Error("offline");
        if(method==="showBanner") window.banner=opts;
        if(method==="requestConsentInfo") return {status:"REQUIRED",isConsentFormAvailable:true};
        if(method==="showConsentForm") return {canRequestAds:!window.revoked,privacyOptionsRequirementStatus:"REQUIRED"};
        if(method==="prepareRewardVideoAd") window.unit = opts;
        if(method==="showPrivacyOptionsForm") window.revoked=true;
      }
    };
    """)
    p.goto("http://localhost:4174",wait_until="networkidle")
    assert p.evaluate("calls")==[]
    def convert(ad=False):
        p.click('[data-id=doc]')
        p.set_input_files('input[type=file]', {"name":"hello.txt","mimeType":"text/plain","buffer":b"hi"})
        p.select_option('[name=to]',"docx")
        shown = p.evaluate("calls").count("showInterstitial")
        p.click('.primary')
        if ad:
            p.wait_for_function("n => calls.filter(c=>c==='showInterstitial').length === n", arg=shown+1)
            p.wait_for_timeout(100)
            assert not p.locator("dialog .success").count()
            p.evaluate("window.interstitialAdDismissed()")
        p.wait_for_selector("dialog .success")
        p.click("#close")
        p.wait_for_function("!document.querySelector('dialog .success')")
    convert()
    p.wait_for_selector("body.banner")
    assert p.evaluate("banner.adId") == "ca-app-pub-4448830215845263/4612080574"
    assert p.evaluate("full.adId") == "ca-app-pub-4448830215845263/7683811522"
    assert "showInterstitial" not in p.evaluate("calls")
    convert(True)  # 2
    p.evaluate("localStorage.lastAd='0'")
    convert()  # 3
    assert p.evaluate("calls").count("showInterstitial")==1
    convert(True)  # 4
    convert()
    convert()  # 6: cooldown
    assert p.evaluate("calls").count("showInterstitial")==2
    p.evaluate("localStorage.lastAd='0';localStorage.adCount='3'")
    convert()
    convert()  # 8: daily cap
    assert p.evaluate("calls").count("showInterstitial")==2
    p.evaluate("localStorage.adCount='2';window.fail=true")
    convert()  # 9: no catch-up ad
    assert p.evaluate("calls").count("showInterstitial")==2
    convert()  # 10: failed presentation still allows conversion
    assert p.evaluate("calls").count("showInterstitial")==3
    p.click('[data-tab="4"]')
    p.click('[data-job="note"]')
    p.fill('textarea[name=content]',"hello")
    p.click("#printText")
    p.wait_for_function("calls.includes('printFile')")
    assert p.evaluate("calls").count("showInterstitial")==3
    p.on("dialog",lambda d:d.accept())
    p.click("#close")
    p.click('[data-tab="0"]')
    p.click(".noAds")
    p.wait_for_selector("#buy:enabled")
    assert "$4.99 / ay" in p.inner_text("#buy")
    assert "$29.99 / yıl" in p.inner_text("#yearly")
    for value in ["cancelled","pending"]:
        p.evaluate(f"window.response='{value}'")
        p.click("#buy")
        assert p.is_visible("#buy") and p.evaluate("window.chosenPlan")=="monthly"
    p.evaluate("window.offline=true")
    p.click("#reward")
    p.wait_for_selector("#reward:enabled")
    assert not p.evaluate("localStorage.adBreakUntil")
    p.evaluate("window.offline=false;window.skip=true")
    p.click("#reward")
    p.wait_for_selector("#reward:enabled")
    assert not p.evaluate("localStorage.adBreakUntil")
    p.evaluate("window.skip=false")
    p.click("#reward")
    p.wait_for_function("calls.filter(c=>c==='showRewardVideoAd').length===2")
    assert p.evaluate("unit.adId") == "ca-app-pub-4448830215845263/9551426969"
    p.evaluate("window.onRewardedVideoAdDismissed()")
    p.wait_for_selector("#remaining")
    assert p.evaluate("localStorage.adBreakUntil-Date.now()>1790000")
    p.reload(wait_until="networkidle")
    convert()
    assert p.evaluate("calls")==[]
    p.evaluate("localStorage.removeItem('adBreakUntil')")
    p.reload(wait_until="networkidle")
    p.click('[data-tab="3"]')
    p.click('#adPrivacy')
    p.wait_for_function("window.revoked")
    assert p.evaluate("calls")[-1]=="showConsentForm"
    print("First run, cooldown, daily cap, failure fallback, print, video break and consent passed")

    p.evaluate("localStorage.removeItem('owned')")
    p.reload(wait_until="networkidle")
    p.click(".noAds")
    p.evaluate("window.response='verified'")
    p.click("#yearly")
    p.wait_for_selector("#manage")
    assert p.evaluate("window.chosenPlan")=="yearly"
    assert "removeBanner" in p.evaluate("calls")
    p.click("#dismiss")
    p.reload(wait_until="networkidle")
    p.click('[data-id=doc]')
    p.set_input_files('input[type=file]', {"name":"premium.txt","mimeType":"text/plain","buffer":b"hello"})
    p.select_option('[name=to]',"docx")
    p.click('.primary')
    p.wait_for_selector("dialog .success")
    p.click("#close")
    assert p.evaluate("calls")==[]
    p.click('[data-tab="3"]')
    assert not p.is_visible("#testAd")
    p.evaluate("localStorage.removeItem('owned')")
    p.reload(wait_until="networkidle")
    p.click(".noAds")
    p.click("#restore")
    p.wait_for_selector("#manage")
    assert p.evaluate("calls").pop()=="removeBanner"
    print("Yearly purchase, cancellation, pending, restart and restore passed")
    p.click("#dismiss")
    p.evaluate("localStorage.removeItem('owned'); window.onStatusChange()")
    p.wait_for_selector("body.banner")
    p.evaluate("localStorage.owned='yes'; window.onStatusChange()")
    p.wait_for_selector("body.banner", state="detached")
    assert not errors, errors
    print("StoreKit entitlement changes passed")

    # Same subscriber in a TestFlight installation. No live ad traffic.
    p.add_init_script("window.beta=true")
    p.reload(wait_until="networkidle")
    p.click('[data-tab="3"]')
    p.check('#testAd')
    assert p.evaluate('calls') == []
    def preview(kind):
        p.click('[data-preview-ad="'+kind+'"]')
    for method,code,expected in [
        ("requestConsentInfo","UNIMPLEMENTED","BRIDGE"),
        ("requestConsentInfo","","UMP"),
        ("showConsentForm","","FORM"),
        ("initialize","","SDK"),
        ("prepareBanner","2","LOAD 2"),
        ("showBanner","","SHOW"),
    ]:
        p.evaluate("([m,c])=>{window.inject=m;window.errorCode=c}",[method,code])
        preview("banner")
        p.wait_for_selector('[data-preview-ad=banner]:enabled')
        assert f'[{expected}]' in p.inner_text('.ad-preview small')
    p.evaluate("window.inject=null;calls.length=0")
    preview("banner")
    p.wait_for_selector('body.banner')
    assert p.evaluate('initialization.initializeForTesting')
    assert p.evaluate('banner.adId')=='ca-app-pub-3940256099942544/6300978111'
    preview('interstitial')
    p.wait_for_function("calls.includes('showInterstitial')")
    assert p.evaluate('full.adId')=='ca-app-pub-3940256099942544/4411468910'
    p.evaluate("window.interstitialAdDismissed()")
    old = p.evaluate("[localStorage.adBreakUntil,localStorage.adCount,localStorage.lastAd]")
    preview('rewarded')
    p.wait_for_function("calls.includes('showRewardVideoAd')")
    assert p.evaluate('unit.adId')=='ca-app-pub-3940256099942544/1712485313'
    p.evaluate("window.onRewardedVideoAdDismissed()")
    p.wait_for_selector('[data-preview-ad=rewarded]:enabled')
    assert old == p.evaluate("[localStorage.adBreakUntil,localStorage.adCount,localStorage.lastAd]")
    p.uncheck('#testAd')
    p.wait_for_selector('body.banner', state='detached')
    assert p.evaluate("calls.at(-1)")=="removeBanner"
    p.check('#testAd')
    p.evaluate("window.hold=true")
    preview("interstitial")
    p.wait_for_function("!!window.releaseAd")
    p.click('[data-tab="0"]')
    p.evaluate("window.releaseAd()")
    p.wait_for_timeout(100)
    assert p.evaluate("calls").count("showInterstitial")==1
    p.click('.noAds')
    p.wait_for_selector('#manage')
    p.click('#dismiss')
    p.click('[data-tab="3"]')
    assert not p.is_checked('#testAd')
    p.evaluate("window.revoked=true")
    p.check('#testAd')
    preview('banner')
    p.wait_for_selector('[data-preview-ad=banner]:enabled')
    assert "[CONSENT]" in p.inner_text(".ad-preview small")
    assert p.evaluate("calls").count('showBanner')==1
    assert not errors, errors
    print("Subscriber TestFlight previews, consent, exit and reward isolation passed")

    p.evaluate("localStorage.removeItem('owned');localStorage.removeItem('adBreakUntil')")
    p.reload(wait_until="networkidle")
    p.wait_for_selector("body.banner")
    assert p.evaluate('banner.adId')=='ca-app-pub-3940256099942544/6300978111'
    assert p.evaluate('full.adId')=='ca-app-pub-3940256099942544/4411468910'
    assert not errors, errors
    print("TestFlight automatic ads also use sample IDs")
