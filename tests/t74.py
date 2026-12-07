from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4000); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=staff]'); pg.wait_for_timeout(800)
    with pg.expect_file_chooser() as fc: pg.click('[data-act=psImport]')
    fc.value.set_files('seed_ns.json'); pg.wait_for_timeout(600); pg.click('#impGo'); pg.wait_for_timeout(2500)
    print('offline kpis', pg.locator('.kpis').inner_text().replace('\n',' '))
    pg.reload(); pg.wait_for_timeout(4000); pg.keyboard.press('Escape'); pg.click('#tabs button[data-tab=staff]'); pg.wait_for_timeout(800)
    print('after reload rows', pg.locator('.ps-tbl tbody tr').count())
    pg.fill('#gSearch','Nguyên'); pg.wait_for_timeout(400); print('search', pg.locator('#gRes').inner_text()[:80].replace('\n',' '))
    print('ERRS',errs); b.close()
