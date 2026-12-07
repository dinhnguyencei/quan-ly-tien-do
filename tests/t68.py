from playwright.sync_api import sync_playwright
O='/home/claude/test/v85_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':950}, accept_downloads=True); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)+(e.stack or '')[:300]))
    pg.on('console', lambda m: errs.append('CON '+m.text) if m.type in ('error','warning') and '404' not in m.text else None)
    pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    # plan dates
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(700)
    for k,v in (('planStart','2026-01-15'),('planEnd','2027-12-31')):
        l=pg.locator(f'[data-pj={k}]').first; l.fill(v); l.dispatch_event('change'); pg.wait_for_timeout(200)
    # route 3D then snapshot
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3500)
    pg.click('#tabs button[data-tab=report]'); pg.wait_for_timeout(1500)
    pg.click('[data-act=rpSnap3d]'); pg.wait_for_timeout(1500)
    print('img', pg.locator('#report .rp-img').count(), 'svgs', pg.locator('#report .rp-svg').count())
    pg.locator('.rp-extra').screenshot(path=O+'1.png')
    with pg.expect_download() as dl: pg.click('[data-act=rpXlsx]')
    dl.value.save_as('rp.xlsx'); print('xlsx ok')
    pg.click('[data-act=rpMulti]'); pg.wait_for_timeout(4000)
    print(pg.locator('#report').inner_text()[:500])
    pg.locator('#report').screenshot(path=O+'2.png')
    with pg.expect_download() as dl: pg.click('[data-act=mpXlsx]')
    dl.value.save_as('mp.xlsx')
    pg.click('[data-act=rpMulti]'); pg.wait_for_timeout(1500)
    print('back mode ok', pg.locator('#report').count())
    print('ERRS',errs); b.close()
