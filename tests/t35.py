from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html?mock=1'
O='/home/claude/test/v55_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1600,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e))); A.on('dialog',lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(3000)
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(500)
    A.evaluate("document.querySelector('[data-act=tplNew]').click()")
    A.set_input_files('#fileTpl','/home/claude/test/ham.xlsx'); A.wait_for_timeout(1500); A.click('#impGo'); A.wait_for_timeout(7000)
    A.click('#tabs button[data-tab=t3d]'); A.wait_for_timeout(1500); A.screenshot(path=O+'1_3d.png')
    A.select_option('#projSel','main'); A.wait_for_timeout(5000)
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(800)
    pid=A.evaluate("Array.from(document.querySelectorAll('#invProj option')).map(o=>o.value).find(v=>v!=='main')")
    A.fill('#invEmail','ks2@gmail.com'); A.select_option('#invProj',pid); A.wait_for_timeout(1500)
    A.locator('.invite').screenshot(path=O+'2_invite.png')
    print('tunnel list', A.evaluate("Array.from(document.querySelectorAll('.invBr')).map(x=>x.value+'|'+x.parentElement.textContent)"), 'email kept', A.input_value('#invEmail'))
    A.click('[data-act=invAll][data-v="1"]'); A.click('[data-act=invite]'); A.wait_for_timeout(1000)
    print('invite', A.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('cau-mockdb')).docs['invites/ks2@gmail.com'])"))
    A.locator('.invite').screenshot(path=O+'3_invited.png')
    B=ctx.new_page(); B.on('pageerror',lambda e:errs.append('B '+str(e))); B.on('dialog',lambda d: d.accept('ks2@gmail.com') if d.type=='prompt' else d.accept())
    B.evaluate("localStorage.removeItem('cau-proj')") if False else None
    B.goto(URL); B.wait_for_timeout(1000); B.evaluate("localStorage.removeItem('cau-proj')"); B.reload(); B.wait_for_timeout(1200); B.click('[data-auth=google]'); B.wait_for_timeout(5000)
    print('B', B.evaluate("window.__app.ME.role"), B.evaluate("window.__app.S.project.type"), 'ro', B.evaluate("document.body.classList.contains('ro')"))
    print('ERRS', errs); b.close()
