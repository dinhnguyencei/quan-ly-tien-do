from playwright.sync_api import sync_playwright
O='/home/claude/test/v81_'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1500,'height':1000}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(3500); pg.keyboard.press('Escape')
    pg.select_option('#bridgeSel','SB'); pg.wait_for_timeout(1500)
    pg.click('#tabs button[data-tab=table]'); pg.wait_for_timeout(900)
    cnt=lambda: pg.evaluate("Object.values(window.__app.S.bridges.SB.prog).filter(e=>e.done).length")
    print('prog0', cnt(), 'undo', pg.locator('#btnUndo').inner_text())
    # shift select
    cbs=pg.locator('input[data-sel]'); cbs.nth(0).click(); cbs.nth(5).click(modifiers=['Shift']); pg.wait_for_timeout(300)
    print('sel', pg.locator('.bulk b').first.inner_text())
    pg.fill('#bulkDate','2026-11-20'); pg.click('[data-act=bulk][data-k=done]'); pg.wait_for_timeout(900)
    print('prog1', cnt(), pg.locator('#btnUndo').inner_text())
    # SA không đạt on first pile
    s=pg.locator('select[data-kind=sa]').first; s.select_option('2'); pg.wait_for_timeout(800)
    code=s.get_attribute('data-code'); print('sa', code, pg.evaluate(f"JSON.stringify(window.__app.S.bridges.SB.sa['{code}'])"))
    # undo twice
    pg.click('#btnUndo'); pg.wait_for_timeout(700); print('after undo1 sa', pg.evaluate(f"JSON.stringify(window.__app.S.bridges.SB.sa['{code}']||null)"))
    pg.click('#btnUndo'); pg.wait_for_timeout(700); print('after undo2 prog', cnt(), pg.locator('#btnUndo').inner_text())
    # grid: mark a cap without piles to cause logic issue
    pg.click('[data-act=tview][data-k=grid]'); pg.wait_for_timeout(600)
    cells=pg.locator('td.gc[data-codes*="-BE"]'); cells.nth(1).click(); pg.wait_for_timeout(1200)
    print('logic', pg.locator('.lg-box summary').inner_text() if pg.locator('.lg-box').count() else 'none')
    pg.locator('#tableArea').screenshot(path=O+'1.png')
    pg.click('#tabs button[data-tab=overview]'); pg.wait_for_timeout(600)
    pg.click('#tabs button[data-tab=table]'); pg.wait_for_timeout(600)
    pg.click('[data-act=tview][data-k=list]')
    print('ERRS',errs); b.close()
