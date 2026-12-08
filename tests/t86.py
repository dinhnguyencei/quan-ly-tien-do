from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_page(viewport={'width':1440,'height':860}); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    A.on('dialog', lambda d: d.accept())
    A.goto(URL); A.wait_for_timeout(4000); A.keyboard.press('Escape')
    A.click('#tabs button[data-tab=table]'); A.wait_for_timeout(1200)
    t='#tab-table table.grid'
    print('dt', A.locator(f'{t}.dt').count(), A.locator(f'{t} th.dt-th').count())
    col=lambda: [r.inner_text() for r in A.locator(f'{t} tbody tr td:nth-child(3)').all()[:5]]
    first=lambda: [r.inner_text().strip() for r in A.locator(f'{t} tbody tr td:nth-child(3)').all()[:4]]
    print('before', first())
    hdr=A.locator(f'{t} thead th.dt-th', has_text='Mã').first; hdr.click(); A.wait_for_timeout(300); print('asc', first())
    hdr.click(); A.wait_for_timeout(300); print('desc', first())
    print('count', A.locator('#tab-table .dt-count').first.inner_text())
    # vẽ lại (đổi bộ lọc) → giữ sắp xếp
    A.click('#tabs button[data-tab=summary]'); A.click('#tabs button[data-tab=table]'); A.wait_for_timeout(800); print('kept', first())
    hdr=A.locator(f'{t} thead th.dt-th', has_text='Mã').first; hdr.click(); A.wait_for_timeout(300); print('unsorted', first())
    A.keyboard.press('/'); print('focus', A.evaluate("document.activeElement.type"))
    A.click('#tabs button[data-tab=tasks]'); A.wait_for_timeout(800)
    A.screenshot(path='v100.png')
    print('ERRS', errs); b.close()
