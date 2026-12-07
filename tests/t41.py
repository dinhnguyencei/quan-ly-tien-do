from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1600,'height':900})
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(2500)
    print(pg.evaluate("""(()=>{const rv=window.__app.rv();const r=rv.renderer; r.info.autoReset=false; r.info.reset(); const t=performance.now(); for(let i=0;i<5;i++) r.render(rv.scene,rv.camera); const dt=(performance.now()-t)/5;
      let meshes=0,lines=0,sprites=0,tris=0; rv.scene.traverse(o=>{if(o.isMesh){meshes++; const g=o.geometry; tris+=(g.index?g.index.count:g.attributes.position.count)/3} else if(o.isLineSegments||o.isLine) lines++; else if(o.isSprite) sprites++;});
      return {dt, calls:r.info.render.calls/5, meshes, lines, sprites, tris:Math.round(tris), pr:r.getPixelRatio()}})()"""))
    b.close()
