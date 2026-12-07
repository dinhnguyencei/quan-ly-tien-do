from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html?mock=1'
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_page(viewport={'width':1500,'height':1000}); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    A.on('dialog', lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(10000)
    A.evaluate("""(()=>{const db=JSON.parse(localStorage.getItem('cau-mockdb')); const r=db.docs['meta/registry']||{projects:{main:{name:'QN-PLK',order:0}}}; r.projects.x2={name:'Dự án thử',order:1}; db.docs['meta/registry']=r; localStorage.setItem('cau-mockdb',JSON.stringify(db));})()""")
    A.reload(); A.wait_for_timeout(1500)
    if A.locator('[data-auth=google]').count(): A.click('[data-auth=google]')
    A.wait_for_timeout(9000); A.keyboard.press('Escape')
    A.click('#tabs button[data-tab=report]'); A.wait_for_timeout(1200)
    A.click('[data-act=rpMulti]'); A.wait_for_timeout(4000)
    print(A.locator('.mp-sel').inner_text()); print(A.locator('#report table').first.inner_text()[:300])
    print('ERRS',errs); b.close()
