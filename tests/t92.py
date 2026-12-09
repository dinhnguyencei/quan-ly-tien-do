from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for (w,h,tag) in [(1920,1080,'fhd'),(1366,768,'hd'),(390,800,'m')]:
        ctx=b.new_context(viewport={'width':w,'height':h},accept_downloads=True); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
        A.goto('http://localhost:8765/index.html'); A.wait_for_timeout(2500); A.keyboard.press('Escape')
        A.evaluate("document.querySelector('#tabs button[data-tab=table]').click()"); A.wait_for_timeout(1200)
        print(tag,'bulk visible before', A.is_visible('#tableArea .bulk'), 'tbl h', A.eval_on_selector('#tableArea .tbl-wrap','e=>e.getBoundingClientRect().height'))
        A.screenshot(path=f'v105_table_{tag}.png')
        A.click('#tableArea [data-sel]'); A.wait_for_timeout(300); A.click('#tableArea tbody tr:nth-child(3) [data-sel]'); A.wait_for_timeout(300)
        print(tag,'bulk visible after', A.is_visible('#tableArea .bulk'))
        A.click('.xp-menu summary'); A.wait_for_timeout(200)
        A.screenshot(path=f'v105_tablesel_{tag}.png')
        with A.expect_download() as d: A.click('.xp-list [data-act=csv]')
        print('dl', d.value.suggested_filename, 'menu open', A.eval_on_selector('.xp-menu','e=>e.open'))
        ctx.close()
    print('ERRS',errs); b.close()
