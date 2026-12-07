from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for W,H,n in [(1600,900,'d'),(1366,768,'l'),(390,844,'m')]:
        pg=b.new_page(viewport={'width':W,'height':H}, is_mobile=(n=='m')); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
        pg.goto('file:///home/claude/cau-app/dist/index.html'); pg.wait_for_timeout(2500); pg.keyboard.press('Escape')
        pg.evaluate("window.__app.use('GR1')"); pg.click('#tabs button[data-tab=overview]'); pg.wait_for_timeout(900)
        pg.screenshot(path=f'/home/claude/test/v46_{n}.png', full_page=(n=='m'))
        if n=='d':
            pg.evaluate("window.__app.use('SB')"); pg.wait_for_timeout(800); pg.screenshot(path='/home/claude/test/v46_sb.png')
        print(n, errs, pg.evaluate("document.documentElement.scrollHeight"))
        pg.close()
    b.close()
