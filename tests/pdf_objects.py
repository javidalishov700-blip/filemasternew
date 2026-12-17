import fitz
from playwright.sync_api import sync_playwright
from pathlib import Path
from tempfile import TemporaryDirectory
from PIL import Image

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root=Path(tmp)
    source=root/'source.pdf'
    red=root/'red.png'
    blue=root/'blue.jpg'
    Image.new('RGB',(100,100),'red').save(red)
    Image.new('RGB',(100,100),'blue').save(blue)
    with fitz.open() as doc:
        page=doc.new_page(width=500,height=650)
        page.insert_text((35,62),'Original text',fontsize=20)
        page.insert_text((35,120),'Keep me',fontsize=14)
        page.insert_image(fitz.Rect(45,200,145,300),filename=str(red))
        doc.save(source)
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True,locale='tr')
    p.set_default_timeout(9000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:print(m.type,m.text[:140]) if m.type in ['warning','error'] else None)
    p.goto('http://localhost:4174')
    p.click('[data-id=edit]')
    p.set_input_files('[type=file]',source)
    p.wait_for_selector('#objects')
    print(p.locator('#objects option').all_text_contents(),flush=True)
    layer=p.locator('.paper canvas').last
    p.select_option('#objects','0')
    assert p.input_value('#caption')=='Original text'
    p.fill('#caption','Yeni başlık')
    p.click('#undo')
    assert 'Original text' in p.inner_text('#objects')
    p.click('#redo')
    p.select_option('#objects','2')
    with p.expect_file_chooser() as pick:p.click('#replace')
    pick.value.set_files(blue)
    p.wait_for_timeout(350)
    p.select_option('#mode','text')
    p.fill('#caption','First line\nSecond line')
    p.select_option('#align','center')
    layer.click(position={'x':60,'y':300})
    p.click('.primary')
    p.wait_for_selector('dialog [data-save],#error:not(:empty)')
    assert not p.locator('#error').count(),p.inner_text('#error')
    with p.expect_download() as download:p.click('dialog [data-save]')
    with fitz.open(download.value.path(),filetype='pdf') as doc:
        text=doc[0].get_text()
        print(text,flush=True)
        assert 'Original' not in text and all(s in text for s in ['Yeni başlık','Keep me','First line','Second line'])
        pixel=doc[0].get_pixmap().pixel(90,255)
        assert pixel[2]>200 and pixel[0]<40,pixel
    p.click('#close')
    p.wait_for_timeout(100)
    p.click('[data-id=edit]')
    p.set_input_files('[type=file]',source)
    p.select_option('#objects','2')
    p.locator('#widthBox input').fill('30')
    layer.scroll_into_view_if_needed()
    box=layer.bounding_box()
    def at(x,y):
        return box['x']+box['width']*x/500,box['y']+box['height']*y/650
    p.mouse.move(*at(100,250))
    p.mouse.down()
    p.mouse.move(*at(220,250),steps=8)
    p.mouse.up()
    p.select_option('#objects','0')
    p.click('#deleteObject')
    p.click('.primary')
    with p.expect_download() as dl:p.click('dialog [data-save]')
    with fitz.open(dl.value.path(),filetype='pdf') as doc:
        page=doc[0]
        assert 'Original' not in page.get_text()
        pix=page.get_pixmap()
        assert pix.pixel(90,250)[1]>200
        assert pix.pixel(240,250)[0]>200 and pix.pixel(240,250)[1]<30
    p.click('#close')
    p.wait_for_timeout(100)
    p.click('[data-id=link]')
    p.fill('[type=url]','https://youtu.be/example')
    assert p.is_visible('#studio') and not p.is_visible('.primary')
    p.fill('[type=url]','https://example.org/test.mp4')
    assert not p.is_visible('#studio') and p.is_visible('.primary')
    p.click('#close')
    p.wait_for_timeout(100)
    p.touchscreen.tap(100,90)
    p.touchscreen.tap(100,90)
    p.wait_for_timeout(350)
    assert p.evaluate("window.visualViewport.scale") == 1
    assert not errors,errors
    print('Object editing, link handling and touch checks passed')
