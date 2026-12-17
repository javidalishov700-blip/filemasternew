from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from pathlib import Path
from docx import Document
from PIL import Image
import fitz
from io import BytesIO

with TemporaryDirectory() as tmp, sync_playwright() as pw:
    root=Path(tmp)
    pic=root/'sample.png'
    Image.new('RGB',(30,40),'green').save(pic)
    pdf=root/'test.pdf'
    with fitz.open() as src:
        page=src.new_page()
        page.insert_text((80,80),'Sample')
        src.new_page()
        src.save(pdf)
    word=root/'doc.docx'
    document=Document()
    para=document.add_paragraph('My ')
    para.add_run('document').bold=True
    document.add_picture(str(pic))
    document.add_table(rows=1,cols=1).cell(0,0).text='Cell'
    document.add_paragraph('Keep this text')
    document.save(word)
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    p=browser.new_page(viewport={'width':375,'height':810},locale='tr')
    p.set_default_timeout(7000)
    p.on('pageerror',lambda err:print(err))
    p.goto('http://localhost:4174')
    def export():
        p.click('.primary')
        p.wait_for_selector('dialog [data-save],#error:not(:empty)')
        assert not p.locator('#error').count(),p.inner_text('#error')
        with p.expect_download() as result:p.click('[data-save]')
        p.click('#close')
        p.wait_for_timeout(100)
        return Path(result.value.path()).read_bytes()
    p.click('[data-id=word]')
    p.set_input_files('[type=file]',word)
    p.locator('#word textarea').first.fill('My article')
    result=Document(BytesIO(export()))
    assert result.paragraphs[0].text=='My article'
    assert result.paragraphs[0].runs[1].bold and result.paragraphs[0].runs[1].text=='article'
    assert result.tables[0].cell(0,0).text=='Cell'
    assert result.paragraphs[-1].text=='Keep this text'
    assert len(result.inline_shapes)==1
    p.click('[data-id=edit]')
    p.set_input_files('[type=file]',pdf)
    p.wait_for_selector('.paper canvas')
    p.click('#turn')
    assert p.locator('.paper').bounding_box()['width']>p.locator('.paper').bounding_box()['height']
    p.click('#undo')
    p.click('#redo')
    p.click('#next')
    p.wait_for_selector('.paper canvas')
    assert p.is_visible('#pdfNotice')
    assert p.locator('.paper').bounding_box()['width']<p.locator('.paper').bounding_box()['height']
    with fitz.open(stream=export(),filetype='pdf') as result:
        assert [page.rotation for page in result]==[90,0]
    print('DOCX and per-page rotation passed')
