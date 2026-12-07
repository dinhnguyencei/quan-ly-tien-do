import json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); pg.on('dialog',lambda d:d.accept())
    pg.goto('file:///home/claude/cau-app/dist/index.html'); pg.wait_for_timeout(2000); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(400)
    pg.evaluate("document.querySelector('[data-act=tplNew]').click()")
    pg.set_input_files('#fileTpl','/home/claude/test/ham.xlsx'); pg.wait_for_timeout(1500); pg.click('#impGo'); pg.wait_for_timeout(3500)
    st=pg.evaluate("(()=>{const S=window.__app.S;return {project:{...S.project,logo:''},bridges:S.bridges,tests:S.tests,weights:S.weights,active:S.active,version:S.version}})()")
    b.close()
st['project'].pop('logo',None)
json.dump(st, open('/home/claude/tien-do-9-cau/setup/ham-cu-mong.json','w'), ensure_ascii=False)
json.dump({'projects':[{'pid':'ham-cu-mong','file':'ham-cu-mong.json','name':st['project']['projectName']}]}, open('/home/claude/tien-do-9-cau/setup/manifest.json','w'), ensure_ascii=False, indent=1)
print(st['project']['projectName'], st['project']['type'], len(st['bridges']['HT']['config']['blocks']), list(st['bridges']['HT']['prog'].keys()))
