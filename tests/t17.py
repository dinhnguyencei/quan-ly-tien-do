from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1440,'height':900}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    def dlg(d):
        d.accept('XOA') if d.type=='prompt' else d.accept()
    pg.on('dialog',dlg)
    pg.goto(URL); pg.wait_for_timeout(2500); pg.keyboard.press('Escape')
    g1=pg.evaluate("Object.keys(window.__app.S.bridges.GR1.prog).length")
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(500)
    pg.evaluate("document.querySelector('[data-act=tplNew]').click()")  # sets mode, opens file chooser (ignored)
    pg.set_input_files('#fileTpl','/home/claude/test/v43_moi.xlsx'); pg.wait_for_timeout(1200)
    print('dlg title', pg.inner_text('#dlgHelp h3'))
    pg.click('#impGo'); pg.wait_for_timeout(3500)
    print('proj opts', pg.evaluate("Array.from(document.querySelectorAll('#projSel option')).map(o=>o.textContent)"))
    print('bridges', pg.evaluate("Array.from(document.querySelectorAll('#bridgeSel option')).map(o=>o.value)"), 'SB prog (new proj, fresh)', pg.evaluate("Object.keys(window.__app.S.bridges.SB.prog).length"))
    pg.screenshot(path='/home/claude/test/v44_1_new.png')
    pg.select_option('#projSel', 'main'); pg.wait_for_timeout(3000)
    print('back main bridges', len(pg.evaluate("Array.from(document.querySelectorAll('#bridgeSel option')).map(o=>o.value)")), 'GR1 prog same', pg.evaluate("Object.keys(window.__app.S.bridges.GR1.prog).length")==g1)
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(500)
    pg.locator('.card.imp').screenshot(path='/home/claude/test/v44_2_list.png')
    pg.click('[data-act=projDel]'); pg.wait_for_timeout(1000)
    print('after delete opts', pg.evaluate("Array.from(document.querySelectorAll('#projSel option')).map(o=>o.textContent)"))
    print('ERRS', errs); b.close()
