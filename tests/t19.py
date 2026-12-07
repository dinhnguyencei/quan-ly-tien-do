from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    c=b.new_context(viewport={'width':390,'height':844},is_mobile=True); pg=c.new_page(); pg.on('dialog',lambda d:d.accept())
    pg.goto('file:///home/claude/cau-app/dist/index.html'); pg.wait_for_timeout(2500); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.screenshot(path='/home/claude/test/v44_mobile.png'); b.close()
