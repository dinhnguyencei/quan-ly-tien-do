from playwright.sync_api import sync_playwright
import json
URL='http://localhost:8765/index.html?mock=1'
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_page(viewport={'width':1500,'height':1000}, accept_downloads=True); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)+(e.stack or '')[:300]))
    A.on('dialog', lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(10000)
    A.evaluate("""(()=>{const db=JSON.parse(localStorage.getItem('cau-mockdb')); const r=db.docs['meta/registry']||{projects:{}}; r.projects.main=r.projects.main||{name:'Dự án đường bộ cao tốc Quy Nhơn – Pleiku',order:0}; r.projects['ham-cu-mong']={name:'Dự án Hầm Cù Mông',order:1}; r.projects['qnhn7']={name:'Dự án Quảng Ngãi – Hoài Nhơn',order:2}; db.docs['meta/registry']=r; localStorage.setItem('cau-mockdb',JSON.stringify(db));})()""")
    A.reload(); A.wait_for_timeout(1500)
    if A.locator('[data-auth=google]').count(): A.click('[data-auth=google]')
    A.wait_for_timeout(9000); A.keyboard.press('Escape')
    A.click('#tabs button[data-tab=staff]'); A.wait_for_timeout(1500)
    print('empty:', A.locator('#tab-staff').inner_text()[:120].replace('\n',' | '))
    for run in (1,2):
        with A.expect_file_chooser() as fc: A.click('[data-act=psImport]')
        fc.value.set_files('seed_ns.json'); A.wait_for_timeout(800)
        if run==1:
            print(A.locator('#dlgHelp').inner_text()[:900]); A.locator('#dlgHelp').screenshot(path='v88_1.png')
        A.click('#impGo'); A.wait_for_timeout(4000)
    db=json.loads(A.evaluate("localStorage.getItem('cau-mockdb')"))
    staff=[k for k in db['docs'] if k.startswith('staff/') and k.count('/')==1]; priv=[k for k in db['docs'] if '/private/' in k]; asg=[k for k in db['docs'] if k.startswith('assignments/')]
    print('staff',len(staff),'priv',len(priv),'asg',len(asg), 'audit', len(db.get('logsBy',{}).get('auditLogs',[])))
    print('HL-146', json.dumps({k:db['docs']['staff/HL-146'][k] for k in ('chucVu','ghiChu','duAn')}, ensure_ascii=False))
    print('flags', [ (k, db['docs'][k].get('canCheck')) for k in staff if db['docs'][k].get('canCheck')])
    print('kpis', A.locator('.kpis').inner_text().replace('\n',' '))
    A.locator('#tab-staff').screenshot(path='v88_2.png')
    # board drag
    A.click('[data-act=psView][data-k=board]'); A.wait_for_timeout(600)
    A.drag_and_drop('[data-drag="HL-791"]', '[data-drop="ham-cu-mong"]'); A.wait_for_timeout(1500)
    print('after drag', json.loads(A.evaluate("localStorage.getItem('cau-mockdb')"))['docs']['staff/HL-791']['duAn'], A.locator('#toast').inner_text()[:80])
    A.locator('#tab-staff').screenshot(path='v88_3.png')
    A.click('#toast button'); A.wait_for_timeout(1500)
    d2=json.loads(A.evaluate("localStorage.getItem('cau-mockdb')"))
    print('after undo', d2['docs']['staff/HL-791']['duAn'], len([k for k in d2['docs'] if k.startswith('assignments/')]))
    # profile
    A.click('[data-act=psView][data-k=table]'); A.wait_for_timeout(400)
    A.click('a[data-act=psOpen][data-id="HL-768"] >> nth=0'); A.wait_for_timeout(800)
    A.locator('#dlgHelp').screenshot(path='v88_4.png'); A.keyboard.press('Escape')
    with A.expect_download() as dl: A.click('[data-act=psXlsx]')
    dl.value.save_as('ns.xlsx')
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(800)
    A.click('[data-act=backupAll]'); A.wait_for_timeout(1500); A.fill('#pw1','Hoang-Long2026'); A.fill('#pw2','Hoang-Long2026')
    with A.expect_download() as dl: A.click('#dlgPw button[value=ok]')
    dl.value.save_as('bk.json'); bk=json.load(open('bk.json')); print('backup enc', bk.get('enc'), bk.get('kind'))
    print('ERRS',errs); b.close()
import openpyxl; w=openpyxl.load_workbook('ns.xlsx'); ws=w.active; print('xlsx rows', ws.max_row, [c.value for c in ws[5]])
