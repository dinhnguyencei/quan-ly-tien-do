from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']); errs=[]
    for (w,h,tag,dark) in [(1920,1080,'fhd',0),(1366,768,'hd',1),(390,800,'m',0)]:
        ctx=b.new_context(viewport={'width':w,'height':h}); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
        if dark: A.add_init_script("localStorage.setItem('theme','dark')")
        A.goto('http://localhost:8765/index.html'); A.wait_for_timeout(2500); A.keyboard.press('Escape')
        A.evaluate("document.querySelector('#tabs button[data-tab=summary]').click()"); A.wait_for_timeout(800)
        A.evaluate("document.querySelector('[data-act=routeOpen]').click()"); A.wait_for_timeout(7000)
        A.screenshot(path=f'v109_route_{tag}.png'); ctx.close()
    print('ERRS',errs); b.close()
