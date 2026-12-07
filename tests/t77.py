from playwright.sync_api import sync_playwright
import json
URL='http://localhost:8765/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)+(e.stack or '')[:300]))
    DLG=[]
    def ondlg(d):
        DLG.append(d.message[:60]); (d.dismiss() if 'Hủy = chỉ' in d.message else d.accept())
    A.on('dialog', ondlg)
    A.goto(URL); A.wait_for_timeout(4000); A.keyboard.press('Escape')
    A.click('#tabs button[data-tab=staff]'); A.wait_for_timeout(500)
    with A.expect_file_chooser() as fc: A.click('[data-act=psImport]')
    fc.value.set_files('seed_ns_test.json'); A.wait_for_timeout(500); A.click('#impGo'); A.wait_for_timeout(2500)
    A.click('#tabs button[data-tab=equip]'); A.wait_for_timeout(500)
    with A.expect_file_chooser() as fc: A.click('[data-act=eqImport]')
    fc.value.set_files('tb_test.xlsx'); A.wait_for_timeout(900); A.click('#eqImpGo'); A.wait_for_timeout(1500)
    A.click('[data-act=eqView][data-k=catalog]'); A.wait_for_timeout(300)
    with A.expect_file_chooser() as fc: A.click('[data-act=catImport]')
    fc.value.set_files('seed_cat.json'); A.wait_for_timeout(5000)
    A.click('#tabs button[data-tab=tasks]'); A.wait_for_timeout(1000)
    print('tasks before', A.locator('#tkSrc').inner_text().split('\n')[5])
    A.click('#tabs button[data-tab=samples]'); A.wait_for_timeout(800)
    # manual sample
    A.click('[data-act=smNew]'); A.wait_for_timeout(600)
    A.select_option('#smH','SB'); A.wait_for_timeout(400); A.fill('#smC','T3-BE'); A.select_option('#smT',['22']); A.wait_for_timeout(500)
    print('ages', A.input_value('#smA'))
    print('tnv dis', A.eval_on_selector_all('#smN option','L=>L.map(o=>o.textContent.slice(0,30)+":"+o.disabled)').__repr__()[:400])
    print('eq dis', A.eval_on_selector_all('#smE option','L=>L.map(o=>o.textContent.slice(0,20)+":"+o.disabled)'))
    A.select_option('#smN','HL-280'); A.select_option('#smE',['NEN-01']); A.fill('#smD','2026-11-01'); A.dispatch_event('#smD','change'); A.wait_for_timeout(300)
    A.locator('#dlgHelp').screenshot(path='v91_1.png')
    A.click('#smSave'); A.wait_for_timeout(1200)
    db=json.loads(A.evaluate("localStorage.getItem('ptn-db')")); print('samples', list(db['samples'].keys()))
    # bulk from pour
    A.click('[data-act=smFromPour]'); A.wait_for_timeout(6000)
    db=json.loads(A.evaluate("localStorage.getItem('ptn-db')")); print('after pour', len(db['samples']))
    print('kpis', A.locator('#tab-samples .kpis').inner_text().replace('\n',' '))
    # results KĐ on first
    A.click('a[data-act=smOpen][data-id="QNPLK-BT-2026-0001"]'); A.wait_for_timeout(600)
    A.fill('[data-kq="7"]','18,2 MPa'); A.select_option('[data-kqd="7"]','1'); A.fill('[data-kq="28"]','25,1 MPa'); A.select_option('[data-kqd="28"]','0'); A.click('#smSave'); A.wait_for_timeout(1000)
    db=json.loads(A.evaluate("localStorage.getItem('ptn-db')")); s=db['samples']['QNPLK-BT-2026-0001']; print('res', s['status'], s['ketLuan'])
    A.click('a[data-act=smOpen][data-id="QNPLK-BT-2026-0001"]'); A.wait_for_timeout(500)
    with ctx.expect_page() as pp: A.click('#dlgHelp [data-act=smPrint]')
    pw=pp.value; pw.wait_for_timeout(700); print('phieu', pw.locator('h2').inner_text(), pw.locator('svg').count()); pw.screenshot(path='v91_2.png', full_page=True); pw.close()
    A.keyboard.press('Escape'); A.wait_for_timeout(300)
    A.locator('#tab-samples').screenshot(path='v91_3.png')
    A.click('#tabs button[data-tab=tasks]'); A.wait_for_timeout(1000)
    print('tasks after', A.locator('#tkSrc').inner_text().replace('\n',' | '))
    A.select_option('#tkSrc','kd'); A.wait_for_timeout(300); print([t.inner_text()[:90] for t in A.locator('.tk-t').all()])
    print('DLG',DLG); print('ERRS',errs); b.close()
