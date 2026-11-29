import sys, time; sys.path.insert(0, 'tests')
from lib import Lab
for name,(w,h) in {'portrait':(390,844),'landscape':(844,390)}.items():
    L = Lab(w, h, touch=True, scale=2)
    L.js("(()=>{const a=window.__lab; a.settings.reduceMotion=true; a.fps.checked=true; a.setQuality('low');})()")
    pg = L.page
    L.shot('40_%s_title' % name, 0.8)
    L.enter('missions','m1'); L.shot('41_%s_board' % name, 1.0)
    L.go('cabinet'); L.shot('42_%s_cabinet' % name, 1.0)
    L.js("(()=>{const a=window.__lab; a.takeTool('battery'); a.takeTool('bulb3'); a.takeTool('wire');})()")
    L.go('bench')
    L.js("""(()=>{const a=window.__lab,b=a.bench; const B=a.placeFromTray('battery').id, L1=a.placeFromTray('bulb3').id; const W=b.addWire('red'); b.attach(W.id,0,B,'pos'); b.attach(W.id,1,L1,'a'); const W2=b.addWire('black'); b.attach(W2.id,0,L1,'b'); b.attach(W2.id,1,B,'neg'); b.select({kind:'comp',id:B}); })()""")
    L.shot('43_%s_bench' % name, 1.5)
    pg.click('#mstrip'); L.shot('44_%s_panel' % name, 0.8)
    print(name, 'errors:', L.errors[:5])
    L.close()
