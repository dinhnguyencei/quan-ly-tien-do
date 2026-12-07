from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html?mock=1'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1500,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e))); ANS={'v':'admin@gmail.com'}; A.on('dialog',lambda d: d.accept(ANS['v']) if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(2000); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(6000)
    print('opts', A.evaluate("Array.from(document.querySelectorAll('#projSel option')).map(o=>o.value+':'+o.textContent)"))
    A.select_option('#projSel','ham-cu-mong'); A.wait_for_timeout(5000)
    print('type', A.evaluate("window.__app.S.project.type"), A.evaluate("window.__app.S.bridges.HT.config.blocks.length"), A.title())
    # delete project then reload -> must not recreate
    A.select_option('#projSel','main'); A.wait_for_timeout(5000)
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(600)
    ANS['v']='XOA'
    A.click('[data-act=projDel]'); A.wait_for_timeout(1500)
    A.reload(); A.wait_for_timeout(7000)
    print('after delete+reload', A.evaluate("Array.from(document.querySelectorAll('#projSel option')).map(o=>o.value)"))
    print('ERRS', errs); b.close()
