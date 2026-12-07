from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(accept_downloads=True); pg=ctx.new_page(); pg.on('dialog',lambda d:d.accept())
    pg.goto('file:///home/claude/cau-app/dist/index.html'); pg.wait_for_timeout(2000); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('[data-act=tplNew]').click()")
    pg.set_input_files('#fileTpl','/home/claude/test/ham.xlsx'); pg.wait_for_timeout(1500); pg.click('#impGo'); pg.wait_for_timeout(3500)
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(500)
    with pg.expect_download() as d: pg.click('[data-act=tplCur]')
    d.value.save_as('/home/claude/pkg/du-an-ham-cu-mong.xlsx'); b.close()
