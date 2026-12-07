from playwright.sync_api import sync_playwright
import time
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(2500)
    cam="(()=>{const c=document.querySelector('#host-route canvas'); return [c? c.width:0, document.elementFromPoint(600,500)?.tagName, document.elementFromPoint(600,500)?.className]})()"
    print('hit', pg.evaluate(cam))
    t=time.time(); pg.mouse.move(600,500); pg.mouse.wheel(0,-600); pg.wait_for_timeout(600); print('wheel ok', time.time()-t)
    pg.screenshot(path='/home/claude/test/v59_1.png')
    pg.mouse.move(600,500); pg.mouse.down(button='right'); pg.mouse.move(800,550,steps=10); pg.mouse.up(button='right'); pg.wait_for_timeout(600)
    pg.screenshot(path='/home/claude/test/v59_2.png')
    # fps
    fps=pg.evaluate("""new Promise(r=>{let n=0,t0=performance.now();const f=()=>{n++; if(performance.now()-t0<2000) requestAnimationFrame(f); else r(n/2)}; requestAnimationFrame(f)})""")
    print('fps idle', fps)
    print('ERRS', errs); b.close()
