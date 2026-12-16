from playwright.sync_api import sync_playwright
from pathlib import Path
import tempfile, zipfile, wave
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    root=Path(tmp)
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':390,'height':844})
    p.on('pageerror',lambda e:print('JS',e))
    p.set_default_timeout(6000)
    p.goto('http://localhost:4174')
    p.wait_for_selector('.card')
    assert p.locator('.card').count()==20
    assert p.evaluate("document.body.scrollWidth <= innerWidth")
    p.screenshot(path=str(root/'screen.png'))
    def convert(tool,files,to=None):
        print(tool,to,flush=True)
        p.click('[data-id='+tool+']')
        p.set_input_files('input[type=file]',files)
        if to:p.select_option('[name=to]',to)
        p.click('.primary')
        p.wait_for_selector('dialog [data-save], #error:not(:empty)',timeout=18000)
        assert not p.locator('#error').count(),p.locator('#error').inner_text()
        with p.expect_download() as d:p.locator('dialog [data-save]').first.click()
        path=root/d.value.suggested_filename
        d.value.save_as(path)
        assert path.stat().st_size
        p.click('#close')
        p.wait_for_timeout(60)
        return path
    t=root/'text.txt'
    t.write_text('Türkçe örnek 123')
    word=convert('doc',[t],'docx')
    assert zipfile.is_zipfile(word)
    assert convert('doc',[word],'txt').read_text().strip()==t.read_text()
    pdf=convert('doc',[word],'pdf')
    assert pdf.read_bytes().startswith(b'%PDF')
    assert 'Türkçe' in convert('read',[pdf],'txt').read_text()
    assert zipfile.is_zipfile(convert('read',[pdf],'docx'))
    merged=convert('merge',[pdf,pdf])
    edited=convert('edit',[merged])
    assert len(zipfile.ZipFile(convert('raster',[edited])).namelist())==2
    convert('compress',[edited])
    csv=root/'test.csv'
    csv.write_text('Name,Price\nExample,12')
    assert 'Example' in convert('table',[convert('table',[csv],'xlsx')]).read_text()
    im=convert('image',[root/'screen.png'],'jpg')
    assert im.read_bytes()[:2]==b'\xff\xd8'
    convert('photos',[im])
    assert convert('unzip',[convert('zip',[t])]).read_text()==t.read_text()
    w=root/'a.wav'
    with wave.open(str(w),'wb') as f:
        f.setparams((1,2,44100,0,'NONE',''));f.writeframes(bytes(88200))
    assert convert('sound',[convert('sound',[w],'mp3')],'wav').read_bytes()[:4]==b'RIFF'
    import subprocess
    for fmt in ['mp3','mp4']:
        media=root/('clip.'+fmt)
        subprocess.run(['ffmpeg','-loglevel','error','-i',str(w),str(media)],check=True)
        url='https://media.example.org/clip.'+fmt
        p.route(url,lambda route:route.fulfill(path=media,headers={'Access-Control-Allow-Origin':'*'}))
        p.click('[data-id=link]')
        p.fill('[name=url]',url)
        p.click('.primary')
        with p.expect_download() as download:p.click('dialog [data-save]')
        assert Path(download.value.path()).read_bytes()==media.read_bytes()
        p.click('#close')
        p.wait_for_timeout(80)
    p.click('[data-tab="2"]')
    p.wait_for_selector('.row')
    assert p.locator('.row').count()==10
    print('passed')
