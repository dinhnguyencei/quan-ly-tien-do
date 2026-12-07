from playwright.sync_api import sync_playwright
import json
URL='http://localhost:8765/index.html?mock=1'
def login(pg, email):
    pg.on('dialog', lambda d: d.accept(email) if d.type=='prompt' else d.accept())
    pg.goto(URL); pg.wait_for_timeout(1500); pg.click('[data-auth=google]'); pg.wait_for_timeout(2500)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1500,'height':1000}, accept_downloads=True); A=ctx.new_page(); errs=[]
    for pg in [A]: pg.on('pageerror',lambda e:errs.append(str(e)+(e.stack or '')[:300]))
    login(A,'admin@gmail.com'); A.click('[data-init=empty]'); A.wait_for_timeout(10000); A.keyboard.press('Escape')
    A.click('#tabs button[data-tab=staff]'); A.wait_for_timeout(800)
    with A.expect_file_chooser() as fc: A.click('[data-act=psImport]')
    fc.value.set_files('seed_ns_test.json'); A.wait_for_timeout(600); A.click('#impGo'); A.wait_for_timeout(3500)
    A.click('#tabs button[data-tab=equip]'); A.wait_for_timeout(800)
    with A.expect_file_chooser() as fc: A.click('[data-act=eqImport]')
    fc.value.set_files('tb_test.xlsx'); A.wait_for_timeout(1200); A.click('#eqImpGo'); A.wait_for_timeout(2500)
    A.click('[data-act=eqView][data-k=catalog]'); A.wait_for_timeout(300)
    with A.expect_file_chooser() as fc: A.click('[data-act=catImport]')
    fc.value.set_files('seed_cat.json'); A.wait_for_timeout(9000)
    A.click('#tabs button[data-tab=samples]'); A.wait_for_timeout(800)
    A.click('[data-act=smNew]'); A.wait_for_timeout(600); A.fill('#smC','T3-BE'); A.select_option('#smT',['22']); A.wait_for_timeout(500); A.click('#smSave'); A.wait_for_timeout(1500)
    # 3 người dùng
    users={}
    for em in ['tnv@gmail.com','ketoan@gmail.com','xem@gmail.com']:
        P=ctx.new_page(); P.on('pageerror',lambda e:errs.append(em+str(e))); login(P,em); P.wait_for_timeout(1500)
        print(em,'pending screen', P.locator('body').inner_text()[:60].replace('\n',' ')); P.close()
    db=json.loads(A.evaluate("localStorage.getItem('cau-mockdb')"))
    for k,v in db['docs'].items():
        if k.startswith('users/') and v.get('email','').split('@')[0] in ('tnv','ketoan','xem'): users[v['email'].split('@')[0]]=k
    print('users', users)
    A.evaluate("""(u)=>{const db=JSON.parse(localStorage.getItem('cau-mockdb')); for (const [r,k] of Object.entries(u)) { db.docs[k].role='viewer'; if (r!=='ketoan') db.docs[k].ptn=r; } localStorage.setItem('cau-mockdb',JSON.stringify(db));}""", users)
    # admin cấp Kế toán qua giao diện Cài đặt
    A.reload(); A.wait_for_timeout(1500)
    if A.locator('[data-auth=google]').count(): A.click('[data-auth=google]')
    A.wait_for_timeout(8000); A.keyboard.press('Escape')
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(1500)
    uid=users['ketoan'].split('/')[1]
    A.select_option(f'[data-uptn="{uid}"]','ketoan'); A.wait_for_timeout(1000)
    A.locator('details.ptn-mx summary').click(); A.wait_for_timeout(300); A.locator('details.ptn-mx').screenshot(path='v93_1.png')
    db=json.loads(A.evaluate("localStorage.getItem('cau-mockdb')")); print('ketoan ptn', db['docs'][users['ketoan']].get('ptn'))
    def tabs(P): return [x.get_attribute('data-tab') for x in P.locator('#tabs button').all() if x.is_visible() and x.get_attribute('data-tab') in ('ptnhome','tasks','samples','pay','staff','equip')]
    # ---- TNV
    T=ctx.new_page(); T.on('pageerror',lambda e:errs.append('tnv '+str(e))); login(T,'tnv@gmail.com'); T.wait_for_timeout(8000); T.keyboard.press('Escape')
    print('TNV tabs', tabs(T))
    T.click('#tabs button[data-tab=samples]'); T.wait_for_timeout(1500)
    print('TNV buttons', T.locator('[data-act=smNew]').count(), 'rows', T.locator('#tab-samples tbody tr').count())
    T.click('a[data-act=smOpen] >> nth=0'); T.wait_for_timeout(600)
    print('issued opt', T.eval_on_selector('#smS option[value=issued]','o=>o.disabled+" "+o.textContent'), 'del btn', T.locator('#smDel').count())
    T.fill('[data-kq="7"]','20 MPa'); T.select_option('[data-kqd="7"]','1'); T.click('#smSave'); T.wait_for_timeout(1500)
    db=json.loads(T.evaluate("localStorage.getItem('cau-mockdb')")); s=[v for k,v in db['docs'].items() if k.startswith('samples/')][0]; print('TNV saved', s['status'], s['kq'].get('7'), s['updatedBy'])
    T.click('#tabs button[data-tab=staff]'); T.wait_for_timeout(1500); print('TNV staff', T.locator('#tab-staff').inner_text()[:80].replace('\n',' '))
    T.click('#tabs button[data-tab=tasks]'); T.wait_for_timeout(1500); print('TNV tasks src', T.locator('#tkSrc').inner_text().replace('\n',' | ')[:200])
    T.evaluate("history.replaceState(null,'','?mock=1')"); T.goto(URL.replace('mock=1','mock=1')); T.wait_for_timeout(500); T.close()
    # ---- Kế toán
    K=ctx.new_page(); K.on('pageerror',lambda e:errs.append('kt '+str(e))); login(K,'ketoan@gmail.com'); K.wait_for_timeout(8000); K.keyboard.press('Escape')
    print('KT tabs', tabs(K)); K.click('#tabs button[data-tab=ptnhome]'); K.wait_for_timeout(1500); print('KT home cards', [h.inner_text() for h in K.locator('.ph-card h3').all()])
    K.click('#tabs button[data-tab=pay]'); K.wait_for_timeout(1500); K.click('[data-act=pyView][data-k=gia]'); K.wait_for_timeout(800)
    K.fill('.py-gia[data-g="22"]','300000'); K.dispatch_event('.py-gia[data-g="22"]','change'); K.wait_for_timeout(1000)
    db=json.loads(K.evaluate("localStorage.getItem('cau-mockdb')")); print('KT price', db['docs'].get('prices/main',{}).get('items'))
    K.goto('http://localhost:8765/index.html?mock=1'); K.wait_for_timeout(300); K.close()
    # ---- Chỉ xem
    X=ctx.new_page(); X.on('pageerror',lambda e:errs.append('xem '+str(e))); login(X,'xem@gmail.com'); X.wait_for_timeout(8000); X.keyboard.press('Escape')
    print('XEM tabs', tabs(X))
    X.click('#tabs button[data-tab=samples]'); X.wait_for_timeout(1500); print('XEM new btn', X.locator('[data-act=smNew]').count())
    X.click('a[data-act=smOpen] >> nth=0'); X.wait_for_timeout(600); print('XEM save btn', X.locator('#smSave').count()); X.keyboard.press('Escape')
    X.click('#tabs button[data-tab=equip]'); X.wait_for_timeout(1500); print('XEM equip new', X.locator('[data-act=eqNew]').count(), 'rows', X.locator('#tab-equip tbody tr').count())
    X.click('#tabs button[data-tab=ptnhome]'); X.wait_for_timeout(1500); print('XEM home cards', [h.inner_text() for h in X.locator('.ph-card h3').all()], 'edit', X.locator('[data-act=phEdit]').count())
    X.close()
    print('ERRS', errs); b.close()
