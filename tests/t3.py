from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html'; out='/home/claude/test/v21_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1440,'height':900}); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.goto(URL); pg.wait_for_timeout(1500); pg.keyboard.press('Escape')
    ev=pg.evaluate
    pg.evaluate("window.__app.setDate('2026-12-02')")
    pg.click('#tabs button[data-tab=model]'); pg.wait_for_timeout(1000)
    print('color done', ev("window.__app.S.config.colors.done"))
    # yard positions by span
    print(ev("""(()=>{const v=window.__app.viewer();return v.yardItems.children.filter(o=>o.isMesh).map(o=>o.userData.code+':'+o.position.x.toFixed(1)+','+o.position.z.toFixed(1)).join(' ')})()"""))
    print('bridge N01 x', ev("window.__app.comps().find(c=>c.code==='N01-D1').girder[0].toFixed(1)"), 'N02 x', ev("window.__app.comps().find(c=>c.code==='N02-D1').girder[0].toFixed(1)"))
    t0=ev("window.__app.viewer().controls.target.toArray().map(v=>v.toFixed(1)).join(',')")
    pg.click('[data-nav=right]'); pg.wait_for_timeout(200); pg.click('[data-nav=right]'); pg.wait_for_timeout(300)
    t1=ev("window.__app.viewer().controls.target.toArray().map(v=>v.toFixed(1)).join(',')")
    print('pan target', t0, '->', t1)
    # drag pan in pan mode
    pg.click('[data-nav=pan]'); pg.wait_for_timeout(200)
    box=pg.locator('.viewer-canvas').bounding_box(); cx=box['x']+box['width']/2; cy=box['y']+box['height']/2
    pg.mouse.move(cx,cy); pg.mouse.down(); pg.mouse.move(cx-200,cy,steps=10); pg.mouse.up(); pg.wait_for_timeout(500)
    t2=ev("window.__app.viewer().controls.target.toArray().map(v=>v.toFixed(1)).join(',')")
    print('drag pan target ->', t2)
    pg.click('[data-nav=home]'); pg.wait_for_timeout(800); pg.screenshot(path=out+'1_model.png')
    pg.select_option('#focusSel','yard'); pg.wait_for_timeout(1000); pg.screenshot(path=out+'2_yard.png')
    # mark girders in table to show on bridge
    ev("""(()=>{const S=window.__app.S;for(const k of [1,2,3,4,5]){S.prog['N01-D'+k]={done:true,date:'2026-12-01',note:''};}})()""")
    ev("window.__app.setDate('2026-12-02')")
    pg.select_option('#focusSel','span:N01'); pg.wait_for_timeout(1000); pg.screenshot(path=out+'3_n01.png')
    pg.click('[data-nav=in]'); pg.wait_for_timeout(300); pg.click('[data-nav=in]'); pg.wait_for_timeout(600); pg.screenshot(path=out+'4_n01_zoom.png')
    pg.click('#tabs button[data-tab=overview]'); pg.wait_for_timeout(600); pg.screenshot(path=out+'5_overview.png')
    pg.click('#tabs button[data-tab=table]'); pg.wait_for_timeout(600); pg.screenshot(path=out+'6_table.png')
    m=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True); mp=m.new_page(); mp.on('pageerror',lambda e:errs.append('M '+str(e)))
    mp.goto(URL); mp.wait_for_timeout(1500); mp.keyboard.press('Escape'); mp.click('#tabs button[data-tab=model]'); mp.wait_for_timeout(1000); mp.screenshot(path=out+'7_mobile.png')
    print('ERRS',errs); b.close()
