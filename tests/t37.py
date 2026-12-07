from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html?mock=1'
O='/home/claude/test/v56m_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1600,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e))); A.on('dialog',lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(9000)
    print('A ids', A.evaluate("JSON.stringify(Object.keys(window.__app.S.bridges))"))
    print('proj doc', A.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('cau-mockdb')).docs['project/main'].extraIds)"))
    B=ctx.new_page(); B.on('pageerror',lambda e:errs.append('B '+str(e))); B.on('dialog',lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    B.goto(URL); B.wait_for_timeout(2000)
    if B.locator('[data-auth=google]').count(): B.click('[data-auth=google]')
    B.wait_for_timeout(5000)
    A.select_option('#bridgeSel','ROAD'); A.wait_for_timeout(1000)
    A.click('#tabs button[data-tab=tinput]'); A.wait_for_timeout(500)
    A.click('[data-act=tSub][data-k=k90]'); A.wait_for_timeout(300)
    A.fill('#tD','2026-12-01'); A.fill('#tFrom','Km50+000'); A.fill('#tTo','Km50+800'); A.click('[data-act=tAdd]'); A.wait_for_timeout(2500)
    print('B k90', B.evaluate("JSON.stringify(Object.values(window.__app.S.bridges.ROAD.k90))"))
    print('db k90', A.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('cau-mockdb')).docs['progress/ROAD'].k90)"))
    B.select_option('#bridgeSel','AK'); B.wait_for_timeout(800); B.click('#tabs button[data-tab=t3d]'); B.wait_for_timeout(800)
    B.select_option('.tab.on .cat3d','route'); B.wait_for_timeout(2500); B.screenshot(path=O+'1_route.png')
    B.select_option('#rViewSel','top'); B.wait_for_timeout(1200); B.screenshot(path=O+'2_top.png')
    A.select_option('.tab.on .cat3d','ROAD') if A.locator('.tab.on .cat3d').count() else None
    A.click('#tabs button[data-tab=t3d]'); A.wait_for_timeout(1500); A.screenshot(path=O+'3_road.png')
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(800)
    A.fill('#invEmail','ks9@gmail.com'); A.wait_for_timeout(300); A.locator('.invite').screenshot(path=O+'4_inv.png')
    print('ERRS', errs[:6]); b.close()
