from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1600,'height':1000}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(3500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(800)
    rng=lambda: [pg.locator(f'[data-pfmt="{i}"]').locator('xpath=..').inner_text().split('\n')[-1] for i in (0,1,2)]
    print('before', rng())
    pg.click('[data-act=pnApply]'); pg.wait_for_timeout(1200); print('cach1', rng())
    pg.select_option('[data-pn=mode]','per'); pg.wait_for_timeout(300); print(pg.locator('#pnPrev').inner_text())
    pg.click('[data-act=pnApply]'); pg.wait_for_timeout(1200); print('cach2', rng())
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800)
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(800)
    pg.locator('.pn-bar').screenshot(path='v65.png')
    print('ERRS',errs); b.close()
