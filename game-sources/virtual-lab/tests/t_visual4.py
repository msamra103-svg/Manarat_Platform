import sys, time; sys.path.insert(0, 'tests')
from lib import Lab
L = Lab(1366, 768)
L.js("(()=>{const a=window.__lab; a.settings.reduceMotion=true; a.fps.checked=true; a.setQuality('high');})()")
pg = L.page
pg.click('[data-act=teacher]'); L.shot('30_teacher1', 0.8)
pg.click('#modal [data-t=val]'); L.shot('31_teacher2', 0.6)
pg.click('#modal [data-t=q]'); L.shot('32_teacher3', 0.6)
pg.click('#modal [data-t=data]'); L.shot('33_teacher5', 0.6)
pg.click('#modal [data-act=close-modal]')
pg.click('[data-act=about]'); L.shot('34_about', 0.6); pg.click('#modal [data-act=close-modal]')
L.enter('missions', 'm4'); L.go('bench')
L.js("""(()=>{const a=window.__lab,b=a.bench; const add=(t,x,z,e)=>b.addComponent(t,x,z,e).id; const w=(c,c1,t1,c2,t2)=>{const W=b.addWire(c); b.attach(W.id,0,c1,t1); b.attach(W.id,1,c2,t2);};
 const B=add('battery',-0.38,-0.02), L1=add('bulb3',0.0,-0.12), L2=add('bulb3',0.3,-0.12);
 w('red',B,'pos',L1,'a'); w('yellow',L1,'b',L2,'a'); w('black',L2,'b',B,'neg'); window.ID={B,L1,L2}; a.runner.answerPredict(0); b.select({kind:'comp',id:L1}); })()""")
L.shot('35_series_ctx', 2.0)
L.js("Object.assign(window.__lab.controls.orb,{rad:0.36,pol:1.1,px:0.12,pz:-0.1,az:0.15}); window.__lab.bench.select(null)")
L.shot('36_series_macro', 2.0)
L.go('explore'); L.shot('37_explore_high', 2.0)
print('errors:', L.errors[:8])
L.close()
