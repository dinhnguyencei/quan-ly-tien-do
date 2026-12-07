from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(2500)
    g=lambda: pg.evaluate("(()=>{const r=window.__app.rv();return [r.controls.target.x|0,r.controls.target.z|0,r.camera.position.distanceTo(r.controls.target)|0]})()")
    print('start', g())
    pg.mouse.move(600,500); pg.mouse.down(); pg.mouse.move(800,520,steps=12); pg.mouse.up(); pg.wait_for_timeout(500); print('after drag(pan)', g())
    pg.mouse.move(150,450); 
    for i in range(5): pg.mouse.wheel(0,-400); pg.wait_for_timeout(100)
    pg.wait_for_timeout(600); print('after wheel', g())
    pg.click('[data-act=routeGo][data-v="43834.54"]'); pg.wait_for_timeout(800)
    pg.mouse.dblclick(420,480); pg.wait_for_timeout(500); pg.mouse.dblclick(600,450); pg.wait_for_timeout(800); print('dbl', g())
    pg.screenshot(path='/home/claude/test/v59_3.png'); print('ERRS',errs); b.close()
