from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1400,'height':900})
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3500)
    print(pg.evaluate("""(()=>{const R=window.__app.rv(); const out={}; const cnt=(name,o)=>{let m=0,l=0; o.traverse(x=>{if(x.isMesh)m++; if(x.isLine)l++;}); out[name]=[m,l];};
      R.root.children.forEach((c,i)=>{ const k=(c.userData?.kind||c.userData?.name||c.type)+''; const key=k.slice(0,18); out[key]=out[key]||[0,0]; let m=0,l=0; c.traverse(x=>{if(x.isMesh)m++; if(x.isLine)l++;}); out[key][0]+=m; out[key][1]+=l; });
      cnt('grid',R.grid); cnt('labels',R.labels); return JSON.stringify(out);})()"""))
    b.close()
