from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for (w,h,tag) in [(1920,1080,'fhd'),(1366,768,'hd'),(390,800,'m')]:
        ctx=b.new_context(viewport={'width':w,'height':h}); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
        A.goto('http://localhost:8765/index.html'); A.wait_for_timeout(500); A.screenshot(path=f'v110_cover_{tag}.png')
        A.wait_for_timeout(2500); print(tag,'cover gone', A.query_selector('#cover') is None)
        A.goto('http://localhost:8765/index.html?mock=1'); A.wait_for_timeout(2500); A.screenshot(path=f'v110_login_{tag}.png')
        ctx.close()
    print('ERRS',errs); b.close()
