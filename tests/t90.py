# Danh mục phép thử: file mẫu, nhập Excel 2 chế độ, dòng lỗi, sao lưu trước khi thay thế
from playwright.sync_api import sync_playwright
import openpyxl, json
URL='http://localhost:8765/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    ctx=b.new_context(viewport={'width':1366,'height':768},accept_downloads=True); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
    A.on('console', lambda m: errs.append(m.text[:150]) if m.type=='error' and '404' not in m.text and 'cau-config' not in m.text else None)
    A.on('dialog', lambda d: d.accept())
    A.goto(URL); A.wait_for_timeout(3000); A.keyboard.press('Escape')
    A.click('#tabs button[data-tab=catalog]'); A.wait_for_timeout(1200)
    print('visible', A.is_visible('#tab-catalog'), A.inner_text('#tab-catalog')[:200].replace('\n',' | '))
    with A.expect_download() as d: A.click('[data-act=ctTpl]')
    d.value.save_as('/tmp/mau.xlsx'); wb=openpyxl.load_workbook('/tmp/mau.xlsx'); ws=wb.active
    print('template header', [c.value for c in ws[4]])
    def mk(path, rows):
        wb=openpyxl.Workbook(); ws=wb.active; ws.append(['DANH MỤC']); ws.append([]); ws.append(['Mã phép thử','Tên phép thử','Tiêu chuẩn áp dụng','Nhóm vật liệu','Đơn vị tính','Ghi chú'])
        for r in rows: ws.append(r)
        wb.save(path)
    mk('/tmp/c1.xlsx',[['1','Độ ẩm đất','TCVN 4196','Đất','mẫu',''],['2','Giới hạn chảy','TCVN 4197','Đất','mẫu',''],['BT-01','Cường độ nén bê tông','TCVN 3118','Bê tông','tổ',''],['','Thiếu mã','','','',''],['2','Trùng','','','',''],['X9','','','','','']])
    def imp(path, mode):
        with A.expect_file_chooser() as fc: A.click('[data-act=ctImport]')
        fc.value.set_files(path); A.wait_for_timeout(1200)
        if mode=='replace': A.check('[name=ctMode][value=replace]'); A.wait_for_timeout(300)
        print(mode,'preview KPIs:', A.inner_text('#dlgHelp .kpis').replace('\n',' '))
        print('errors:', A.inner_text('#dlgHelp table').split('\n')[:5] if A.query_selector('#dlgHelp .row-err') else None)
        dl=[]
        A.on('download', lambda x: dl.append(x))
        A.click('#ctGo'); A.wait_for_timeout(1500)
        for x in dl: x.save_as('/tmp/'+x.suggested_filename); print('downloaded', x.suggested_filename)
        return dl
    imp('/tmp/c1.xlsx','merge')
    print('after merge rows', A.eval_on_selector_all('#tab-catalog tbody tr', 'r=>r.length'))
    mk('/tmp/c2.xlsx',[['1','Độ ẩm của đất (sửa)','TCVN 4196:2012','Đất','mẫu',''],['3','Khối lượng riêng','TCVN 4195','Đất','mẫu','']])
    dl=imp('/tmp/c2.xlsx','replace')
    bk=[x for x in dl if x.suggested_filename.endswith('.json')]
    if bk: print('backup items', len(json.load(open('/tmp/'+bk[0].suggested_filename))['items']))
    print('after replace:', A.inner_text('#tab-catalog tbody').replace('\n',' | ')[:300])
    db=A.evaluate("JSON.parse(localStorage.getItem('ptn-db')).testCatalog")
    print('stored', {k:(v.get('chiTieu'),v.get('deleted')) for k,v in db.items()})
    with A.expect_download() as d: A.click('[data-act=ctXlsx]')
    print('export', d.value.suggested_filename)
    A.screenshot(path='v103_catalog.png')
    print('ERRS', errs); b.close()
