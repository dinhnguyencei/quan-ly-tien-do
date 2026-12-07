from playwright.sync_api import sync_playwright
O='/home/claude/test/v68_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3000)
    pg.select_option('#rBaseSel','grid'); pg.wait_for_timeout(1500)
    btns=pg.locator('[data-act=routeGo]'); print(btns.count())
    btns.nth(1).click(); pg.wait_for_timeout(2500); pg.screenshot(path=O+'1.png')
    c=pg.locator('#host-route canvas').bounding_box(); pg.mouse.move(c['x']+c['width']*0.5,c['y']+c['height']*0.5)
    for i in range(3): pg.mouse.wheel(0,-300); pg.wait_for_timeout(150)
    pg.wait_for_timeout(1500); pg.screenshot(path=O+'2.png')
    print('ERRS',errs); b.close()
