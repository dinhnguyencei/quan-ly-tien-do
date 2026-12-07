from playwright.sync_api import sync_playwright
import sys
O='/home/claude/test/v67_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':1000}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4000); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=model]'); pg.wait_for_timeout(3000)
    c=pg.locator('.viewer-canvas').first.bounding_box()
    for i,(fx,fy,n) in enumerate([(0.2,0.75,7),(0.5,0.55,6)]):
        pg.click('[data-act=home], .nav-home', timeout=2000) if False else None
        pg.mouse.move(c['x']+c['width']*fx,c['y']+c['height']*fy)
        for k in range(n): pg.mouse.wheel(0,-300); pg.wait_for_timeout(120)
        pg.wait_for_timeout(1200); pg.screenshot(path=O+f'{i}.png')
    print('ERRS',errs); b.close()
