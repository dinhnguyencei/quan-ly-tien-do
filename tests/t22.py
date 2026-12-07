from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.goto(URL); pg.wait_for_timeout(2500); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.screenshot(path='/home/claude/test/v48_sum.png', full_page=True)
    pg.click('#tabs button[data-tab=report]'); pg.wait_for_timeout(600)
    pg.click('[data-act=rpPer][data-k=week]'); pg.wait_for_timeout(600)
    print('week', pg.inner_text('.rp-pl'), pg.inner_text('.rp-head .r').replace('\n',' | '))
    pg.click('[data-act=rpPrev]'); pg.wait_for_timeout(600); print('prev', pg.inner_text('.rp-pl'), pg.input_value('#viewDate'))
    pg.click('[data-act=rpPer][data-k=day]'); pg.wait_for_timeout(500); print('day', pg.inner_text('.rp-pl'))
    pg.click('[data-act=rpPer][data-k=month]'); pg.wait_for_timeout(500); pg.click('[data-act=rpPrev]'); pg.wait_for_timeout(500); print('month', pg.inner_text('.rp-pl'), pg.input_value('#viewDate'))
    pg.screenshot(path='/home/claude/test/v48_rep.png')
    pg.click('[data-act=rpPer][data-k=custom]'); pg.wait_for_timeout(500); print('custom inputs', pg.locator('#rpFrom').count())
    print(errs); b.close()
