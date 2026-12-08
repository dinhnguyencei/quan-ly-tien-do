from playwright.sync_api import sync_playwright
import json
URL='http://localhost:8765/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1400,'height':900}, accept_downloads=True); A=ctx.new_page(); errs=[]; A.on('pageerror',lambda e:errs.append(str(e)))
    A.on('dialog', lambda d: d.accept())
    A.goto(URL); A.wait_for_timeout(4000); A.keyboard.press('Escape')
    A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(600)
    print('last', A.locator('text=Chưa sao lưu trên máy này').count())
    A.click('[data-act=backup]'); A.wait_for_timeout(400)
    A.fill('#pw1','abc'); A.click('#dlgPw button[value=ok]'); A.wait_for_timeout(200); print('weak msg', A.inner_text('#pwMsg'))
    A.fill('#pw1','Hoang-Long2026'); A.fill('#pw2','Hoang-Long2026')
    with A.expect_download() as dd: A.click('#dlgPw button[value=ok]')
    dd.value.save_as('bk.json'); print('file', dd.value.suggested_filename)
    j=json.load(open('bk.json')); print('enc', j['enc'], j['kdf'], j['iter'], 'plain leak', 'Cầu' in open('bk.json').read())
    # đổi dữ liệu rồi khôi phục
    name0=A.evaluate("window.__app.S.project.projectName"); A.evaluate("window.__app.S.project.projectName='XXX'")
    with A.expect_file_chooser() as fc: A.click('[data-act=restore]')
    fc.value.set_files('bk.json'); A.wait_for_timeout(500)
    A.fill('#pw1','sai-mat-khau'); A.click('#dlgPw button[value=ok]'); A.wait_for_timeout(3000)
    print('retry note', A.locator('#dlgPw p.small').inner_text()[-40:])
    A.fill('#pw1','Hoang-Long2026'); A.click('#dlgPw button[value=ok]'); A.wait_for_timeout(3000)
    print('restored', A.evaluate("window.__app.S.project.projectName")==name0, name0)
    A.click('#tabs button[data-tab=summary]'); A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(500)
    print('last now', A.locator('text=có mã hóa').count())
    print('ERRS', errs); b.close()
