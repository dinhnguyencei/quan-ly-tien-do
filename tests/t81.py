from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1300,'height':900}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    A.goto(URL); A.wait_for_timeout(4000)
    print('sw', A.evaluate("navigator.serviceWorker.ready.then(r=>!!r.active)"), A.evaluate("caches.keys()"))
    print('manifest', A.evaluate("fetch('manifest.webmanifest').then(r=>r.json()).then(j=>j.short_name)"))
    ctx.set_offline(True); A.wait_for_timeout(500)
    print('chip', A.locator('#netChip').is_visible(), A.locator('#netChip').inner_text())
    A.reload(); A.wait_for_timeout(4000)
    print('offline reload title', A.title(), 'tabs', A.locator('#tabs button').count())
    A.screenshot(path='v96_1.png')
    ctx.set_offline(False); A.wait_for_timeout(800); print('chip after', A.locator('#netChip').is_visible())
    print('ERRS', errs); b.close()
