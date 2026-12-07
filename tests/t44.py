from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(2500)
    pg.click('[data-fs=host-route]'); pg.wait_for_timeout(1500)
    print('fs', pg.evaluate("document.fullscreenElement?.id || (document.body.classList.contains('pseudo-fs')?'pseudo':'none')"), pg.evaluate("document.querySelector('[data-fs]').textContent"))
    pg.screenshot(path='/home/claude/test/v61_1.png')
    pg.click('[data-fs=host-route]'); pg.wait_for_timeout(800)
    print('after', pg.evaluate("document.fullscreenElement?.id || (document.body.classList.contains('pseudo-fs')?'pseudo':'none')"))
    print('ERRS',errs); b.close()
