from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for (w,h,tag) in [(1920,1080,'fhd'),(1768,950,'u'),(1366,768,'hd'),(390,800,'m')]:
        ctx=b.new_context(viewport={'width':w,'height':h}); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
        A.goto('http://localhost:8765/index.html?mock=1'); A.wait_for_timeout(2500); A.screenshot(path=f'v111_login_{tag}.png'); ctx.close()
    print('ERRS',errs); b.close()
