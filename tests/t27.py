from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html?mock=1'
def H(email):
    return lambda d: d.accept(email) if d.type=='prompt' else d.accept()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1500,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e))); A.on('dialog',H('admin@gmail.com'))
    A.goto(URL); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(3000)
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(500)
    A.evaluate("document.querySelector('[data-act=tplNew]').click()")
    A.set_input_files('#fileTpl','/home/claude/test/ham.xlsx'); A.wait_for_timeout(1500); A.click('#impGo'); A.wait_for_timeout(7000)
    print('A', A.evaluate("window.__app.S.project.type"), A.evaluate("window.__app.S.bridges.HT.config.blocks.length"), A.evaluate("JSON.stringify(window.__app.S.bridges.HT.prog)"))
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(600)
    A.fill('#invEmail','ks@gmail.com'); A.select_option('#invRole','editor'); A.check('.invBr >> nth=0'); A.click('[data-act=invite]'); A.wait_for_timeout(800)
    B=ctx.new_page(); B.on('pageerror',lambda e:errs.append('B '+str(e))); B.on('dialog',H('ks@gmail.com'))
    B.goto(URL); B.wait_for_timeout(1200); B.click('[data-auth=google]'); B.wait_for_timeout(4000)
    print('B', B.evaluate("window.__app.ME.role"), B.evaluate("window.__app.S.project.type"), B.evaluate("document.body.classList.contains('ro')"))
    B.click('#tabs button[data-tab=tinput]'); B.wait_for_timeout(700)
    B.click('[data-act=tSub][data-k=ctb]'); B.wait_for_timeout(300); B.fill('#tD','2026-12-04'); B.fill('#tFrom','Km1+546,29'); B.fill('#tLen','45'); B.click('[data-act=tAdd]'); B.wait_for_timeout(600)
    B.click('[data-act=tSub][data-k=lining]'); B.wait_for_timeout(300); B.select_option('#tR1','B1'); B.select_option('#tR2','B3'); B.fill('#tRd','2026-12-03'); B.click('[data-act=tRange]'); B.wait_for_timeout(1800)
    print('A sees ctb', A.evaluate("JSON.stringify(Object.values(window.__app.S.bridges.HT.ctb))"), 'lining B2', A.evaluate("JSON.stringify(window.__app.S.bridges.HT.prog.B2)"))
    A.click('#tabs button[data-tab=logs]'); A.wait_for_timeout(1000); print('logs', A.locator('#tab-logs tbody tr').count(), A.inner_text('#tab-logs tbody tr >> nth=0')[:160].replace('\n',' '))
    print('ERRS', errs); b.close()
