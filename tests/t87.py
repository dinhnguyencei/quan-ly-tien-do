from playwright.sync_api import sync_playwright
import json
URL='http://localhost:8765/index.html?mock=1'
def login(pg, email):
    pg.on('dialog', lambda d: d.accept(email) if d.type=='prompt' else d.accept())
    pg.goto(URL); pg.wait_for_timeout(1500); pg.click('[data-auth=google]'); pg.wait_for_timeout(2500)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    login(A,'admin@gmail.com'); A.click('[data-init=empty]'); A.wait_for_timeout(8000)
    V=ctx.new_page(); login(V,'v@gmail.com'); V.close()
    A.evaluate("""()=>{const db=JSON.parse(localStorage.getItem('cau-mockdb')); for (const [k,v] of Object.entries(db.docs)) if (k.startsWith('users/') && v.email==='v@gmail.com') v.role='viewer'; localStorage.setItem('cau-mockdb',JSON.stringify(db));}""")
    V=ctx.new_page(); req=[]; V.on('request', lambda r: req.append(r.url.split('/')[-1])); V.on('pageerror',lambda e:errs.append('v '+str(e)))
    login(V,'v@gmail.com'); V.wait_for_timeout(6000)
    print('viewer ptn chunk', any(x.startswith('ptn-') for x in req), 'tabs', V.locator('#tabs button[data-tab=ptnhome]').is_visible())
    A.reload(); A.wait_for_timeout(1500)
    if A.locator('[data-auth=google]').count(): A.click('[data-auth=google]')
    A.wait_for_timeout(6000); print('admin ptnhome visible', A.locator('#tabs button[data-tab=ptnhome]').is_visible())
    print('ERRS', errs); b.close()
