from playwright.sync_api import sync_playwright
import fitz
from pathlib import Path
from tempfile import TemporaryDirectory
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    def export(p):
        p.click('.primary')
        with p.expect_download() as dl:
            p.click('dialog [data-save]')
        data=Path(dl.value.path()).read_bytes()
        p.click('#close')
        p.wait_for_timeout(100)
        return data
    for locale,expected in [('en-US','Edit PDF'),('tr-TR','PDF düzenle'),('de-DE','Edit PDF'),('ru-RU','Редактор PDF')]:
        p=browser.new_page(locale=locale,viewport={'width':375,'height':830})
        p.set_default_timeout(7000)
        p.on('pageerror',lambda e:print('JS',e))
        p.goto('http://localhost:4174',wait_until='networkidle')
        assert p.inner_text('[data-id=edit] strong')==expected
        assert p.evaluate("document.body.scrollWidth <= innerWidth")
        p.screenshot(path=str(Path(tmp)/(locale+'.png')))
        print(locale,expected,flush=True)
    p.click('[data-id=qr]')
    p.fill('textarea','https://example.org')
    assert export(p).startswith(b'\x89PNG')
    p.click('[data-id=new]')
    p.fill('textarea','Привет İstanbul')
    pdf=export(p)
    with fitz.open(stream=pdf,filetype='pdf') as doc:
        assert 'Привет' in doc[0].get_text()
    p.click('[data-tab="2"]')
    p.locator('[data-reuse]').first.click()
    p.click('[data-use=edit]')
    canvas=p.locator('.paper canvas').last
    canvas.wait_for()
    p.select_option('#mode','text')
    p.fill('#caption','Test')
    canvas.click(position={'x':60,'y':100})
    p.select_option('#mode','highlight')
    canvas.click(position={'x':60,'y':140})
    p.click('#undo')
    p.select_option('#mode','sign')
    canvas.scroll_into_view_if_needed()
    box=canvas.bounding_box()
    p.mouse.move(box['x']+45,box['y']+180)
    p.mouse.down()
    p.mouse.move(box['x']+120,box['y']+200,steps=10)
    p.mouse.up()
    with fitz.open(stream=export(p),filetype='pdf') as doc:
        assert 'Привет' in doc[0].get_text()
        pix=doc[0].get_pixmap()
        for y in (100,180):
            area=fitz.Rect(50,y*pix.height/box['height']-40,350,y*pix.height/box['height']+50)
            assert min(doc[0].get_pixmap(clip=area).samples)<140
    p.click('[data-tab="3"]')
    with p.expect_navigation():
        p.select_option('#language','tr')
    assert p.inner_text('[data-id=edit] strong')=='PDF düzenle'
    print('features passed')
