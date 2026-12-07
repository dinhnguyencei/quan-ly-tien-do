import shutil, json
from playwright.sync_api import sync_playwright
URL='http://localhost:8766/index.html?mock=1'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1500,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e))); A.on('dialog',lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(2000); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(6000)
    A.select_option('#projSel','ham-cu-mong'); A.wait_for_timeout(5000)
    print('v1', A.evaluate("JSON.stringify(window.__app.S.bridges.HT.config.pre)"), A.evaluate("Object.keys(window.__app.S.bridges.HT.prog)"))
    json.dump({'projects':[{'pid':'ham-cu-mong','file':'ham-cu-mong.json','version':2,'upgrade':{'file':'ham-cu-mong-v2.json','drop':['B0']}}]}, open('/tmp/srv/setup/manifest.json','w'))
    A.reload(); A.wait_for_timeout(9000)
    print('v2', A.evaluate("(window.__app.S.bridges.HT.config.pres||[]).length"), A.evaluate("Object.keys(window.__app.S.bridges.HT.prog)"), A.evaluate("Object.keys(window.__app.S.bridges.HT.wp)"))
    A.reload(); A.wait_for_timeout(7000)
    print('v2 again', A.evaluate("Object.keys(window.__app.S.bridges.HT.prog)"))
    print('ERRS', errs); b.close()
