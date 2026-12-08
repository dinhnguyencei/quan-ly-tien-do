from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']); ctx=b.new_context(viewport={'width':1400,'height':900}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    req=[]; A.on('request', lambda r: req.append(r.url.split('/')[-1]))
    A.goto(URL); A.wait_for_timeout(1200)
    print('early js', [x for x in req if x.endswith('.js')])
    A.wait_for_timeout(5000); A.keyboard.press('Escape')
    print('later js', [x for x in req if x.endswith('.js')])
    A.click('#tabs button[data-tab=model]'); A.wait_for_timeout(2500)
    print('canvas', A.locator('#viewer canvas').count())
    A.screenshot(path='v97_1.png')
    print('ERRS', errs); b.close()
