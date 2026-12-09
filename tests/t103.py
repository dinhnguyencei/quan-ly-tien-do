from playwright.sync_api import sync_playwright
import json
eq={'TB-001':{'id':'TB-001','ten':'Máy nén 2000 kN','loaiTB':'Kiểm định','ngayHC':'2025-12-20','tinhTrang':'Đang sử dụng','viTri':'ptn'},
    'TB-002':{'id':'TB-002','ten':'Cân điện tử','ngayHC':'2026-03-01','chuKy':6,'tinhTrang':'Đang sử dụng','viTri':'ptn'},
    'TB-003':{'id':'TB-003','ten':'Bay, xẻng','loaiTB':'Công cụ','tinhTrang':'Đang sử dụng','viTri':'ptn'},
    'TB-004':{'id':'TB-004','ten':'Tủ sấy','tinhTrang':'Đang sử dụng','viTri':'ptn'}}
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    ctx=b.new_context(viewport={'width':1600,'height':900}); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
    A.add_init_script("if(!sessionStorage.getItem('x')){sessionStorage.setItem('x',1);localStorage.setItem('ptn-db',JSON.stringify({equipment:%s}))}"%json.dumps(eq))
    A.goto('http://localhost:8765/index.html'); A.wait_for_timeout(2500); A.keyboard.press('Escape')
    A.evaluate("document.querySelector('#tabs button[data-tab=equip]').click()"); A.wait_for_timeout(1000)
    for r in A.eval_on_selector_all('#tab-equip .eq-tbl tbody tr','r=>r.map(x=>x.innerText.replace(/\\s+/g," "))'): print(r)
    print('kpis:', A.inner_text('#tab-equip .eq-sum').replace('\n',' '))
    A.click('.ps-mv[data-id="TB-002"]'); A.wait_for_timeout(300)
    A.fill('#trTo','DA HCM-TL-MT'); A.fill('#trNgay','2026-12-10'); A.click('#trGo'); A.wait_for_timeout(800)
    print('after move:', A.inner_text('#tab-equip .eq-tbl tbody tr:has-text("TB-002")').replace('\n',' '))
    A.click('a[data-act=eqOpen][data-id="TB-004"] >> nth=0'); A.wait_for_timeout(300)
    A.fill('[data-ef=ngayHC]','2026-01-05'); A.dispatch_event('[data-ef=ngayHC]','input'); print('exp:', A.input_value('#eqExp'), A.inner_text('#eqStB'))
    A.select_option('[data-ef=loaiTB]','Công cụ'); A.wait_for_timeout(100); print('tool box hidden:', A.eval_on_selector('#eqHcBox','e=>e.hidden'))
    A.select_option('[data-ef=loaiTB]','Hiệu chuẩn'); print('tinhTrang opts', A.eval_on_selector_all('[data-ef=tinhTrang] option','o=>o.map(x=>x.textContent)')); A.click('#eqSave'); A.wait_for_timeout(500)
    A.screenshot(path='v115_equip.png'); print('ERRS',errs); b.close()
