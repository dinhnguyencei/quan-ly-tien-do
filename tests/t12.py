from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html?mock=1'; out='/home/claude/test/v41_'
def dlg(email):
    return lambda d: d.accept(email) if d.type=='prompt' else d.accept()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1440,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e))); A.on('dialog',dlg('admin@gmail.com'))
    A.goto(URL); A.wait_for_timeout(1500); A.screenshot(path=out+'1_login.png')
    A.click('[data-auth=google]'); A.wait_for_timeout(1500)
    A.click('[data-init=empty]'); A.wait_for_timeout(2500)
    print('A role', A.evaluate("window.__app.ME.role"))
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(800)
    A.fill('#invEmail','KySu@gmail.com'); A.fill('#invName','Nguyễn Kỹ Sư'); A.select_option('#invRole','editor')
    A.check('.invBr[value=GR1]'); A.check('.invBr[value=SB]'); A.click('[data-act=invite]'); A.wait_for_timeout(1000)
    A.locator('.invite').screenshot(path=out+'2_invite.png')
    B=ctx.new_page(); B.on('pageerror',lambda e:errs.append('B '+str(e))); B.on('dialog',dlg('kysu@gmail.com'))
    B.goto(URL); B.wait_for_timeout(1200); B.click('[data-auth=google]'); B.wait_for_timeout(2500)
    print('B role', B.evaluate("window.__app && window.__app.ME.role"), B.evaluate("window.__app && window.__app.ME.bridges"))
    B.evaluate("window.__app.use('GR1')"); B.click('#tabs button[data-tab=table]'); B.wait_for_timeout(700)
    B.select_option('select[data-code="C1"][data-kind=prog]','1'); B.wait_for_timeout(1500)
    print('A sees GR1 C1', A.evaluate("JSON.stringify(window.__app.S.bridges.GR1.prog.C1)"))
    # email-registered invited user: pending + note
    C=ctx.new_page(); C.on('pageerror',lambda e:errs.append('C '+str(e))); C.on('dialog',dlg('x'))
    A.fill('#invEmail','vien@gmail.com'); A.select_option('#invRole','viewer'); A.click('[data-act=invite]'); A.wait_for_timeout(600)
    C.goto(URL); C.wait_for_timeout(1200); C.click('[data-auth=register]'); C.fill('[name=name]','Viên'); C.fill('[name=email]','vien@gmail.com'); C.fill('[name=pw]','abcdef'); C.click('#authForm button[type=submit]'); C.wait_for_timeout(1500)
    print('C text:', C.inner_text('#authScreen')[:260].replace('\n',' '))
    A.wait_for_timeout(500); A.screenshot(path=out+'3_users.png', full_page=True)
    A.click('[data-act=qr]'); A.wait_for_timeout(600); A.screenshot(path=out+'4_qr.png')
    print('qr svg', A.locator('.qr svg').count())
    print('ERRS', errs); b.close()
