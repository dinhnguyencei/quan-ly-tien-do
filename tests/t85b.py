from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']); ctx=b.new_context(viewport={'width':1440,'height':860}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    A.add_init_script("localStorage.setItem('ui-theme','dark')")
    A.goto(URL); A.wait_for_timeout(4000); A.keyboard.press('Escape'); A.wait_for_timeout(400)
    for i,t in enumerate(['overview','model','table','report','settings','tasks']):
        A.click(f'#tabs button[data-tab={t}]'); A.wait_for_timeout(1800); A.screenshot(path=f'v99_{i}.png')
    print('ERRS', errs); b.close()
