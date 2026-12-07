from playwright.sync_api import sync_playwright
O='/home/claude/test/v56_'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('dialog',lambda d:d.accept())
    pg.on('console', lambda m: errs.append('C:'+m.text) if m.type=='error' else None)
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    print('XIDS', pg.evaluate("JSON.stringify(Object.keys(window.__app.S.bridges))"))
    pg.screenshot(path=O+'1_summary.png', full_page=True)
    pg.select_option('#bridgeSel','AK'); pg.wait_for_timeout(1500)
    pg.screenshot(path=O+'2_ak_over.png', full_page=True)
    pg.click('#tabs button[data-tab=tinput]'); pg.wait_for_timeout(500)
    for k,rows in [('exc',[('2026-10-01','Km39+792','Km40+100'),('2026-11-01','','Km40+400')]),('shot',[('2026-10-05','Km39+792','Km40+050')])]:
        pg.click(f'[data-act=tSub][data-k={k}]'); pg.wait_for_timeout(300)
        for d,f,t in rows:
            pg.fill('#tD',d)
            if f: pg.fill('#tFrom',f)
            pg.fill('#tTo',t); pg.click('[data-act=tAdd]'); pg.wait_for_timeout(300)
    pg.click('[data-act=tSub][data-k=wp]'); pg.wait_for_timeout(300)
    pg.select_option('#tR1','B1'); pg.select_option('#tR2','B12'); pg.fill('#tRd','2026-11-20'); pg.click('[data-act=tRange]'); pg.wait_for_timeout(300)
    pg.click('[data-act=tSub][data-k=lining]'); pg.wait_for_timeout(300)
    pg.select_option('#tR1','B1'); pg.select_option('#tR2','B8'); pg.fill('#tRd','2026-11-25'); pg.click('[data-act=tRange]'); pg.wait_for_timeout(300)
    pg.screenshot(path=O+'3_ak_input.png', full_page=True)
    pg.click('#tabs button[data-tab=t3d]'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'4_ak_3d.png')
    pg.click('[data-act=tWin][data-v="400"]'); pg.wait_for_timeout(1200); pg.screenshot(path=O+'5_ak_400.png')
    # road
    pg.select_option('.tab.on .cat3d','ROAD'); pg.wait_for_timeout(1500)
    print('tab', pg.evaluate("document.querySelector('#tabs button.on')?.dataset.tab"))
    pg.click('#tabs button[data-tab=tinput]'); pg.wait_for_timeout(500)
    data={'hco':[('2026-09-01','Km42+542','Km43+600'),('2026-09-10','Km46+000','Km49+000')],'k90':[('2026-09-20','Km42+600','Km43+500'),('2026-10-01','Km46+000','Km48+500')],'k95':[('2026-10-10','Km46+100','Km48+000')],'k98':[('2026-10-20','Km46+200','Km47+500')],'cpdd':[('2026-11-01','Km46+300','Km47+200')],'ctb':[('2026-11-15','Km46+300','Km46+900')],'btn':[('2026-11-28','Km46+300','Km46+600')]}
    for k,rows in data.items():
        pg.click(f'[data-act=tSub][data-k={k}]'); pg.wait_for_timeout(250)
        for d,f,t in rows:
            pg.fill('#tD',d); pg.fill('#tFrom',f); pg.fill('#tTo',t); pg.click('[data-act=tAdd]'); pg.wait_for_timeout(250)
    pg.screenshot(path=O+'6_road_input.png', full_page=True)
    pg.click('#tabs button[data-tab=tover]'); pg.wait_for_timeout(800); pg.screenshot(path=O+'7_road_over.png', full_page=True)
    pg.click('#tabs button[data-tab=t3d]'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'8_road_3d.png')
    pg.click('[data-act=tWin][data-v="500"]'); pg.wait_for_timeout(300); pg.fill('#tPos','46550') if False else None
    pg.evaluate("(()=>{const r=document.querySelector('#tPos'); r.value=46500; r.dispatchEvent(new Event('input',{bubbles:true}));})()"); pg.wait_for_timeout(1500)
    pg.screenshot(path=O+'9_road_500.png')
    pg.select_option('#tViewSel','section'); pg.wait_for_timeout(1000); pg.screenshot(path=O+'10_road_sec.png')
    pg.select_option('.tab.on .cat3d','route'); pg.wait_for_timeout(2500); pg.screenshot(path=O+'11_route.png')
    pg.click('#rNav [data-tnav=pan]'); pg.wait_for_timeout(300); cam0=pg.evaluate("1"); pg.click('#rNav [data-tnav=right]'); pg.click('#rNav [data-tnav=right]'); pg.wait_for_timeout(800); pg.screenshot(path=O+'11b_rpan.png'); pg.select_option('#rViewSel','top'); pg.wait_for_timeout(1500); pg.screenshot(path=O+'12_route_top.png')
    pg.select_option('.tab.on .cat3d','SB'); pg.wait_for_timeout(1500); print('tab', pg.evaluate("document.querySelector('#tabs button.on')?.dataset.tab")); pg.screenshot(path=O+'13_sb.png')
    print('E13',errs[:5]); pg.click('#tabs button[data-tab=report]'); pg.wait_for_timeout(800); print(pg.evaluate("document.querySelector('#rpMode')?.outerHTML"))
    pg.screenshot(path=O+'14a_total.png', full_page=True); pg.select_option('#rpMode','x:ROAD'); pg.wait_for_timeout(1200); pg.screenshot(path=O+'14_rep_road.png', full_page=True)
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.screenshot(path=O+'15_sum.png', full_page=True); print('tabs', pg.evaluate("Array.from(document.querySelectorAll('#tabs button:not([hidden])')).map(b=>b.dataset.tab).join(',')"))
    pg.click('#tabs button[data-tab=settings]'); pg.wait_for_timeout(800); pg.screenshot(path=O+'16_set.png', full_page=True)
    for t in ['tests','daily','logs']:
        pg.evaluate(f"document.querySelector('#tabs button[data-tab={t}]')?.click()"); pg.wait_for_timeout(500)
    print('ERRS', errs[:10]); b.close()
