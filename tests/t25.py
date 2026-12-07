from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch()
    for W,n,z in [(1820,'w',1.25),(1440,'d',1),(1280,'z',1.25),(390,'m',1)]:
        c=b.new_context(viewport={'width':int(W/z),'height':700}, device_scale_factor=z, is_mobile=(n=='m')); pg=c.new_page(); pg.on('dialog',lambda d:d.accept())
        pg.goto('file:///home/claude/cau-app/dist/index.html'); pg.wait_for_timeout(1500); pg.keyboard.press('Escape')
        pg.click('#tabs button[data-tab=daily]'); pg.wait_for_timeout(500)
        pg.locator('.dy-bar').screenshot(path=f'/home/claude/test/v491_{n}.png'); c.close()
    b.close()
