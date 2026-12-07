from playwright.sync_api import sync_playwright
O='/home/claude/test/v58_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3000); pg.screenshot(path=O+'1.png')
    pg.click('[data-act=routeGo][data-v="43834.54"]'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'2_gr1.png')
    pg.click('[data-act=routeGo][data-v="55004"]'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'3_sb.png')
    pg.click('[data-act=routeGo][data-v="43834.54"]'); pg.wait_for_timeout(800)
    for i in range(4): pg.mouse.move(420,470); pg.mouse.wheel(0,-400); pg.wait_for_timeout(250)
    pg.wait_for_timeout(800); pg.screenshot(path=O+'4_close.png')
    print('ERRS', errs); b.close()
