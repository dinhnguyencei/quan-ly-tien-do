from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html?mock=1'
with sync_playwright() as p:
    b=p.chromium.launch(); A=b.new_page(viewport={'width':1500,'height':1000}); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    A.on('dialog', lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(10000)
    A.keyboard.press('Escape')
    A.evaluate("window.__app.useBridge ? 0 : 0")
    A.select_option('#bridgeSel','GR1'); A.wait_for_timeout(1500)
    A.click('#tabs button[data-tab=table]'); A.wait_for_timeout(900)
    s=A.locator('select[data-kind=prog]').first; code=s.get_attribute('data-code'); s.select_option('1'); A.wait_for_timeout(1500)
    s=A.locator(f'select[data-kind=sa][data-code="{code}"]'); s.select_option('2'); A.wait_for_timeout(1500)
    A.locator(f'a[data-act=hist][data-code="{code}"]').click(); A.wait_for_timeout(1500)
    print(A.locator('#histBody').inner_text())
    A.keyboard.press('Escape'); A.wait_for_timeout(300)
    A.click('#btnUndo'); A.wait_for_timeout(1500)
    print('db sa', A.evaluate(f"JSON.stringify(JSON.parse(localStorage.getItem('cau-mockdb')).docs['progress/GR1']?.sa?.['{code}'] ?? null)"))
    print('ERRS',errs); b.close()
