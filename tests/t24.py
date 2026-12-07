import openpyxl
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1600,'height':900}, accept_downloads=True); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.goto('file:///home/claude/cau-app/dist/index.html'); pg.wait_for_timeout(2500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=daily]'); pg.wait_for_timeout(600)
    print('today', pg.inner_text('.dy-kpis').replace('\n',' | '))
    pg.click('[data-act=dyQuick][data-k="7"]'); pg.wait_for_timeout(600)
    print('7d', pg.inner_text('.dy-kpis').replace('\n',' | '))
    pg.screenshot(path='/home/claude/test/v49_daily.png')
    with pg.expect_download() as d: pg.click('[data-act=dyXlsx]')
    d.value.save_as('/home/claude/test/v49.xlsx'); ws=openpyxl.load_workbook('/home/claude/test/v49.xlsx').active
    print('xlsx rows', ws.max_row, [c.value for c in ws[4]], [c.value for c in ws[5]])
    pg.evaluate("document.body.classList.add('print-daily')"); pg.emulate_media(media='print'); pg.pdf(path='/home/claude/test/v49.pdf') if False else None
    pg.emulate_media(media='print'); pg.screenshot(path='/home/claude/test/v49_print.png'); pg.emulate_media(media='screen'); pg.evaluate("document.body.classList.remove('print-daily')")
    pg.click('[data-act=dyMode][data-k=all]'); pg.wait_for_timeout(600); print('all', pg.inner_text('.dy-kpis').replace('\n',' | '))
    print(errs); b.close()
