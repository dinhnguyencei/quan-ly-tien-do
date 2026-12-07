from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for W,H,n in [(1600,900,'d'),(390,844,'m')]:
        c=b.new_context(viewport={'width':W,'height':H}, is_mobile=(n=='m')); A=c.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
        A.on('dialog',lambda d: d.accept('admin.lasxd@gmail.com') if d.type=='prompt' else d.accept())
        A.goto('file:///home/claude/cau-app/dist/index.html?mock=1'); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(1500)
        if A.locator('[data-init=empty]').count(): A.click('[data-init=empty]'); A.wait_for_timeout(3000)
        A.screenshot(path=f'/home/claude/test/v48_user_{n}.png', clip={'x':0,'y':0,'width':W,'height':260}); print(n, errs); c.close()
    b.close()
