from playwright.sync_api import sync_playwright
O='/home/claude/test/v71_'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':1000}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(3500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(1200)
    for k,a,z in [('DCG','2026-06-01','2027-06-30'),('568','2026-03-01','2026-12-31')]:
        for kk,v in (('start',a),('end',z)):
            l=pg.locator(f'[data-ctrp="{k}"][data-k={kk}]'); l.fill(v); l.dispatch_event('change'); pg.wait_for_timeout(300)
    pg.locator('.ctr-card').screenshot(path=O+'1.png')
    pg.click('#tabs button[data-tab=report]'); pg.wait_for_timeout(1000)
    opts=pg.locator('#rpMode option').all_inner_texts(); print(opts[:4])
    pg.select_option('#rpMode', index=0); pg.wait_for_timeout(1200)
    pg.locator('#report').screenshot(path=O+'2.png')
    print('ERRS',errs); b.close()
