from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(2500)
    pg.screenshot(path='/home/claude/test/v60_1.png')
    pg.click('[data-act=routeGo][data-v="43834.54"]'); pg.wait_for_timeout(1500)
    for (x,y) in [(388,398),(375,436),(480,387)]:
        pg.mouse.move(x,y); pg.wait_for_timeout(300)
        if pg.evaluate("!document.querySelector('.sup-tip').hidden"): break
    pg.wait_for_timeout(300); pg.screenshot(path='/home/claude/test/v60_2.png'); print('tip', pg.evaluate("document.querySelector('.sup-tip').textContent"))
    print('ERRS',errs); b.close()
