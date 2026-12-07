from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html?mock=1'
with sync_playwright() as p:
    b=p.chromium.launch()
    for name,ua in [('zalo','Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0 Mobile Safari/537.36 Zalo android/12100'),('chrome','Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0 Mobile Safari/537.36')]:
        c=b.new_context(viewport={'width':390,'height':844},user_agent=ua,is_mobile=True); pg=c.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto(URL); pg.wait_for_timeout(1500); pg.screenshot(path=f'/home/claude/test/v42_{name}.png'); print(name, pg.locator('.inapp').count(), errs); c.close()
    b.close()
