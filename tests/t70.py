from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':950}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)+(e.stack or '')[:200]))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4000); pg.keyboard.press('Escape')
    pg.fill('#gSearch','T3-BE'); pg.wait_for_timeout(400)
    print(pg.locator('#gRes').inner_text()[:300])
    pg.screenshot(path='v86_1.png')
    pg.keyboard.press('Enter'); pg.wait_for_timeout(1200)
    print('active', pg.evaluate("window.__app.S.active"), pg.locator('#tabs button.on').inner_text(), pg.locator('#fQ').input_value())
    pg.fill('#gSearch','B12'); pg.wait_for_timeout(400); print('tunnel:', pg.locator('#gRes').inner_text()[:160])
    pg.locator('#gRes a').first.click(); pg.wait_for_timeout(1500); print('active', pg.evaluate("window.__app.S.active"), pg.locator('#tabs button.on').inner_text())
    # new warnings: seen list stored
    pg.wait_for_timeout(3000)
    print('seen', pg.evaluate("(localStorage.getItem('seenW-main')||'').slice(0,120)"))
    print('ERRS',errs); b.close()
