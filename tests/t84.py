from playwright.sync_api import sync_playwright
URL='http://localhost:8766/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']); ctx=b.new_context(viewport={'width':1400,'height':900}); A=ctx.new_page(); errs=[]; csp=[]
    A.on('pageerror',lambda e:errs.append(str(e))); A.on('console', lambda m: csp.append(m.text[:160]) if 'Content Security Policy' in m.text or 'Refused' in m.text else None)
    A.goto(URL); A.wait_for_timeout(5000); A.keyboard.press('Escape')
    for t in ['summary','model','report','settings','ptnhome','samples','equip']:
        A.click(f'#tabs button[data-tab={t}]'); A.wait_for_timeout(1200)
    print('canvas', A.locator('#viewer canvas').count())
    A.click('#tabs button[data-tab=equip]'); A.wait_for_timeout(500)
    # in phiếu: báo cáo tháng
    A.click('#tabs button[data-tab=ptnhome]'); A.wait_for_timeout(800)
    with ctx.expect_page() as pp: A.click('[data-act=phRep][data-k=print]')
    pw=pp.value; pw.wait_for_timeout(800); print('print h1', pw.locator('h1').inner_text()[:40]); pw.close()
    A.goto(URL+'?mock=1'); A.wait_for_timeout(3000)
    print('CSP', csp[:8]); print('ERRS', errs); b.close()
