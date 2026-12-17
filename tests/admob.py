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
    p.on("pageerror", lambda e: print(e))
    p.add_init_script("""
    window.CapacitorCustomPlatform = {name:"ios"};
    window.calls = [];
    window.Capacitor = {
      PluginHeaders: [{name:"AdMob",methods:[
        "requestConsentInfo","showConsentForm","initialize","prepareInterstitial",
        "showInterstitial","showPrivacyOptionsForm"
      ].map(name=>({name,rtype:"promise"}))}],
      nativePromise: async (name, method, opts) => {
        calls.push(method);
        if(method==="requestConsentInfo") return {status:"REQUIRED",isConsentFormAvailable:true};
        if(method==="showConsentForm") return {canRequestAds:!window.revoked,privacyOptionsRequirementStatus:"REQUIRED"};
        if(method==="prepareInterstitial") window.unit = opts;
        if(method==="showPrivacyOptionsForm") window.revoked=true;
      }
    };
    """)
    p.goto("http://localhost:4174",wait_until="networkidle")
    assert p.evaluate("calls") == ["requestConsentInfo","showConsentForm","initialize","prepareInterstitial"], p.evaluate("calls")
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
