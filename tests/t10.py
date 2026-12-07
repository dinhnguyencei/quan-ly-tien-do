from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={'width':1200,'height':800}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(400)
    pg.fill('#fbCfg','const firebaseConfig = {\n apiKey: "AIzaFAKE123",\n authDomain: "thu-nghiem.firebaseapp.com",\n projectId: "thu-nghiem",\n storageBucket: "thu-nghiem.appspot.com",\n appId: "1:2:web:3"\n};')
    pg.click('[data-act=fbSave]'); pg.wait_for_timeout(3000)
    print(pg.inner_text('#authScreen')[:200].replace('\n',' | '))
    pg.fill('[name=email]','a@b.vn'); pg.fill('[name=pw]','123456'); pg.click('#authForm button[type=submit]'); pg.wait_for_timeout(6000)
    print('err:', pg.inner_text('#authErr'))
    print('ERRS', errs); b.close()
