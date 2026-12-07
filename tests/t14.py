from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html'; o='/home/claude/test/v42_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1440,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.goto(URL); pg.wait_for_timeout(2500); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.click('#tabs button[data-tab=tests]'); pg.wait_for_timeout(800); pg.screenshot(path=o+'t_tests.png', full_page=True)
    pg.click('#tabs button[data-tab=report]'); pg.wait_for_timeout(800); pg.screenshot(path=o+'t_rep_all.png', full_page=True)
    pg.select_option('#rpMode','one'); pg.wait_for_timeout(800); pg.screenshot(path=o+'t_rep_one.png', full_page=True)
    pg.select_option('#rpBridge','SB'); pg.wait_for_timeout(1200); pg.screenshot(path=o+'t_rep_sb.png', full_page=True)
    print(pg.evaluate("window.__app && window.__app.S.active"))
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(500)
    print('ERRS', errs); b.close()
