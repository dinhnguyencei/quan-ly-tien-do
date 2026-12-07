from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html'; out='/home/claude/test/v33_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_context(viewport={'width':1440,'height':900}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1800); pg.keyboard.press('Escape')
    ev=pg.evaluate; ev("window.__app.setDate('2026-12-02')"); ev("window.__app.use('GR1')")
    # add PDA + km on some piles
    ev("""(()=>{const B=window.__app.S.bridges.GR1;B.pda.C5={done:true,date:'2026-10-05'};B.km.C5={done:true,date:'2026-10-05'};B.km.C9={done:true,date:'2026-10-05'}})()""")
    ev("window.__app.setDate('2026-12-02')")
    pg.click('#tabs button[data-tab=model]'); pg.wait_for_timeout(1000)
    print('rings', ev("window.__app.viewer().checkGroup.children.length"))
    pg.screenshot(path=out+'1_model.png')
    pg.select_option('#focusSel','piles:M1'); pg.wait_for_timeout(1000); pg.screenshot(path=out+'2_m1piles.png')
    pg.select_option('#focusSel','loc:M1'); pg.wait_for_timeout(1000); pg.screenshot(path=out+'3_m1.png')
    pg.click('#tabs button[data-tab=table]'); pg.wait_for_timeout(600); pg.screenshot(path=out+'4_table.png')
    print('ERRS',errs); b.close()
