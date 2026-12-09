from playwright.sync_api import sync_playwright
import json,sys
tab=sys.argv[1] if len(sys.argv)>1 else 'ptnhome'
names=['Nguyễn Văn An','Trần Thị Bình','Lê Văn Cường','Phạm Đình Dũng','Hoàng Thị Em','Võ Văn Phúc','Đặng Văn Giang','Bùi Thị Hoa']
roles=['Trưởng trạm','Thí nghiệm viên','Thí nghiệm viên','Thí nghiệm viên','Kỹ sư vật liệu','Thí nghiệm viên','Học việc','Thí nghiệm viên']
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    for (w,h,tag,dark) in [(1920,1080,'fhd',0),(1366,768,'hd',1),(390,800,'m',0)]:
        ctx=b.new_context(viewport={'width':w,'height':h}); A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e)))
        A.goto('http://localhost:8765/index.html'); A.wait_for_timeout(2000)
        pids=A.evaluate("JSON.parse(localStorage.getItem('cau-registry')||'null')?.list?.map(x=>x.id)||[]")
        staff={f'HL-{i:03d}':{'id':f'HL-{i:03d}','hoTen':n,'chucVu':roles[i],'duAn':(pids[i%len(pids)] if pids and i<6 else ''),'trangThai':'active','certs':[]} for i,n in enumerate(names)}
        A.evaluate("s=>{localStorage.setItem('ptn-db',JSON.stringify({staff:s})); if(%d) localStorage.setItem('theme','dark')}"%dark, staff)
        A.reload(); A.wait_for_timeout(2500); A.keyboard.press('Escape')
        A.evaluate(f"document.querySelector('#tabs button[data-tab={tab}]').click()"); A.wait_for_timeout(4000)
        A.screenshot(path=f'v108_{tab}_{tag}.png', full_page=False); ctx.close()
    print('pids',pids,'ERRS',errs); b.close()
