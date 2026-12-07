from playwright.sync_api import sync_playwright
O='/home/claude/test/v64_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':1000}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4000); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(800)
    pg.select_option('[data-cf=girderType]','superT'); pg.wait_for_timeout(600)
    f=pg.locator('[data-pfmt="0"]'); old=f.input_value(); f.fill('M1-C01'); f.press('Tab'); pg.wait_for_timeout(800)
    print('old',old,'new range',pg.locator('[data-pfmt="0"]').locator('xpath=..').inner_text())
    s=pg.locator('[data-k=segs] >> nth=1'); s.fill('5'); s.press('Tab'); pg.wait_for_timeout(800)
    pg.locator('[data-pdasup] >> nth=0').check(); pg.wait_for_timeout(600)
    sel=pg.locator('[data-pdapile] >> nth=0'); opts=sel.locator('option').all_inner_texts(); sel.select_option(opts[2]); pg.wait_for_timeout(600)
    print('pda sel', pg.locator('[data-pdapile] >> nth=0').input_value())
    pg.screenshot(path=O+'1.png', full_page=True)
    pg.click('#tabs button[data-tab=model]'); pg.wait_for_timeout(2500); pg.screenshot(path=O+'2.png')
    
    print('ERRS',errs); b.close()
