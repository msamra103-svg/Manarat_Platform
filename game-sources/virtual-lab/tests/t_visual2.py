import sys; sys.path.insert(0, 'tests')
from lib import Lab
L = Lab()
L.js("window.__lab.settings.reduceMotion = true")
L.enter('free')
L.go('cabinet'); L.shot('03_cabinet', 1.5)
L.go('bench')
L.js("""(()=>{const a=window.__lab,b=a.bench;
 const B=b.addComponent('battery',-0.36,-0.06), S=b.addComponent('switch',-0.05,0.14), L1=b.addComponent('bulb3',0.2,-0.1), R=b.addComponent('resistor',0.42,0.1), A=b.addComponent('ammeter',-0.02,-0.2), V=b.addComponent('voltmeter',0.42,-0.2), X=b.addComponent('sample',-0.4,0.2), P=b.addComponent('supply',-0.62,-0.2), L2=b.addComponent('bulb6',0.62,0.02);
 const w=(c,a1,t1,a2,t2)=>{const W=b.addWire(c); b.attach(W.id,0,a1.id,t1); b.attach(W.id,1,a2.id,t2); return W;};
 w('red',B,'pos',A,'pos'); w('yellow',A,'neg',S,'a'); w('blue',S,'b',L1,'a'); w('black',L1,'b',B,'neg'); w('green',V,'pos',L1,'a'); w('black',V,'neg',L1,'b');
 b.addWire('red', 0.3, 0.27);
 b.toggleSwitch(S.id); window.__ids={B:B.id,S:S.id,L1:L1.id,A:A.id,V:V.id};
 return JSON.stringify({lit:b.res.anyLit, A:b.res.comp[A.id].reading, V:b.res.comp[V.id].reading, diags:b.res.diags});})()""")
print(L.js("JSON.stringify({lit:window.__lab.bench.res.anyLit})"))
L.shot('05_bench_circuit', 2.5)
L.js("Object.assign(window.__lab.controls.orb,{rad:0.55,pol:0.9,px:0.1,pz:-0.05})"); L.shot('06_bench_close', 2.0)
L.js("Object.assign(window.__lab.controls.orb,{rad:0.42,pol:1.05,px:-0.3,pz:-0.05,az:0.4})"); L.shot('07_bench_close2', 2.0)
print('errors:', L.errors[:8])
L.close()
