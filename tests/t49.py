from playwright.sync_api import sync_playwright
import sys
O='/home/claude/test/v63_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3000)
    pg.screenshot(path=O+'1.png')
    c=pg.locator('#host-route canvas').bounding_box(); cx=c['x']+c['width']*float(sys.argv[1]); cy=c['y']+c['height']*float(sys.argv[2])
    pg.mouse.move(cx,cy)
    for i in range(6): pg.mouse.wheel(0,-400); pg.wait_for_timeout(150)
    pg.wait_for_timeout(1200); pg.screenshot(path=O+'2.png')
    for i in range(5): pg.mouse.wheel(0,-400); pg.wait_for_timeout(150)
    pg.wait_for_timeout(1200); pg.screenshot(path=O+'3.png')
    print('ERRS',errs); b.close()
