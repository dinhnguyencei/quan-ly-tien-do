from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('http://localhost:8765/index.html'); pg.wait_for_timeout(4500); pg.keyboard.press('Escape')
    pg.click('#tabs button[data-tab=summary]'); pg.wait_for_timeout(800); pg.click('[data-act=routeOpen][data-id=route] >> nth=0'); pg.wait_for_timeout(3500)
    js="""(()=>{const R=window.__app.rv(); const t0=performance.now(); R.update(); const t1=performance.now();
      R.renderer.info.reset&&R.renderer.info.reset(); R.renderer.info.autoReset=false; const a=performance.now(); for(let i=0;i<5;i++) R.renderer.render(R.scene,R.camera); const c=performance.now();
      const inf=R.renderer.info.render; let meshes=0, verts=0, lines=0, sprites=0; R.scene.traverse(o=>{ if(o.isMesh){meshes++; verts+=o.geometry.attributes.position?.count||0;} if(o.isLine||o.isLineSegments) lines++; if(o.isSprite) sprites++; });
      R.renderer.info.autoReset=true;
      return JSON.stringify({build:Math.round(t1-t0), render:Math.round((c-a)/5), calls:Math.round(inf.calls/5), tris:Math.round(inf.triangles/5), meshes, verts, lines, sprites, pr:R.renderer.getPixelRatio()});})()"""
    print('far', pg.evaluate(js))
    pg.evaluate("(()=>{const R=window.__app.rv(); R.goKm(55000); const off=R.camera.position.clone().sub(R.controls.target).setLength(1500); R.camera.position.copy(R.controls.target).add(off); R.controls.update(); R.dirty=true;})()")
    pg.wait_for_timeout(500); print('near', pg.evaluate(js))
    print('ERRS',errs); b.close()
