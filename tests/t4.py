from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html'; out='/home/claude/test/v3_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1440,'height':900},accept_downloads=True); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.on('console', lambda m: m.type=='error' and errs.append('C '+m.text))
    pg.goto(URL); pg.wait_for_timeout(1800); pg.keyboard.press('Escape')
    ev=pg.evaluate
    pg.evaluate("window.__app.setDate('2026-12-02')"); pg.wait_for_timeout(300)
    pg.screenshot(path=out+'1_summary.png',full_page=True)
    for bid in ['CT1','GR1','AP1','AH','AQ','SB','TD','AP2','DT667']:
        ev(f"window.__app.use('{bid}')")
        cs=ev("window.__app.comps()")
        by={}
        for c in cs: by[c['type']]=by.get(c['type'],0)+1
        names=[c['code'] for c in cs if c['type']=='pile']
        print(bid, by, names[0], names[-1])
    ev("window.__app.use('GR1')")
    st=lambda c: ev(f"window.__app.E.st.get('{c}')")
    print('GR1 N1-T-D1',st('N1-T-D1'),'N1-P-D1',st('N1-P-D1'),'yard',ev("window.__app.E.yard.length"),'yardDone',ev("window.__app.E.yardDone.length"))
    print('ghost meshes', ev("window.__app.viewer().yardItems.children.filter(o=>o.isMesh&&o.userData.ghost).length"), 'cast meshes', ev("window.__app.viewer().yardItems.children.filter(o=>o.isMesh&&!o.userData.ghost).length"))
    pg.click('#tabs button[data-tab=model]'); pg.wait_for_timeout(1200); pg.screenshot(path=out+'2_model_gr1.png')
    pg.select_option('#focusSel','yard'); pg.wait_for_timeout(1000); pg.screenshot(path=out+'3_yard_gr1.png')
    pg.select_option('#focusSel','loc:M1'); pg.wait_for_timeout(1000); pg.screenshot(path=out+'4_m1.png')
    # table input by category
    pg.click('#tabs button[data-tab=table]'); pg.wait_for_timeout(600)
    pg.click('[data-act=cat][data-k=body]'); pg.wait_for_timeout(300)
    pg.select_option('select[data-code="T2-T-TD1"][data-f=done]','1'); pg.wait_for_timeout(300)
    print('T2-T-TD1',st('T2-T-TD1'))
    pg.click('[data-act=cat][data-k=deck]'); pg.wait_for_timeout(300)
    pg.screenshot(path=out+'5_table_deck.png')
    pg.click('[data-act=cat][data-k=pile]'); pg.wait_for_timeout(300)
    pg.select_option('#bridgeSel','SB'); pg.wait_for_timeout(800)
    pg.fill('input[data-code="C30"][data-f=date]','2026-11-28'); pg.dispatch_event('input[data-code="C30"][data-f=date]','change'); pg.wait_for_timeout(300)
    print('SB C30',st('C30'),'C31',st('C31'))
    pg.screenshot(path=out+'6_table_sb.png')
    pg.click('#tabs button[data-tab=model]'); pg.wait_for_timeout(1000); pg.screenshot(path=out+'7_model_sb.png')
    for bid in ['AH','AP2','CT1']:
        pg.select_option('#bridgeSel',bid); pg.wait_for_timeout(900); pg.screenshot(path=out+f'8_{bid}.png')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(600); pg.screenshot(path=out+'9_summary2.png',full_page=True)
    for t in ['overview','yard','tests','report','settings']:
        pg.select_option('#bridgeSel','GR1'); pg.click(f'#tabs button[data-tab={t}]'); pg.wait_for_timeout(700); pg.screenshot(path=out+f'10_{t}.png',full_page=True)
    with pg.expect_download() as d: pg.click('.btns [data-act=xlsx]')
    d.value.save_as('/home/claude/test/v3.xlsx')
    pg.reload(); pg.wait_for_timeout(1500)
    print('reload SB C30', ev("window.__app.S.bridges.SB.prog.C30"))
    # migrate v2 data
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(400)
    pg.set_input_files('#fileRestore','/home/claude/test/backup.json'); pg.wait_for_timeout(1000)
    print('after v1 restore active',ev("window.__app.S.active"),'SB prog keys',ev("Object.keys(window.__app.S.bridges.SB.prog).slice(0,8).join(',')"))
    m=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True); mp=m.new_page(); mp.on('pageerror',lambda e:errs.append('M '+str(e)))
    mp.goto(URL); mp.wait_for_timeout(1500); mp.keyboard.press('Escape'); mp.screenshot(path=out+'11_mobile_summary.png')
    print('ERRS',errs); b.close()
