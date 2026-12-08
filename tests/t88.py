from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader']); ctx=b.new_context(viewport={'width':1440,'height':900}, accept_downloads=True); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    A.on('dialog', lambda d: d.accept())
    A.goto(URL); A.wait_for_timeout(4000); A.keyboard.press('Escape')
    A.click('#tabs button[data-tab=report]'); A.wait_for_timeout(2500)
    txt=A.locator('#tab-report').inner_text(); print('report len', len(txt), txt[:120].replace('\n',' | '))
    btns=[x.get_attribute('data-act') for x in A.locator('#tab-report [data-act]').all()]; print('acts', sorted(set(btns))[:30])
    for k in ['rpWeek','rpMonth','rpAll']:
        if A.locator(f'[data-act={k}]').count(): A.click(f'[data-act={k}]'); A.wait_for_timeout(500)
    for act in ['rpXlsx','reportXlsx','xlsxReport']:
        if A.locator(f'#tab-report [data-act={act}]').count():
            with A.expect_download() as dd: A.click(f'#tab-report [data-act={act}]')
            print('xlsx', dd.value.suggested_filename)
    A.screenshot(path='v101.png')
    print('ERRS', errs); b.close()
