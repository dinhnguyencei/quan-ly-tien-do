from playwright.sync_api import sync_playwright
import json, datetime
d=lambda n:(datetime.date(2026,12,8)+datetime.timedelta(days=n)).isoformat()
staff={'HL-001':{'id':'HL-001','hoTen':'Nguyễn Văn An','chucVu':'Thí nghiệm viên','duAn':'','trangThai':'active','certs':[
 {'id':'a','ten':'Chứng chỉ thí nghiệm viên bê tông','loai':'cc','ngayHetHan':d(-5)},
 {'id':'b','ten':'Chứng chỉ thí nghiệm viên đất','loai':'cc','ngayHetHan':d(20)},
 {'id':'c','ten':'Chứng chỉ an toàn lao động','loai':'cc','ngayHetHan':None},
 {'id':'e','ten':'Bằng kỹ sư cầu đường','loai':'bang'}]},
 'HL-002':{'id':'HL-002','hoTen':'Trần Thị Bình','chucVu':'Trưởng trạm thí nghiệm hiện trường','duAn':'','trangThai':'active','certs':[{'id':'d','ten':'Chứng chỉ thí nghiệm viên','loai':'cc','ngayHetHan':d(200)}]}}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for (w,h,tag) in [(1366,768,'hd'),(390,800,'m')]:
        ctx=b.new_context(viewport={'width':w,'height':h}); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
        A.add_init_script("localStorage.setItem('ptn-db',JSON.stringify({staff:%s}))"%json.dumps(staff))
        A.goto('http://localhost:8765/index.html'); A.wait_for_timeout(2500); A.keyboard.press('Escape')
        A.evaluate("document.querySelector('#tabs button[data-tab=staff]').click()"); A.wait_for_timeout(1000)
        A.screenshot(path=f'v104_staff_{tag}.png')
        A.click('[data-act=psExp][data-id="HL-001"]'); A.wait_for_timeout(400); A.screenshot(path=f'v104_staffx_{tag}.png')
        A.evaluate("document.querySelector('[data-act=psView][data-k=cards]').click()"); A.wait_for_timeout(400); A.screenshot(path=f'v104_cards_{tag}.png')
        A.evaluate("document.querySelector('[data-act=psOpen]').click()"); A.wait_for_timeout(600); A.screenshot(path=f'v104_form_{tag}.png')
        ctx.close()
    print('ERRS',errs); b.close()
