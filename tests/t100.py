from playwright.sync_api import sync_playwright
import json
staff={'HL-010':{'id':'HL-010','hoTen':'Nguyễn Minh Sang','chucVu':'Thí nghiệm viên','duAn':'','trangThai':'active','certs':[]},
 'HL-011':{'id':'HL-011','hoTen':'Trần Thị Bình','chucVu':'Thí nghiệm viên','duAn':'','trangThai':'active','certs':[]}}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    ctx=b.new_context(viewport={'width':1600,'height':900}); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
    A.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.setItem('ptn-db',JSON.stringify({staff:%s}))}"%json.dumps(staff))
    A.goto('http://localhost:8765/index.html'); A.wait_for_timeout(2500); A.keyboard.press('Escape')
    A.evaluate("document.querySelector('#tabs button[data-tab=staff]').click()"); A.wait_for_timeout(1000)
    A.click('.ps-mv[data-id="HL-010"]'); A.wait_for_timeout(300)
    print('opts', A.eval_on_selector_all('#qmToL option','o=>o.map(x=>x.value)'))
    A.fill('#qmTo','DA HCM-TL-MT'); A.fill('#qmDen','2027-06-30'); A.click('#qmGo'); A.wait_for_timeout(800)
    print('row:', A.inner_text('#tab-staff tbody tr:has-text("Minh Sang")').replace('\n',' | '))
    print('row2:', A.inner_text('#tab-staff tbody tr:has-text("Bình")').replace('\n',' | '))
    print('chips:', A.inner_text('.ps-sum').replace('\n',' '))
    A.click('.ps-mv[data-id="HL-011"]'); A.wait_for_timeout(300); print('opts2', A.eval_on_selector_all('#qmToL option','o=>o.map(x=>x.value)')); A.keyboard.press('Escape')
    A.screenshot(path='v112_staff.png')
    A.evaluate("document.querySelector('#tabs button[data-tab=ptnhome]').click()"); A.wait_for_timeout(2500)
    print('alloc:', A.inner_text('.ph-alloc').replace('\n',' | ')[:200])
    print('ERRS',errs); b.close()
