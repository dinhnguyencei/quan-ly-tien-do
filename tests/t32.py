from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html?mock=1'
O='/home/claude/test/v52_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1600,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e))); A.on('dialog',lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(2000); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(6000)
    A.select_option('#projSel','ham-cu-mong'); A.wait_for_timeout(5000)
    print('blocks', A.evaluate("JSON.stringify(window.__app.S.bridges.HT.config.pres)"), A.evaluate("Object.keys(window.__app.S.bridges.HT.prog)"))
    A.click('#tabs button[data-tab=tover]'); A.wait_for_timeout(800); A.screenshot(path=O+'1_over.png')
    A.click('#tabs button[data-tab=t3d]'); A.wait_for_timeout(1500); A.screenshot(path=O+'2_all.png')
    A.click('[data-act=tWin][data-v="150"]'); A.wait_for_timeout(1200); A.screenshot(path=O+'3_150_quarter.png')
    A.click('[data-act=tCutM][data-v=half]'); A.wait_for_timeout(800); A.screenshot(path=O+'4_half.png')
    A.click('[data-tnav=pan]'); A.click('[data-tnav=left]'); A.click('[data-tnav=in]'); A.wait_for_timeout(800); A.screenshot(path=O+'5_nav.png')
    A.click('#tabs button[data-tab=tinput]'); A.wait_for_timeout(600); A.click('[data-act=tSub][data-k=lining]'); A.wait_for_timeout(500); A.screenshot(path=O+'6_input.png', full_page=True)
    print('ERRS', errs); b.close()
