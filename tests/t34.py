from playwright.sync_api import sync_playwright
O='/home/claude/test/v53_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.goto('file:///home/claude/cau-app/dist/index.html'); pg.wait_for_timeout(2000); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('[data-act=tplNew]').click()")
    pg.set_input_files('#fileTpl','/home/claude/test/ham.xlsx'); pg.wait_for_timeout(1500); pg.click('#impGo'); pg.wait_for_timeout(3500)
    pg.click('#tabs button[data-tab=tinput]'); pg.wait_for_timeout(500)
    for k in ['wp','lining']:
        pg.click(f'[data-act=tSub][data-k={k}]'); pg.wait_for_timeout(300)
        pg.select_option('#tR1','B1'); pg.select_option('#tR2','B10' if k=='lining' else 'B13'); pg.click('[data-act=tRange]'); pg.wait_for_timeout(400)
    pg.click('[data-act=tGo][data-code=B10]'); pg.wait_for_timeout(1500)
    pg.click('[data-act=tWin][data-v="150"]'); pg.wait_for_timeout(1200); pg.screenshot(path=O+'1.png'); pg.click('[data-act=tWin][data-v="0"]'); pg.wait_for_timeout(1200); pg.screenshot(path=O+'2.png')
    print('zone', pg.evaluate("window.__app && 1"))
    print('ERRS', errs); b.close()
