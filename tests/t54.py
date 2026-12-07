from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1600,'height':1000}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(3500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(800)
    sel=pg.locator('[data-pdapile]:not([disabled])').first; sid=sel.get_attribute('data-pdapile'); opts=sel.locator('option').all_inner_texts(); sel.select_option(opts[3]); pg.wait_for_timeout(500)
    pg.click('#tabs button[data-tab=table]'); pg.wait_for_timeout(1000)
    html=pg.content(); import re; print([pg.locator('.tagpda').nth(i).locator('xpath=ancestor::tr').inner_text()[:40] for i in range(pg.locator('.tagpda').count())]); print(sid, opts[3], 'tagpda count', html.count('class="tagpda"'), 'pdaloc', html.count('pdaloc'))
    pg.screenshot(path='v66_3.png')
    print('ERRS',errs); b.close()
