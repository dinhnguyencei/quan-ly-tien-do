from playwright.sync_api import sync_playwright
O='/home/claude/test/v66_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':1000}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4000); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=model]'); pg.wait_for_timeout(3000); pg.screenshot(path=O+'1.png')
    c=pg.locator('#host canvas, .viewer-canvas').first.bounding_box(); pg.mouse.move(c['x']+c['width']*0.3,c['y']+c['height']*0.55)
    for i in range(5): pg.mouse.wheel(0,-300); pg.wait_for_timeout(120)
    pg.wait_for_timeout(1000); pg.screenshot(path=O+'2.png')
    pg.click('#tabs button[data-tab=input]') if pg.locator('#tabs button[data-tab=input]').count() else None
    print([x.get_attribute('data-tab') for x in pg.locator('#tabs button').all()])
    print('ERRS',errs); b.close()
