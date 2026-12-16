from pathlib import Path
from tempfile import TemporaryDirectory
import json, subprocess
from playwright.sync_api import sync_playwright
import fitz, openpyxl
from PIL import Image

with sync_playwright() as pw, TemporaryDirectory() as tmp:
    root=Path(tmp)
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':390,'height':844},locale='en')
    p.set_default_timeout(8000)
    p.on('pageerror',lambda err:print('JS',err))
    p.add_init_script("window.print=()=>window.top.postMessage({pages:document.querySelectorAll('canvas').length},'*');window.addEventListener('message',e=>window.printed=e.data.pages)")
    p.goto('http://localhost:4174')
    def tool(key):
        print(key,flush=True)
        p.click('.card[data-id='+key+']')
    def close():
        p.click('#close')
        p.wait_for_timeout(80)
    def upload(*paths):
        p.locator('input[type=file]').first.set_input_files(list(paths))
    def save():
        p.click('.primary')
        p.wait_for_selector('dialog [data-save], #error:not(:empty)',timeout=30000)
        assert not p.locator('#error').count(),p.inner_text('#error')
        with p.expect_download() as dl:p.click('dialog [data-save]')
        target=root/dl.value.suggested_filename
        dl.value.save_as(target)
        close()
        return target
    tool('sheet')
    p.fill('[aria-label=A1]','Name')
    p.fill('[aria-label=B1]','12')
    p.fill('[aria-label=B2]','34')
    assert '46' in p.inner_text('#sheet small')
    p.click('.sheetbar button:last-child')
    p.fill('[aria-label=A1]','İkinci')
    book=save()
    wb=openpyxl.load_workbook(book)
    assert wb.worksheets[0]['B2'].value==34 and wb.worksheets[1]['A1'].value=='İkinci'
    tool('sheet')
    upload(book)
    p.wait_for_function("document.querySelector('[aria-label=A1]')?.value==='Name'")
    p.fill('[aria-label=A2]','Changed')
    p.select_option('[name=to]','csv')
    assert 'Changed' in save().read_text()
    img=root/'photo.jpg'
    Image.new('RGB',(640,800),'purple').save(img)
    tool('scan')
    upload(img,img)
    p.select_option('[name=filter]','gray')
    pdf=save()
    with fitz.open(pdf) as doc:
        assert len(doc)==2
        assert len(set(doc[0].get_pixmap().pixel(20,20)))==1
    for f,n in [(pdf,2),(img,1)]:
        tool('print')
        upload(f)
        p.evaluate('window.printed=0')
        p.click('.primary')
        p.wait_for_function('window.printed==='+str(n))
        close()
    tool('new')
    p.fill('textarea','My note')
    p.evaluate('window.printed=0')
    p.click('#printText')
    p.wait_for_function('window.printed===1')
    p.fill('textarea','')
    close()
    mp4=root/'video.mp4'
    subprocess.run(['ffmpeg','-loglevel','error','-f','lavfi','-i','testsrc2=size=1280x720:rate=15','-f','lavfi','-i','sine=frequency=440','-t','2','-c:v','libx264','-threads','2','-preset','ultrafast','-c:a','aac',str(mp4)],check=True)
    wav=root/'audio.wav'
    subprocess.run(['ffmpeg','-loglevel','error','-i',str(mp4),str(wav)],check=True)
    def streams(path):
        return json.loads(subprocess.check_output(['ffprobe','-v','error','-of','json','-show_streams',str(path)]))['streams']
    tool('sound')
    upload(wav)
    p.select_option('[name=bitrate]','128')
    p.wait_for_function("document.querySelector('#quality output').textContent.includes('≈')")
    assert int(streams(save())[0]['bit_rate'])==128000
    tool('link')
    url='https://media.example.org/video.mp4'
    p.route(url,lambda r:r.fulfill(path=mp4,headers={'Access-Control-Allow-Origin':'*'}))
    p.fill('[type=url]',url)
    p.click('#inspect')
    p.select_option('[name=height]','480')
    p.wait_for_function("document.querySelector('#quality output').textContent.includes('≈')")
    print(p.inner_text('#quality output'),flush=True)
    tracks=streams(save())
    assert any(t.get('height')==480 for t in tracks)
    assert any(t['codec_type']=='audio' for t in tracks)
    print('Office and media tests passed')
