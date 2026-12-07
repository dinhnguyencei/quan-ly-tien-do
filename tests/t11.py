from playwright.sync_api import sync_playwright
URL='file:///home/claude/cau-app/dist/index.html?mock=1'
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':1440,'height':900}); errs=[]
    A=ctx.new_page(); A.on('pageerror',lambda e:errs.append(str(e))); A.on('dialog',lambda d:d.accept())
    A.goto(URL); A.wait_for_timeout(1200)
    A.click('[data-auth=register]'); A.fill('[name=name]','QT'); A.fill('[name=email]','admin@x.vn'); A.fill('[name=pw]','123456'); A.click('#authForm button[type=submit]'); A.wait_for_timeout(1500)
    A.click('[data-init=empty]'); A.wait_for_timeout(2500)
    bad=A.evaluate("""(()=>{const db=JSON.parse(localStorage.getItem('cau-mockdb'));const out=[];
      const walk=(o,p)=>{ if(Array.isArray(o)){o.forEach((x,i)=>{ if(Array.isArray(x)) out.push('nested array '+p); walk(x,p+'['+i+']');}); return;}
        if(o&&typeof o==='object') for(const [k,v] of Object.entries(o)){ if(k==='') out.push('empty key '+p); walk(v,p+'.'+k);} };
      for(const [k,v] of Object.entries(db.docs)) walk(v,k); return out.slice(0,5).join('; ')||'OK';})()""")
    print('firestore-compat check:', bad)
    print('AH girders', A.evaluate("JSON.stringify(window.__app.S.bridges.AH.config.girders)"), A.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('cau-mockdb')).docs['bridges/AH'].config.girders)"))
    B=ctx.new_page(); B.on('pageerror',lambda e:errs.append('B'+str(e)))
    B.goto(URL); B.wait_for_timeout(1000); B.fill('[name=email]','admin@x.vn'); B.fill('[name=pw]','123456'); B.click('#authForm button[type=submit]'); B.wait_for_timeout(2500)
    A.evaluate("window.__app.use('AH')"); A.click('#tabs button[data-tab=settings]'); A.wait_for_timeout(500)
    A.fill('input[data-sp="0"]','27.5'); A.dispatch_event('input[data-sp="0"]','change'); A.wait_for_timeout(1500)
    print('B sees AH N1 L', B.evaluate("window.__app.S.bridges.AH.config.spans[0].L"), 'girders', B.evaluate("JSON.stringify(window.__app.S.bridges.AH.config.girders)"))
    print('ERRS',errs); b.close()
