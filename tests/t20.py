from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.goto('file:///home/claude/cau-app/dist/index.html'); pg.wait_for_timeout(2500); pg.keyboard.press('Escape')
    pg.evaluate("window.__app.use('SB')"); pg.click('#tabs button[data-tab=model]'); pg.wait_for_timeout(1000)
    pg.select_option('#focusSel','piles:M1'); pg.wait_for_timeout(1000); pg.screenshot(path='/home/claude/test/v45_piles.png')
    pg.evaluate("window.__app.use('GR1')"); pg.wait_for_timeout(500); pg.select_option('#focusSel','loc:T1-T'); pg.wait_for_timeout(1000); pg.screenshot(path='/home/claude/test/v45_loc.png')
    pg.select_option('#focusSel','span:N1'); pg.wait_for_timeout(800); pg.screenshot(path='/home/claude/test/v45_span.png')
    print(errs); b.close()
