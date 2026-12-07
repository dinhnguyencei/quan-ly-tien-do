from playwright.sync_api import sync_playwright
URL='http://localhost:8765/index.html?mock=1'
O='/home/claude/test/v62_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1600,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append('A '+str(e))); A.on('dialog',lambda d: d.accept('admin@gmail.com') if d.type=='prompt' else d.accept())
    A.goto(URL); A.wait_for_timeout(1500); A.click('[data-auth=google]'); A.wait_for_timeout(1500); A.click('[data-init=empty]'); A.wait_for_timeout(10000)
    print('ids1', A.evaluate("Object.keys(window.__app.S.bridges).join(',')"))
    # emulate old state: remove AK2, old AK config, main@v=2
    A.evaluate("""(()=>{const db=JSON.parse(localStorage.getItem('cau-mockdb')); const d=db.docs;
      delete d['bridges/AK2']; delete d['progress/AK2']; d['project/main'].extraIds=['AK','ROAD'];
      const c=d['bridges/AK'].config; c.ch0=39792; c.ch1=42542; delete c.twin; delete c.side; delete c.sec; delete c.cross; c.name='Hầm An Khê';
      d['progress/AK'].lining={B5:{done:true,date:'2026-11-20'}}; d['progress/AK'].exc={x1:{date:'2026-10-01',from:39800,to:40300}};
      d['meta/registry'].setupDone['main@v']=2; localStorage.setItem('cau-mockdb',JSON.stringify(db));})()""")
    A.reload(); A.wait_for_timeout(2500)
    if A.locator('[data-auth=google]').count(): A.click('[data-auth=google]')
    A.wait_for_timeout(9000)
    print('ids2', A.evaluate("Object.keys(window.__app.S.bridges).join(',')"), A.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('cau-mockdb')).docs['project/main'].extraIds)"))
    print('AK', A.evaluate("(()=>{const c=window.__app.S.bridges.AK.config;return [c.name,c.ch0,c.ch1,c.twin,c.blocks.length]})()"), A.evaluate("JSON.stringify(window.__app.S.bridges.AK.lining||window.__app.S.bridges.AK.prog)"))
    print('db AK2', A.evaluate("!!JSON.parse(localStorage.getItem('cau-mockdb')).docs['bridges/AK2']"))
    print('opts', A.evaluate("Array.from(document.querySelectorAll('#bridgeSel option')).map(o=>o.textContent).slice(-3).join('|')"))
    A.select_option('#bridgeSel','AK'); A.wait_for_timeout(1000)
    A.click('#tabs button[data-tab=tinput]'); A.wait_for_timeout(600)
    for tube,rows in [('AK',[('2026-10-01','Km39+800','Km40+250'),('2026-10-02','Km42+540','Km42+300')]),('AK2',[('2026-10-05','Km39+800','Km40+050')])]:
        A.click(f'[data-act=tube][data-v={tube}]'); A.wait_for_timeout(600); A.click('[data-act=tSub][data-k=exc]'); A.wait_for_timeout(300)
        for d,f,t in rows: A.fill('#tD',d); A.fill('#tFrom',f); A.fill('#tTo',t); A.click('[data-act=tAdd]'); A.wait_for_timeout(300)
    A.click('[data-act=tube][data-v=AK]'); A.wait_for_timeout(400); A.click('[data-act=tSub][data-k=shot]'); A.wait_for_timeout(300); A.fill('#tD','2026-10-10'); A.fill('#tFrom','Km39+800'); A.fill('#tTo','Km40+100'); A.click('[data-act=tAdd]'); A.wait_for_timeout(400)
    A.screenshot(path=O+'0_input.png')
    A.click('#tabs button[data-tab=tover]'); A.wait_for_timeout(800); A.screenshot(path=O+'0b_over.png', full_page=True)
    A.click('#tabs button[data-tab=t3d]'); A.wait_for_timeout(2000); A.screenshot(path=O+'1.png')
    A.select_option('#tViewSel','gate'); A.wait_for_timeout(1500); A.screenshot(path=O+'1g.png')
    A.mouse.move(600,600); A.mouse.wheel(0,500); A.wait_for_timeout(800); A.screenshot(path=O+'1h.png')
    A.select_option('#tViewSel','iso'); A.wait_for_timeout(800)
    A.click('[data-act=tWin][data-v="400"]'); A.wait_for_timeout(1500); A.screenshot(path=O+'2.png')
    A.select_option('#tViewSel','section'); A.wait_for_timeout(1200); A.screenshot(path=O+'3.png')
    A.select_option('#tViewSel','iso'); A.click('[data-act=tWin][data-v="150"]'); A.wait_for_timeout(1500); A.screenshot(path=O+'4.png')
    A.click('#tabs button[data-tab=summary]'); A.wait_for_timeout(1000); A.screenshot(path=O+'5.png', full_page=True)
    A.click('#tabs button[data-tab=report]'); A.wait_for_timeout(800); A.select_option('#rpMode','x:AK'); A.wait_for_timeout(1000); A.screenshot(path=O+'6_rep.png', full_page=True)
    print('ERRS', errs[:6]); b.close()
