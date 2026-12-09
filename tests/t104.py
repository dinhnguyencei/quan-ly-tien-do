from playwright.sync_api import sync_playwright
import json
eq={f'TB-{i:03d}':{'id':f'TB-{i:03d}','ten':['Máy nén 2000 kN','Cân điện tử 6 kg','Bộ sàng cát tiêu chuẩn','Tủ sấy 300 độ','Tấm ép 500x500x25mm'][i%5],'model':'TYA-2000','serial':f'SN{i}','loaiTB':['Kiểm định','Hiệu chuẩn','Công cụ','Hiệu chuẩn','Công cụ'][i%5],'ngayHC':'2026-01-10' if i%5 in (0,1) else '','tinhTrang':['Đang sử dụng','Đang sửa','Hỏng'][i%3],'viTri':'ptn'} for i in range(1,16)}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for (w,h,tag) in [(1366,768,'hd'),(1600,900,'u')]:
        ctx=b.new_context(viewport={'width':w,'height':h}); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
        A.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.setItem('ptn-db',JSON.stringify({equipment:%s}))}"%json.dumps(eq))
        A.goto('http://localhost:8765/index.html'); A.wait_for_timeout(2500); A.keyboard.press('Escape')
        A.evaluate("document.querySelector('#tabs button[data-tab=equip]').click()"); A.wait_for_timeout(1000)
        A.screenshot(path=f'v116_eq_{tag}.png')
        A.click('a[data-act=eqOpen][data-id="TB-001"] >> nth=0'); A.wait_for_timeout(400)
        A.evaluate("document.querySelector('#dlgHelp .eq-kind').scrollIntoView()"); A.wait_for_timeout(200)
        A.screenshot(path=f'v116_form_{tag}.png'); ctx.close()
    print('ERRS',errs); b.close()
