"""Run against the built Vite preview on port 4174."""
from pathlib import Path
from tempfile import TemporaryDirectory
import fitz
from playwright.sync_api import sync_playwright

with sync_playwright() as pw, TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    p = browser.new_page(locale='tr-TR', viewport={'width': 360, 'height': 780})
    p.set_default_timeout(6000)
    errors=[]
    p.on('pageerror',lambda e: errors.append(e))
    p.goto('http://localhost:4174')
    assert p.locator('#quick button').evaluate_all('buttons=>buttons.map(b=>b.dataset.shortcut)') == ['edit','scan','photos','print']
    p.click('#gotIt')
    p.reload()
    p.wait_for_selector('#quick')
    assert not p.locator('#gotIt').count()
    p.click('[data-cat=PDF]')
    for query,tool in [('MP4 → MP3','sound'),('PDF to Word','read'),('Word to PDF','doc'),('jpg pdf','photos'),('pdf jpg','raster')]:
        p.fill('#search',query)
        assert p.locator('.card').first.get_attribute('data-id')==tool,query
    p.fill('#search','')
    p.locator('.chips button').first.click()
    p.fill('#search','.docx')
    assert p.locator('[data-id=read]').is_visible()
    p.fill('#search','imza')
    p.click('[data-star=edit]')
    p.fill('#search','')
    assert p.locator('#quick button').first.get_attribute('data-shortcut')=='edit'
    p.click('[data-id=new]')
    p.fill('textarea','Örnek belge')
    p.click('.primary')
    p.click('[data-preview]')
    p.wait_for_selector('.preview canvas')
    p.click('[data-rename]')
    def change(name):
        p.fill('[name=filename]',name)
        p.click('dialog:last-of-type .primary')
    change('../bad')
    assert p.inner_text('[role=alert]')
    change('Müşteri 2026.pdf')
    def exported():
        with p.expect_download() as out:
            p.locator('[data-save]').first.click()
        return out.value
    assert exported().suggested_filename=='Müşteri 2026.pdf'
    p.click('#close')
    p.wait_for_selector('#last button')
    assert 'Müşteri 2026.pdf' in p.inner_text('#last')
    p.reload()
    p.click('[data-tab="2"]')
    p.click('[data-rename]')
    change('Отчёт')
    assert exported().suggested_filename=='Отчёт.pdf'
    p.click('[data-tab="0"]')
    p.click('[data-id=rename]')
    t=Path(tmp)/'sample.txt'
    t.write_text('keep this')
    p.set_input_files('[type=file]',t)
    p.fill('[name=filename]','özet')
    p.click('.primary')
    out=exported()
    assert out.suggested_filename=='özet.txt' and Path(out.path()).read_text()=='keep this'
    p.click('#close')
    p.wait_for_timeout(100)
    p.click('[data-id=doc]')
    p.select_option('[name=to]','docx')
    p.set_input_files('[type=file]',t)
    assert p.input_value('[name=to]')=='docx'
    p.click('#close')
    p.wait_for_timeout(100)
    p.click('[data-id=merge]')
    for name in ['one','two','three']:
        path=Path(tmp)/(name+'.pdf')
        with fitz.open() as doc:
            doc.new_page().insert_text((70,70),name)
            doc.save(path)
        p.set_input_files('[type=file]',path)
    p.click('[data-up="1"]')
    p.click('[data-remove="2"]')
    p.click('.primary')
    with fitz.open(exported().path(),filetype='pdf') as pdf:
        assert [x.get_text().strip() for x in pdf]==['two','one']
    p.click('.continue')
    p.click('[data-use=edit]')
    p.click('.advanced summary')
    p.fill('[name=pages]','3-5')
    p.click('.primary')
    p.wait_for_selector('#error:not(:empty)')
    p.fill('[name=pages]','2-1')
    p.click('.primary')
    with fitz.open(exported().path(),filetype='pdf') as pdf:
        assert [x.get_text().strip() for x in pdf]==['one','two']
    assert not errors, errors
    print('File workflow passed')
