from playwright.sync_api import sync_playwright
import math
O='/home/claude/test/v69_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3000)
    pg.select_option('#rBaseSel','grid'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'1.png')
    # zoom to interchange Km54+300 and an underpass
    for km,nm in [(55004,'2'),(43834,'3')]:
        pg.evaluate(f"""(()=>{{const R=window.__app.rv(); const p=R._p({km}); R.controls.target.set(p.x,40,p.z); R.camera.position.set(p.x+500,800,p.z+900); R.controls.update(); R.dirty=true; R._tick&&R._tick();}})()""")
        pg.wait_for_timeout(1500); pg.screenshot(path=O+nm+'.png')
    pg.select_option('#rBaseSel','terrain'); pg.wait_for_timeout(2500); pg.screenshot(path=O+'4.png')
    pg.select_option('.tab.on .cat3d','ROAD'); pg.wait_for_timeout(2500); pg.screenshot(path=O+'5.png')
    print('ERRS',errs); b.close()
