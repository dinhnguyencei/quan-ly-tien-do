from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html'; out='/home/claude/test/v34_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_context(viewport={'width':1440,'height':900}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1800); pg.keyboard.press('Escape')
    ev=pg.evaluate; ev("window.__app.setDate('2026-12-02')"); ev("window.__app.use('GR1')")
    pg.click('#tabs button[data-tab=model]'); pg.wait_for_timeout(800)
    col=lambda c: ev(f"(()=>{{let m;window.__app.viewer().objects.get('{c}').traverse(o=>{{if(o.isMesh)m=o.material.color.getHexString()}});return m}})()")
    print('C1 (siêu âm)',col('C1'),'C15 (chưa TN)',col('C15'),'M1-BE',col('M1-BE'))
    ev("window.__app.setDate('2026-09-30')"); print('at 30/09 C1', col('C1'))
    ev("window.__app.setDate('2026-12-02')")
    pg.select_option('#focusSel','loc:M1'); pg.wait_for_timeout(300); pg.select_option('#focusSel','piles:T1-T'); pg.wait_for_timeout(300)
    pg.select_option('#focusSel','loc:M1'); pg.wait_for_timeout(1000); pg.screenshot(path=out+'1_m1.png')
    print('legend', pg.inner_text('#legend').replace('\n',' | '))
    print('ERRS',errs); b.close()
