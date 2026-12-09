# Menu theo vai trò: quản trị / người nhập (editor, có vai trò thí nghiệm viên) / người xem
from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html?mock=1'
def login(pg, email):
    pg.on('dialog', lambda d: d.accept(email) if d.type=='prompt' else d.accept())
    pg.goto(URL); pg.wait_for_timeout(1500); pg.click('[data-auth=google]'); pg.wait_for_timeout(2500)
menu = lambda pg: [b.inner_text().strip().split('\n')[0] for b in pg.locator('#tabs button').all() if b.is_visible()]
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1920,'height':1080}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    login(A,'admin@gmail.com'); A.click('[data-init=empty]'); A.wait_for_timeout(8000)
    for em in ['e@gmail.com','v@gmail.com']:
        X=ctx.new_page(); login(X,em); X.close()
    A.evaluate("""()=>{const db=JSON.parse(localStorage.getItem('cau-mockdb')); for (const [k,v] of Object.entries(db.docs)) { if (k.startsWith('users/') && v.email==='e@gmail.com') { v.role='editor'; v.ptn='tnv'; } if (k.startsWith('users/') && v.email==='v@gmail.com') v.role='viewer'; } localStorage.setItem('cau-mockdb',JSON.stringify(db));}""")
    A.reload(); A.wait_for_timeout(1500)
    if A.locator('[data-auth=google]').count(): A.click('[data-auth=google]')
    A.wait_for_timeout(6000); print('ADMIN ', menu(A))
    for em in ['e@gmail.com','v@gmail.com']:
        X=ctx.new_page(); X.on('pageerror',lambda e:errs.append(em+' '+str(e))); login(X,em); X.wait_for_timeout(6000)
        print(em, menu(X))
        if em=='e@gmail.com':
            X.evaluate("document.querySelector('#tabs button[data-tab=catalog]')?.click()"); X.wait_for_timeout(1500)
            print(' catalog import btn', X.locator('[data-act=ctImport]').count(), 'export', X.locator('[data-act=ctXlsx]').count())
            X.evaluate("document.querySelector('#tabs button[data-tab=settings]')?.click()"); X.wait_for_timeout(800)
            print(' menu flags card', X.locator('[data-mflag]').count())
        X.close()
    A.evaluate("document.querySelector('#tabs button[data-tab=settings]').click()"); A.wait_for_timeout(1500)
    print('admin menu flags', A.locator('[data-mflag]').count())
    A.evaluate("document.querySelector('#tabs button[data-tab=catalog]').click()"); A.wait_for_timeout(1500)
    print('admin catalog import btn', A.locator('[data-act=ctImport]').count())
    print('ERRS', errs); b.close()
