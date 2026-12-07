from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html?mock=1'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1440,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e))); A.on('console', lambda m: print('Ac', m.text[:400]) if 'SETPROJ' in m.text else None); A.on('dialog',lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(2500)
    B=ctx.new_page(); B.on('pageerror',lambda e:errs.append('B '+str(e))); B.on('console', lambda m: print('Bc', m.text[:150])); B.on('dialog',lambda d: d.accept('admin2@gmail.com') if d.type=='prompt' else d.accept())
    B.goto(URL); B.wait_for_timeout(1200); B.click('[data-auth=google]'); B.wait_for_timeout(2500)
    B.evaluate("new MutationObserver(()=>console.log('TOAST '+document.getElementById('toast').textContent)).observe(document.getElementById('toast'),{childList:true,characterData:true,subtree:true})")
    B.evaluate('window.__dbg=1')
    print('B ids before', B.evaluate("Array.from(document.querySelectorAll('#bridgeSel option')).map(o=>o.value)"))
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(600)
    A.set_input_files('#fileTpl','/home/claude/test/v43_moi.xlsx'); A.wait_for_timeout(1200); A.click('#impGo'); A.wait_for_timeout(6000)
    print('A ids', A.evaluate("Array.from(document.querySelectorAll('#bridgeSel option')).map(o=>o.value)"), A.title())
    B.wait_for_timeout(7000); print('db proj ids', B.evaluate("JSON.parse(localStorage.getItem('cau-mockdb')).docs['project/main'].bridgeIds"))
    print('B SB saSec', B.evaluate("window.__app.S.bridges.SB.config.supports[0].saSec"), 'B CT1 cfg', B.evaluate("!!window.__app.S.bridges.CT1"))
    print('B ids after', B.evaluate("Array.from(document.querySelectorAll('#bridgeSel option')).map(o=>o.value)"), B.title())
    A.evaluate("window.__app.use('A1')"); A.click('#tabs button[data-tab=table]'); A.wait_for_timeout(600)
    A.select_option('select[data-code="C1"][data-kind=prog]','1'); A.wait_for_timeout(1500)
    print('B sees A1 C1', B.evaluate("JSON.stringify(window.__app.S.bridges.A1.prog.C1||null)"))
    print('ERRS', errs); b.close()
