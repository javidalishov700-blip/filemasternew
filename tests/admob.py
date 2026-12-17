"""Run against vite preview. Mock the Capacitor iOS bridge, never contact AdMob."""
from playwright.sync_api import sync_playwright
import plistlib
from pathlib import Path

info = plistlib.loads(Path("ios/App/App/Info.plist").read_bytes())
assert info["GADApplicationIdentifier"] == "ca-app-pub-3940256099942544~1458002511"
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
      PluginHeaders: [{name:"FileWingStore", methods:["status","offer","subscribe","restore","manage"].map(name=>({name,rtype:"promise"})).concat({name:"addListener",rtype:"callback"})},{name:"AdMob",methods:[
        "requestConsentInfo","showConsentForm","initialize","prepareInterstitial",
        "showInterstitial","showPrivacyOptionsForm","prepareBanner","showBanner","hideBanner","resumeBanner","removeBanner"
      ].map(name=>({name,rtype:"promise"}))}],
      nativeCallback: (name,method,opts,cb)=>{window.onStatusChange=cb;return 1;},
      nativePromise: async (name, method, opts) => {
        if (name==="FileWingStore") {
          if(method==="status") return {active:localStorage.owned==="yes"};
          if(method==="offer") return {price:"$6.99"};
          if(method==="subscribe"){
            if(window.response==="verified") localStorage.owned="yes";
            return {result:window.response};
          }
          if(method==="restore") localStorage.owned="yes";
          return;
        }
        calls.push(method);
        if(method==="showBanner") window.banner=opts;
        if(method==="requestConsentInfo") return {status:"REQUIRED",isConsentFormAvailable:true};
        if(method==="showConsentForm") return {canRequestAds:!window.revoked,privacyOptionsRequirementStatus:"REQUIRED"};
        if(method==="prepareInterstitial") window.unit = opts;
        if(method==="showPrivacyOptionsForm") window.revoked=true;
      }
    };
    """)
    p.goto("http://localhost:4174",wait_until="networkidle")
    assert p.evaluate("calls") == ["requestConsentInfo","showConsentForm","initialize","prepareBanner","prepareInterstitial","showBanner"], p.evaluate("calls")
    assert p.evaluate("banner.adId") == "ca-app-pub-3940256099942544/2934735716"
    assert p.locator("body.banner").count()
    p.click(".noAds")
    p.wait_for_selector("#buy:enabled")
    assert "$6.99 / ay" in p.inner_text("#buy")
    assert p.evaluate("calls").pop()=="hideBanner"
    for value in ["cancelled","pending"]:
        p.evaluate(f"window.response='{value}'")
        p.click("#buy")
        assert p.is_visible("#buy")
    p.click("#dismiss")
    p.wait_for_selector("body.banner")
    assert p.evaluate("unit") == {"adId":"ca-app-pub-3940256099942544/4411468910","npa":True}
    for i in range(6):
        p.click('[data-id=doc]')
        p.set_input_files('input[type=file]', {"name":"hello.txt","mimeType":"text/plain","buffer":b"hi"})
        p.select_option('[name=to]',"docx")
        p.click('.primary')
        p.wait_for_selector("dialog .success")
        assert p.evaluate("calls").count("showInterstitial") == int(i >= 3)
        p.click("#close")
        p.wait_for_function("!document.querySelector('dialog .success')")
    assert p.evaluate("calls").count("showInterstitial") == 1
    p.click('[data-tab="3"]')
    p.click('#testAd')
    assert p.evaluate("calls").count("showInterstitial") == 2
    p.click('#adPrivacy')
    p.click('#testAd')
    assert p.evaluate("calls")[-1] == "showConsentForm"
    assert p.evaluate("calls").count("showInterstitial") == 2
    print("AdMob demo IDs, consent, conversion timing, cooldown and settings passed")

    p.evaluate("localStorage.removeItem('owned')")
    p.reload(wait_until="networkidle")
    p.click(".noAds")
    p.evaluate("window.response='verified'")
    p.click("#buy")
    p.wait_for_selector("#manage")
    assert "removeBanner" in p.evaluate("calls")
    p.click("#dismiss")
    p.reload(wait_until="networkidle")
    assert p.evaluate("calls")==[]
    p.click('[data-tab="3"]')
    assert not p.is_visible("#testAd")
    p.evaluate("localStorage.removeItem('owned')")
    p.reload(wait_until="networkidle")
    p.click(".noAds")
    p.click("#restore")
    p.wait_for_selector("#manage")
    assert p.evaluate("calls").pop()=="removeBanner"
    print("Monthly purchase, cancellation, pending, restart and restore passed")
    p.click("#dismiss")
    p.evaluate("localStorage.removeItem('owned'); window.onStatusChange()")
    p.wait_for_selector("body.banner")
    p.evaluate("localStorage.owned='yes'; window.onStatusChange()")
    p.wait_for_selector("body.banner", state="detached")
    assert not errors, errors
    print("StoreKit entitlement changes passed")
