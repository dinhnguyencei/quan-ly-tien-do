from playwright.sync_api import sync_playwright
O='/home/claude/test/v84_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':950}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)+(e.stack or '')[:300]))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(800); pg.click('.sg-b[data-k=proj]'); pg.wait_for_timeout(400)
    print('card', pg.locator('.ctr-cat').count(), pg.locator('.ctr-cat .ok-box, .ctr-cat .imp-warn, .ctr-cat .imp-err').first.inner_text()[:200])
    # create overlap: segment 2 from -> Km43+000
    l=pg.locator('[data-cw="road|1|from"]'); l.fill('Km43+000'); l.dispatch_event('change'); pg.wait_for_timeout(400)
    print('after overlap:', pg.locator('.ctr-cat .imp-err').inner_text()[:200] if pg.locator('.ctr-cat .imp-err').count() else 'none')
    pg.click('[data-act=cwSave]'); pg.wait_for_timeout(400)
    print('saved?', pg.evaluate("!!window.__app.S.project.ctrCat"))
    pg.click('[data-act=cwUndo]'); pg.wait_for_timeout(400)
    # lane split: change segment 4 (index 3) lane T and add seg same range lane P with QK68
    l=pg.locator('[data-cw="road|3|lane"]'); l.select_option('T'); pg.wait_for_timeout(300)
    pg.click('[data-act=cwAddSeg]'); pg.wait_for_timeout(300)
    n=pg.evaluate("document.querySelectorAll('[data-cw$=\"|from\"]').length")-1
    for k,v in (('from','Km48+000'),('to','Km50+000')):
        x=pg.locator(f'[data-cw="road|{n}|{k}"]'); x.fill(v); x.dispatch_event('change'); pg.wait_for_timeout(300)
    pg.locator(f'[data-cw="road|{n}|lane"]').select_option('P'); pg.wait_for_timeout(300)
    pg.locator(f'[data-cw="road|{n}|list|0"]').select_option('QK68'); pg.wait_for_timeout(300)
    print('check:', pg.locator('.ctr-cat .ok-box, .ctr-cat .imp-warn, .ctr-cat .imp-err').first.inner_text()[:300])
    pg.click('[data-act=cwSave]'); pg.wait_for_timeout(800)
    print('saved', pg.evaluate("JSON.stringify(window.__app.S.project.ctrCat.road.filter(r=>r.lane))"))
    pg.locator('.ctr-cat').screenshot(path=O+'1.png')
    # route
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3500)
    pg.evaluate("""(()=>{const R=window.__app.rv(); R.goKm(49000); const off=R.camera.position.clone().sub(R.controls.target).setLength(2500); R.camera.position.copy(R.controls.target).add(off); R.controls.update(); R.dirty=true; R._tick();})()""")
    pg.wait_for_timeout(1200); pg.screenshot(path=O+'2.png')
    pg.select_option('#rCtrMode','ctr'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'3.png')
    pg.select_option('#rCtrF','QK68'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'4.png')
    # card on band
    u=pg.evaluate("(()=>{const R=window.__app.rv(); const m=R.pickables.find(x=>x.userData.kind==='ctrseg' && x.userData.list.includes('QK68') && x.userData.seg==='road'); return m? JSON.stringify(m.userData):null})()")
    print('band', u)
    print('ERRS',errs); b.close()
