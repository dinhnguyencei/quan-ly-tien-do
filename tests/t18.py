from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html?mock=1'
def H(email):
    return lambda d: d.accept(email) if d.type=='prompt' else d.accept()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1440,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e))); A.on('dialog',H('admin@gmail.com'))
    A.goto(URL); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(3000)
    A.evaluate("window.__app.use('GR1')"); A.click('#tabs button[data-tab=table]'); A.wait_for_timeout(500)
    A.select_option('select[data-code="C1"][data-kind=prog]','1'); A.wait_for_timeout(800)
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(500)
    A.evaluate("document.querySelector('[data-act=tplNew]').click()")
    A.set_input_files('#fileTpl','/home/claude/test/v43_moi.xlsx'); A.wait_for_timeout(1200); A.click('#impGo'); A.wait_for_timeout(6000)
    print('A proj', A.evaluate("Array.from(document.querySelectorAll('#projSel option')).map(o=>o.value)"), A.evaluate("Array.from(document.querySelectorAll('#bridgeSel option')).map(o=>o.value)"))
    # invite editor for A1 of new project
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(600)
    A.fill('#invEmail','ks@gmail.com'); A.select_option('#invRole','editor'); A.check('.invBr >> nth=0'); A.click('[data-act=invite]'); A.wait_for_timeout(800)
    print('invite', A.evaluate("JSON.parse(localStorage.getItem('cau-mockdb')).docs['invites/ks@gmail.com'].bridges"))
    B=ctx.new_page(); B.on('pageerror',lambda e:errs.append('B '+str(e))); B.on('dialog',H('ks@gmail.com'))
    B.goto(URL); B.wait_for_timeout(1200); B.click('[data-auth=google]'); B.wait_for_timeout(3500)
    print('B role', B.evaluate("window.__app.ME.role"), 'proj', B.evaluate("document.getElementById('projSel').value"), 'bridges', B.evaluate("Array.from(document.querySelectorAll('#bridgeSel option')).map(o=>o.value)"))
    B.evaluate("window.__app.use('A1')"); B.click('#tabs button[data-tab=table]'); B.wait_for_timeout(600)
    print('B ro?', B.evaluate("document.body.classList.contains('ro')"))
    B.select_option('select[data-code="C1"][data-kind=prog]','1'); B.wait_for_timeout(1500)
    print('A sees', A.evaluate("JSON.stringify(window.__app.S.bridges.A1.prog.C1||null)"))
    B.evaluate("window.__app.use('SB')"); B.wait_for_timeout(500); print('B ro on SB', B.evaluate("document.body.classList.contains('ro')"))
    # B switch to main project: viewer there (cannot edit)
    B.select_option('#projSel','main'); B.wait_for_timeout(4000)
    print('B main bridges', len(B.evaluate("Array.from(document.querySelectorAll('#bridgeSel option')).map(o=>o.value)")), 'GR1 C1', B.evaluate("JSON.stringify(window.__app.S.bridges.GR1.prog.C1||null)"), 'ro', B.evaluate("window.__app.use('GR1'), document.body.classList.contains('ro')"))
    A.click('#tabs button[data-tab=logs]'); A.wait_for_timeout(800); print('A logs rows', A.locator('#tab-logs tbody tr').count())
    print('ERRS', errs); b.close()
