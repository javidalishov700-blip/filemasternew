from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    for locale in ['en', 'tr', 'ru']:
        page = browser.new_page(locale=locale, viewport={'width':320,'height':740})
        page.set_default_timeout(4000)
        page.goto('http://localhost:4174',wait_until='networkidle')
        assert page.locator('nav button').nth(2).get_attribute('data-tab')=='4'
        page.click('[data-tab="4"]')
        assert page.evaluate('document.body.scrollWidth <= innerWidth')
        for job, selector in [('photo','input[accept*=".jpg"]'),('document','input[accept*=".pdf"]'),('note','#printText'),('scan','#camera')]:
            page.click('[data-job='+job+']')
            assert page.locator('dialog '+selector).count()==1
            page.click('#close')
            page.wait_for_timeout(80)
        page.click('[data-tab="0"]')
        page.wait_for_selector('.card')
        print(locale,'OK')
