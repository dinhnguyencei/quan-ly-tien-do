import sys, json
from playwright.sync_api import sync_playwright
URL = 'file:///home/claude/cau-app/dist/index.html'
out = '/home/claude/test/'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width':1440,'height':900}, accept_downloads=True)
    pg = ctx.new_page()
    errs=[]
    pg.on('console', lambda m: m.type in ('error','warning') and errs.append(m.text))
    pg.on('pageerror', lambda e: errs.append('PAGEERR '+str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.wait_for_timeout(1500)
    # close help
    pg.keyboard.press('Escape')
    pg.evaluate("window.__app.setDate('2026-12-02')")
    pg.wait_for_timeout(500)
    pg.screenshot(path=out+'1_overview.png', full_page=True)
    st = lambda c: pg.evaluate(f"window.__app.E.compStatus.get('{c}')")
    print('M1-C04', st('M1-C04'), 'M1-C07', st('M1-C07'), 'M1-C08', st('M1-C08'), 'T2-C05', st('T2-C05'), 'T5-C01', st('T5-C01'), 'T1-C06', st('T1-C06'))
    print('comps', pg.evaluate("window.__app.comps().length"), 'piles', pg.evaluate("window.__app.comps().filter(c=>c.type==='pile').length"))
    pg.click('#tabs button[data-tab=model]'); pg.wait_for_timeout(1200)
    pg.screenshot(path=out+'2_model.png')
    # pick via focus M1 piles
    pg.select_option('#focusSel', 'piles:M1'); pg.wait_for_timeout(1200)
    pg.screenshot(path=out+'3_m1piles.png')
    # table tab add record
    pg.click('#tabs button[data-tab=table]'); pg.wait_for_timeout(800)
    pg.click('.tbl-actions [data-act=add]'); pg.wait_for_timeout(300)
    f='#recForm '
    pg.select_option(f+'select[name=cat]', 'Cọc khoan nhồi')
    pg.select_option(f+'select[name=loc]', 'M1')
    pg.fill(f+'input[name=code]', 'm1-c10')
    pg.fill(f+'input[name=task]', 'Thi công cọc khoan nhồi')
    pg.fill(f+'input[name=actEnd]', '2026-11-27')
    pg.select_option(f+'select[name=status]', 'done')
    print('matchinfo', pg.inner_text('#matchInfo'))
    before9 = st('M1-C09'); before10=st('M1-C10')
    col = lambda c: pg.evaluate(f"(()=>{{let m;window.__app.viewer().objects.get('{c}').traverse(o=>{{if(o.isMesh)m=o.material.color.getHexString()}});return m}})()")
    print('before', before10, col('M1-C10'))
    pg.click(f+'button[type=submit]'); pg.wait_for_timeout(500)
    print('form err', pg.evaluate("document.getElementById('formErr')?.textContent"))
    print('after M1-C10', st('M1-C10'), col('M1-C10'), '| M1-C09', before9, '->', st('M1-C09'), col('M1-C09'))
    pg.screenshot(path=out+'4_table.png')
    # date back
    pg.evaluate("window.__app.setDate('2026-11-20')"); pg.wait_for_timeout(300)
    print('at 20/11: M1-C04', st('M1-C04'), 'M1-C10', st('M1-C10'), 'M1-C01', st('M1-C01'))
    pg.evaluate("window.__app.setDate('2026-12-02')")
    # filter search
    pg.fill('#fQ','T1-C0'); pg.wait_for_timeout(300)
    print('rows T1-C0', pg.locator('#tableArea table.grid tbody tr').count())
    # exports
    with pg.expect_download() as d: pg.click('.tbl-actions [data-act=xlsx]')
    d.value.save_as(out+'export.xlsx')
    with pg.expect_download() as d: pg.click('.tbl-actions [data-act=csv]')
    d.value.save_as(out+'export.csv')
    for t in ['overview','tests','report','settings']:
        pg.click(f'#tabs button[data-tab={t}]'); pg.wait_for_timeout(600)
        if t=='report': pg.click('[data-act=snap]'); pg.wait_for_timeout(500)
        pg.screenshot(path=out+f'5_{t}.png', full_page=True)
    with pg.expect_download() as d: pg.click('.btns [data-act=backup]')
    d.value.save_as(out+'backup.json')
    # reload persistence
    pg.reload(); pg.wait_for_timeout(1500)
    print('after reload M1-C10', st('M1-C10'), 'records', pg.evaluate("window.__app.S.records.length"))
    print('ERRS', errs[:10])
    # mobile
    m = b.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True)
    mp = m.new_page(); mp.on('pageerror', lambda e: errs.append('M '+str(e)))
    mp.goto(URL); mp.wait_for_timeout(1500); mp.keyboard.press('Escape')
    mp.click('#tabs button[data-tab=model]'); mp.wait_for_timeout(1200)
    mp.screenshot(path=out+'6_mobile_model.png', full_page=True)
    mp.click('#tabs button[data-tab=table]'); mp.wait_for_timeout(600)
    mp.screenshot(path=out+'7_mobile_table.png')
    print('ERRS2', errs[:10])
    b.close()
