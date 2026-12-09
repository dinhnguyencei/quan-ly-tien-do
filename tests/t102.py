# Quản trị chọn mục được xem cho người dùng → menu người đó chỉ còn các mục đã chọn
from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html?mock=1'
def login(pg, email):
    pg.on('dialog', lambda d: d.accept(email) if d.type=='prompt' else d.accept())
    pg.goto(URL); pg.wait_for_timeout(1500); pg.click('[data-auth=google]'); pg.wait_for_timeout(2500)
menu = lambda pg: [b.inner_text().strip().split('\n')[0] for b in pg.locator('#tabs button').all() if b.is_visible()]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1600,'height':1000}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    login(A,'admin@gmail.com'); A.click('[data-init=empty]'); A.wait_for_timeout(8000)
    X=ctx.new_page(); login(X,'e@gmail.com'); X.close()
    A.evaluate("""()=>{const db=JSON.parse(localStorage.getItem('cau-mockdb')); for (const [k,v] of Object.entries(db.docs)) if (k.startsWith('users/') && v.email==='e@gmail.com') { v.role='editor'; v.ptn='tnv'; } localStorage.setItem('cau-mockdb',JSON.stringify(db));}""")
    A.reload(); A.wait_for_timeout(1500)
    if A.locator('[data-auth=google]').count(): A.click('[data-auth=google]')
    A.wait_for_timeout(6000)
    A.evaluate("document.querySelector('#tabs button[data-tab=users]').click()"); A.wait_for_timeout(1500)
    btn=A.locator('[data-act=uTabs]').first; print('cell before:', btn.inner_text()); btn.click(); A.wait_for_timeout(400)
    A.screenshot(path='v114_tabs_dlg.png')
    A.click('#utNone')
    for t in ['summary','staff','equip','ptnhome']: 
        if A.locator(f'[data-ut={t}]').count(): A.check(f'[data-ut={t}]')
    A.click('#utSave'); A.wait_for_timeout(1000)
    print('cell after:', A.locator('[data-act=uTabs]').first.inner_text())
    E=ctx.new_page(); E.on('pageerror',lambda e:errs.append('e '+str(e))); login(E,'e@gmail.com'); E.wait_for_timeout(6000)
    print('editor menu:', menu(E))
    E.evaluate("document.querySelector('#tabs button[data-tab=table]')?.click()"); E.wait_for_timeout(500)
    print('active after forbidden click:', E.evaluate("document.querySelector('#tabs button.on, #tabs button[aria-current]')?.dataset.tab"))
    A.locator('[data-act=uTabs]').first.click(); A.wait_for_timeout(300); A.click('#utRole'); A.wait_for_timeout(1500)
    E.reload(); E.wait_for_timeout(1500)
    if E.locator('[data-auth=google]').count(): E.click('[data-auth=google]')
    E.wait_for_timeout(6000); print('editor menu after reset:', menu(E))
    print('ERRS',errs); b.close()
