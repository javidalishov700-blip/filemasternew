"""Capture localized UI previews with a simulated iOS bridge."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import fitz
from playwright.sync_api import sync_playwright

with sync_playwright() as pw, TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    source = Path(tmp) / "Studio.pdf"
    with fitz.open() as doc:
        pg = doc.new_page(width=420, height=540)
        pg.draw_rect((0,0,420,145),color=None,fill=(.91,.89,1))
        pg.insert_text((26,40),"STUDIO   /   08",fontsize=13,color=(.33,.2,.76))
        pg.insert_text((26,100),"Open Studio",fontsize=38,fontname="hebo")
        for i, line in enumerate(["10:00    /    Florence","12:30    /    Roma","15:00    /    Milano"]):
            pg.insert_text((26,205+i*60),line,fontsize=21)
        doc.save(source)
    for lang in ["en","tr","ru"]:
        tablet = "--ipad" in sys.argv
        width,height,scale = (1032,1376,2) if tablet else (440,956,3)
        page = browser.new_page(locale=lang,viewport={"width":width,"height":height},device_scale_factor=scale)
        page.add_init_script("""
          window.CapacitorCustomPlatform={name:"ios"};
          window.Capacitor={
            PluginHeaders:[{name:"FileWingStore",methods:["status","offer"].map(name=>({name,rtype:"promise"})).concat({name:"addListener",rtype:"callback"})}],
            nativeCallback:()=>1,
            nativePromise:async (_,method)=>method==="status"?{active:false}:{prices:{monthly:"$4.99",yearly:"$29.99"}}
          };
        """)
        page.goto("http://localhost:4174",wait_until="networkidle")
        page.click("#gotIt")
        def capture(name):
            page.wait_for_timeout(300)
            assert page.evaluate("document.body.scrollWidth<=innerWidth")
            prefix = "ipad-" if tablet else ""
            page.screenshot(path=f"docs/screens/{lang}/{prefix}{name}.png")
        capture("01-home")
        page.click(".noAds")
        page.wait_for_selector("#yearly:enabled")
        if lang=="tr" and not tablet:
            page.wait_for_timeout(300)
            page.screenshot(path="docs/no-ads-tr.png",scale="css")
        page.click("#dismiss")
        page.click("[data-id=edit]")
        page.set_input_files("input[type=file]",source)
        page.wait_for_selector("#objects")
        capture("02-editor")
        page.click("#close")
        page.click('[data-tab="4"]')
        capture("03-print")
        page.close()
