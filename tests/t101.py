# Đăng nhập (máy chủ giả) → màn hình đăng nhập phải ẩn sau khi tải xong
from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html?mock=1'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1366,'height':768}); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    A.on('dialog', lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(2500)
    if A.locator('[data-init=empty]').count(): A.click('[data-init=empty]')
    A.wait_for_timeout(8000)
    print('auth visible:', A.is_visible('#authScreen'), '| summary visible:', A.is_visible('#tab-summary'))
    A.screenshot(path='v113_after_login.png'); print('ERRS',errs); b.close()
