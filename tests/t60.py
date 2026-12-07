from playwright.sync_api import sync_playwright
O='/home/claude/test/v72_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(1000); pg.locator('.ctr-card').screenshot(path=O+'0.png')
    pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3000)
    pg.select_option('#rBaseSel','grid'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'1.png')
    pg.select_option('.tab.on .cat3d','ROAD'); pg.wait_for_timeout(3000); pg.screenshot(path=O+'2.png')
    w=pg.locator('[data-act=tWin]'); print([w.nth(i).get_attribute('data-v') for i in range(w.count())])
    pg.click('[data-act=tWin][data-v="2000"]') if pg.locator('[data-act=tWin][data-v="2000"]').count() else pg.click('[data-act=tWin] >> nth=1')
    pg.wait_for_timeout(2500); pg.screenshot(path=O+'3.png')
    print('ERRS',errs); b.close()
