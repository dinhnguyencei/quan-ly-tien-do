from playwright.sync_api import sync_playwright
O='/home/claude/test/v51_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.goto('file:///home/claude/cau-app/dist/index.html'); pg.wait_for_timeout(2000); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('[data-act=tplNew]').click()")
    pg.set_input_files('#fileTpl','/home/claude/test/ham.xlsx'); pg.wait_for_timeout(1500); pg.click('#impGo'); pg.wait_for_timeout(3500)
    pg.click('#tabs button[data-tab=tinput]'); pg.wait_for_timeout(500)
    # wp range
    pg.click('[data-act=tSub][data-k=wp]'); pg.wait_for_timeout(400)
    pg.select_option('#tR1','B1'); pg.select_option('#tR2','B30'); pg.fill('#tRd','2026-11-20'); pg.click('[data-act=tRange]'); pg.wait_for_timeout(500)
    pg.screenshot(path=O+'1_wp.png', full_page=True)
    pg.click('[data-act=tSub][data-k=lining]'); pg.wait_for_timeout(400)
    pg.select_option('#tR1','B1'); pg.select_option('#tR2','B22'); pg.fill('#tRd','2026-11-25'); pg.click('[data-act=tRange]'); pg.wait_for_timeout(500)
    pg.select_option('#tSegSel','1'); pg.wait_for_timeout(400); pg.select_option('select[data-tst=lining][data-code=B23]','1'); pg.wait_for_timeout(400)
    pg.screenshot(path=O+'2_lining.png', full_page=True)
    for k in ['ctb','btmd']:
        pg.click(f'[data-act=tSub][data-k={k}]'); pg.wait_for_timeout(400)
        for d,f,t in ([('2026-11-26','Km1+546,29','Km1+700'),('2026-11-28','','Km1+820')] if k=='ctb' else [('2026-12-02','Km1+560','Km1+680')]):
            pg.fill('#tD',d); 
            if f: pg.fill('#tFrom',f)
            pg.fill('#tTo',t); pg.click(f'[data-act=tAdd]'); pg.wait_for_timeout(400)
    pg.click('[data-act=tSub][data-k=ctb]'); pg.wait_for_timeout(400)
    pg.fill('input[data-tseg][data-f=to] >> nth=0','Km1+830'); pg.keyboard.press('Tab'); pg.wait_for_timeout(400)
    pg.screenshot(path=O+'3_ctb.png', full_page=True)
    print('ctb', pg.evaluate("JSON.stringify(Object.values(window.__app.S.bridges.HT.ctb).map(e=>[e.date,e.from,e.to]))"))
    pg.click('#tabs button[data-tab=t3d]'); pg.wait_for_timeout(1200); pg.screenshot(path=O+'4_all.png')
    pg.click('[data-act=tWin][data-v="150"]'); pg.wait_for_timeout(1200); pg.screenshot(path=O+'5_150.png')
    pg.select_option('#tViewSel','section'); pg.wait_for_timeout(1000); pg.screenshot(path=O+'6_section.png')
    pg.screenshot(path=O+'7_section_full.png')
    pg.click('[data-act=tWin][data-v="60"]'); pg.wait_for_timeout(500); pg.select_option('#tViewSel','iso'); pg.wait_for_timeout(1000); pg.screenshot(path=O+'8_60.png')
    print('ERRS', errs); b.close()
