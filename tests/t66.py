from playwright.sync_api import sync_playwright
O='/home/claude/test/v83_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    # nhập 1 đoạn đường làn trái
    pg.select_option('#bridgeSel','ROAD'); pg.wait_for_timeout(1500)
    pg.click('#tabs button[data-tab=tinput]'); pg.wait_for_timeout(800)
    print('lane sel', pg.locator('#tLane').count())
    pg.fill('#tD','2026-11-01'); pg.fill('#tFrom','Km50+000'); pg.fill('#tTo','Km51+500'); pg.select_option('#tLane','T'); pg.click('[data-act=tAdd]'); pg.wait_for_timeout(800)
    print('kpi', pg.locator('.tin-kpi').first.inner_text().replace('\n',' '))
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3500)
    pg.screenshot(path=O+'1.png')
    # slider to Km41+800
    pg.evaluate("window.__app.rv().goKm(50700)"); pg.wait_for_timeout(500)
    pg.evaluate("""(()=>{const R=window.__app.rv(); const off=R.camera.position.clone().sub(R.controls.target).setLength(1200); R.camera.position.copy(R.controls.target).add(off); R.controls.update(); R.dirty=true; R._tick();})()""")
    pg.wait_for_timeout(1500); pg.screenshot(path=O+'2.png')
    print('km label', pg.locator('.rv-km b').inner_text())
    # pick: click center of canvas
    box=pg.locator('#host-route canvas').first.bounding_box(); pg.mouse.click(box['x']+box['width']/2, box['y']+box['height']/2); pg.wait_for_timeout(800)
    print('card', pg.locator('.rt-card').inner_text().replace('\n',' | ') if pg.locator('.rt-card').count() else 'no card')
    # scale settings
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(700); pg.click('.sg-b[data-k=v3d]')
    s=pg.locator('[data-v3d=sw]'); s.evaluate("e=>{e.value='1.5'; e.dispatchEvent(new Event('change',{bubbles:true}))}"); pg.wait_for_timeout(500)
    print('v3d', pg.evaluate("JSON.stringify(window.__app.S.project.view3d)"))
    pg.locator('.set-grid .card:visible').first.screenshot(path=O+'3.png')
    print('ERRS',errs); b.close()
