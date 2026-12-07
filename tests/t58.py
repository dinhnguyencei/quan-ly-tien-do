from playwright.sync_api import sync_playwright
O='/home/claude/test/v70_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':1000}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(1200)
    print('road len', pg.evaluate("document.querySelector('.tt-card:last-child .tiny')?.textContent"))
    for k,a,z in [('DCG','2026-06-01','2027-06-30'),('568','2026-03-01','2026-12-31'),('QK68','2026-08-01','2027-08-01')]:
        pg.fill(f'[data-ctrp="{k}"][data-k=start]',a); pg.locator(f'[data-ctrp="{k}"][data-k=start]').dispatch_event('change'); pg.wait_for_timeout(300)
        pg.fill(f'[data-ctrp="{k}"][data-k=end]',z); pg.locator(f'[data-ctrp="{k}"][data-k=end]').dispatch_event('change'); pg.wait_for_timeout(300)
    pg.wait_for_timeout(800); pg.locator('.ctr-card').screenshot(path=O+'1.png')
    pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3000)
    pg.select_option('#rBaseSel','grid'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'2.png')
    pg.evaluate("""(()=>{const R=window.__app.rv(); const p=R._p(47000); R.controls.target.set(p.x,40,p.z); R.camera.position.set(p.x+1500,2500,p.z+2500); R.controls.update(); R.dirty=true; R._tick&&R._tick();})()""")
    pg.wait_for_timeout(1500); pg.screenshot(path=O+'3.png')
    pg.click('#tabs button[data-tab=report]'); pg.wait_for_timeout(1000)
    print('ERRS',errs); b.close()
