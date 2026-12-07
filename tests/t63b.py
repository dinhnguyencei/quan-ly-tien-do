from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':1000}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)+' '+(e.stack or '')[:600]))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(3500); pg.keyboard.press('Escape')
    pg.select_option('#bridgeSel','SB'); pg.wait_for_timeout(1500)
    pg.click('#tabs button[data-tab=table]'); pg.wait_for_timeout(900)
    print(pg.locator('#tableArea').inner_text()[:600]); print(errs)
    pg.screenshot(path='v81_0.png')
