import sys, json, time; sys.path.insert(0, 'tests')
from lib import Lab
L = Lab(1280, 720); L.js("(()=>{const a=window.__lab; a.settings.reduceMotion=true; a.fps.checked=true; a.setQuality('medium');})()"); J = L.js
L.enter('free'); L.go('bench')
J("""(()=>{const a=window.__lab,b=a.bench; const add=(t,x,z,e)=>b.addComponent(t,x,z,e).id; const w=(c,c1,t1,c2,t2)=>{const W=b.addWire(c); b.attach(W.id,0,c1,t1); b.attach(W.id,1,c2,t2); return W.id;};
 const P=add('supply',-0.42,-0.12), A=add('ammeter',-0.1,-0.18), L1=add('bulb6',0.2,0.02), V=add('voltmeter',0.42,-0.2);
 w('red',P,'pos',A,'pos'); w('yellow',A,'neg',L1,'a'); window.WB=w('black',L1,'b',P,'neg'); w('blue',V,'pos',L1,'a'); w('green',V,'neg',L1,'b'); b.select(null); a.controls.topView(); })()""")
print(J("(()=>{const v=window.__lab.bench.wviews.get(window.WB); return JSON.stringify(v.curve.points.map(p=>[+p.x.toFixed(3),+p.y.toFixed(3),+p.z.toFixed(3)]));})()"))
L.shot('dbg_top', 2.0); L.close()
