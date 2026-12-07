from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html?mock=1'
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_page(viewport={'width':1500,'height':1000}); errs=[]; A.on('pageerror',lambda e:errs.append(str(e))); A.on('dialog', lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(1500)
    A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(12000)
    A.evaluate("""(()=>{const db=JSON.parse(localStorage.getItem('cau-mockdb')); db.docs['users/u2']={email:'nt@x.vn',name:'Nguoi NT',role:'editor',bridges:[]};
      db.docs['meta/registry']=db.docs['meta/registry']||{projects:{}}; db.docs['meta/registry'].projects={main:{name:'QN-PLK',order:0},cm:{name:'Hầm Cù Mông',order:1}};
      localStorage.setItem('cau-mockdb',JSON.stringify(db));})()""")
    A.reload(); A.wait_for_timeout(2000)
    if A.locator('[data-auth=google]').count(): A.click('[data-auth=google]')
    A.wait_for_timeout(9000); A.keyboard.press('Escape')
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(1000)
    A.click('.sg-b[data-k=users]'); A.wait_for_timeout(500)
    print('head', A.locator('table.users thead').inner_text().replace('\n',' | '))
    print('ctr opts', A.locator('[data-uctr=u2] option').all_inner_texts())
    A.select_option('[data-uctr=u2]','568'); A.wait_for_timeout(1200)
    A.locator('[data-uprojall=u2]').uncheck(); A.wait_for_timeout(1000)
    A.locator('[data-uproj=u2][value=cm]').uncheck(); A.wait_for_timeout(1000)
    print('u2', A.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('cau-mockdb')).docs['users/u2'])"))
    A.locator('table.users').screenshot(path='v80_4.png')
    print('ERRS',errs); b.close()
