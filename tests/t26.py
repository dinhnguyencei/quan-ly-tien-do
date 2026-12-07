from playwright.sync_api import sync_playwright
O='/home/claude/test/v50_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1600,'height':900}, accept_downloads=True); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.goto('file:///home/claude/cau-app/dist/index.html'); pg.wait_for_timeout(2500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('[data-act=tplNew]').click()")
    pg.set_input_files('#fileTpl','/home/claude/test/ham.xlsx'); pg.wait_for_timeout(1500)
    pg.screenshot(path=O+'1_preview.png'); print('prev:', pg.inner_text('.imp-prev')[:700].replace('\n',' | '))
    pg.click('#impGo'); pg.wait_for_timeout(4000)
    print('proj', pg.evaluate("window.__app.S.project.type"), pg.evaluate("Array.from(document.querySelectorAll('#tabs button:not([hidden])')).map(b=>b.textContent)"))
    pg.screenshot(path=O+'2_over.png')
    # input: add lining & wp blocks, CTB, BTMD
    pg.click('#tabs button[data-tab=tinput]'); pg.wait_for_timeout(600)
    for k,a,z,d in [('wp','B1','B12','2026-11-10'),('lining','B1','B10','2026-11-15'),('wp','B13','B18','2026-11-25'),('lining','B11','B14','2026-11-28')]:
        pg.select_option('#tBk',k); pg.select_option('#tB1',a); pg.select_option('#tB2',z); pg.fill('#tBd',d); pg.click('[data-act=tBulk]'); pg.wait_for_timeout(400)
    for k,d,f,t in [('ctb','2026-11-20','Km1+546,29','Km1+650'),('ctb','2026-11-26','1+650','1+780'),('btmd','2026-12-01','Km1+560','Km1+640'),('btmd','2026-12-03','Km1+640','Km1+700')]:
        pg.select_option('#tK',k); pg.fill('#tD',d); pg.fill('#tFrom',f); pg.fill('#tTo',t); pg.click('[data-act=tAdd]'); pg.wait_for_timeout(400)
    pg.screenshot(path=O+'3_input.png')
    pg.click('#tabs button[data-tab=tover]'); pg.wait_for_timeout(800); pg.screenshot(path=O+'4_over.png', full_page=True)
    pg.click('#tabs button[data-tab=t3d]'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'5_3d_all.png')
    pg.click('[data-act=tWin][data-v="150"]'); pg.wait_for_timeout(1200); pg.screenshot(path=O+'6_3d_150.png')
    pg.click('[data-act=tView][data-v=portal]'); pg.wait_for_timeout(1000); pg.screenshot(path=O+'7_3d_portal.png')
    pg.click('#tabs button[data-tab=daily]'); pg.wait_for_timeout(600); pg.click('[data-act=dyQuick][data-k="7"]'); pg.wait_for_timeout(500); pg.screenshot(path=O+'8_daily.png')
    pg.click('#tabs button[data-tab=report]'); pg.wait_for_timeout(600); pg.click('[data-act=rpPer][data-k=month]'); pg.wait_for_timeout(600); pg.screenshot(path=O+'9_report.png', full_page=True)
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(600); pg.screenshot(path=O+'10_settings.png')
    with pg.expect_download() as d: pg.click('[data-act=xlsx]')
    d.value.save_as(O+'x.xlsx')
    pg.reload(); pg.wait_for_timeout(3000); print('after reload type', pg.evaluate("window.__app.S.project.type"), pg.evaluate("Object.keys(window.__app.S.bridges.HT.ctb).length"))
    pg.select_option('#projSel','main'); pg.wait_for_timeout(3000); print('back to bridges', pg.evaluate("window.__app.S.project.type||'bridge'"), pg.evaluate("Array.from(document.querySelectorAll('#tabs button:not([hidden])')).length"))
    print('ERRS', errs); b.close()
