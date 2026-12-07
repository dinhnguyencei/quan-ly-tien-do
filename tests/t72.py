from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3500)
    pg.evaluate("(()=>{const R=window.__app.rv(); const p=R._p(51189.5); R.controls.target.set(p.x,20,p.z); R.camera.position.set(p.x+350,420,p.z+520); R.controls.update(); R.dirty=true; R._tick();})()")
    pg.wait_for_timeout(1500); pg.screenshot(path='v87_1.png')
    hit=pg.evaluate("""(()=>{const R=window.__app.rv(); const p=R._p(51189.5); const v=new (R.camera.position.constructor)(p.x,20,p.z).project(R.camera); const r=R.dom.getBoundingClientRect(); return [r.left+(v.x+1)/2*r.width, r.top+(1-v.y)/2*r.height];})()""")
    pg.mouse.click(hit[0],hit[1]); pg.wait_for_timeout(800)
    print('card:', pg.locator('.rt-card h3').inner_text() if pg.locator('.rt-card').count() else 'none')
    print('ERRS',errs); b.close()
