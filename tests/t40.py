from playwright.sync_api import sync_playwright
import time
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900})
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(2500)
    pg.evaluate("window.__f=[];(function f(t){window.__f.push(t);requestAnimationFrame(f)})(performance.now())")
    pg.mouse.move(600,500); pg.mouse.down(); 
    for i in range(30): pg.mouse.move(600+i*8,500+i*2)
    pg.mouse.up(); pg.wait_for_timeout(500)
    for i in range(6): pg.mouse.wheel(0,-300); pg.wait_for_timeout(60)
    pg.wait_for_timeout(500)
    print(pg.evaluate("(()=>{const f=window.__f,d=f.slice(1).map((x,i)=>x-f[i]);d.sort((a,b)=>a-b);return [f.length,(f[f.length-1]-f[0])|0,d[d.length>>1]|0,d[d.length-1]|0]})()"))
    b.close()
