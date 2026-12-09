from playwright.sync_api import sync_playwright
import json
staff={'HL-001':{'id':'HL-001','hoTen':'Nguyễn Văn An','chucVu':'Thí nghiệm viên','duAn':'','trangThai':'active','certs':[{'id':'a','ten':'Chứng chỉ thí nghiệm viên bê tông','loai':'cc','ngayHetHan':'2026-12-01'}]},
 'HL-002':{'id':'HL-002','hoTen':'Trần Thị Bình','chucVu':'Trưởng trạm','duAn':'','trangThai':'active','certs':[]}}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for (w,h,tag) in [(1366,768,'hd'),(390,800,'m')]:
        ctx=b.new_context(viewport={'width':w,'height':h}); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
        A.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.setItem('ptn-db',JSON.stringify({staff:%s}))}"%json.dumps(staff))
        A.goto('http://localhost:8765/index.html'); A.wait_for_timeout(2500); A.keyboard.press('Escape')
        A.evaluate("document.querySelector('#tabs button[data-tab=staff]').click()"); A.wait_for_timeout(1000)
        A.click('[data-act=psMove][data-id="HL-001"]'); A.wait_for_timeout(300)
        opts=A.eval_on_selector_all('#qmTo option','o=>o.map(x=>x.value)'); A.select_option('#qmTo',opts[0]); A.fill('#qmDen','2027-06-30'); A.fill('#qmHm','Cầu Sông Ba')
        A.screenshot(path=f'v107_qm_{tag}.png'); A.click('#qmGo'); A.wait_for_timeout(800)
        print(tag, A.inner_text('#tab-staff tbody tr:first-child').replace('\n',' | ')[:200])
        A.screenshot(path=f'v107_staff_{tag}.png'); ctx.close()
    print('ERRS',errs); b.close()
