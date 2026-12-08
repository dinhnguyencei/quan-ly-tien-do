from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']); ctx=b.new_context(viewport={'width':1440,'height':860}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    A.goto(URL); A.wait_for_timeout(4000); A.keyboard.press('Escape'); A.wait_for_timeout(400)
    A.screenshot(path='v98_1.png')
    A.click('#tabs button[data-tab=overview]'); A.wait_for_timeout(1200); A.screenshot(path='v98_2.png')
    print('title', A.inner_text('#pageTitle'), '|', A.inner_text('#crumb'))
    A.click('#tabs button[data-tab=ptnhome]'); A.wait_for_timeout(1200); print('title', A.inner_text('#pageTitle'), '|', A.inner_text('#crumb'))
    A.click('#themeBtn'); A.wait_for_timeout(500); A.screenshot(path='v98_3.png')
    A.click('#tabs button[data-tab=samples]'); A.wait_for_timeout(800); A.screenshot(path='v98_4.png')
    A.click('#tabs button[data-tab=model]'); A.wait_for_timeout(2500); A.screenshot(path='v98_5.png')
    A.click('#sbTog'); A.wait_for_timeout(500); A.screenshot(path='v98_6.png')
    A.click('#themeBtn'); A.click('#bellBtn'); A.wait_for_timeout(800); print('bell ->', A.inner_text('#pageTitle'))
    M=ctx.new_page(); M.set_viewport_size({'width':390,'height':800}); M.on('pageerror',lambda e:errs.append('m '+str(e)))
    M.goto(URL); M.wait_for_timeout(4000); M.keyboard.press('Escape'); M.wait_for_timeout(300); M.screenshot(path='v98_7.png')
    M.click('#bnav [data-bt=__more]'); M.wait_for_timeout(500); M.screenshot(path='v98_8.png')
    M.click('#tabs button[data-tab=table]'); M.wait_for_timeout(1000); print('m title', M.inner_text('#pageTitle'), M.evaluate("document.body.classList.contains('drawer-on')"))
    print('ERRS', errs); b.close()
