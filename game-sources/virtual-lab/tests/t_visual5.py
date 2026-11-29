import sys, time; sys.path.insert(0, 'tests')
from lib import Lab
L = Lab(1366, 768)
L.js("(()=>{const a=window.__lab; a.settings.reduceMotion=true; a.fps.checked=true; a.setQuality('high');})()")
L.enter('missions', 'm7'); L.go('bench')
L.js("""(()=>{const a=window.__lab,b=a.bench; const add=(t,x,z,e)=>b.addComponent(t,x,z,e).id; const w=(c,c1,t1,c2,t2)=>{const W=b.addWire(c); b.attach(W.id,0,c1,t1); b.attach(W.id,1,c2,t2);};
 const P=add('supply',-0.42,-0.12), A=add('ammeter',-0.1,-0.18), L1=add('bulb6',0.2,0.02), V=add('voltmeter',0.42,-0.2);
 w('red',P,'pos',A,'pos'); w('yellow',A,'neg',L1,'a'); w('black',L1,'b',P,'neg'); w('blue',V,'pos',L1,'a'); w('green',V,'neg',L1,'b'); b.setProp(P,'volts',6); b.select({kind:'comp',id:P}); })()""")
L.shot('60_measure', 2.5)
L.js("Object.assign(window.__lab.controls.orb,{rad:0.7,pol:0.75,px:0.0,pz:-0.08}); window.__lab.bench.select(null); window.__lab.ui.setPanel('mission', false)")
L.shot('61_measure_close', 2.0)
print('errors:', L.errors[:8]); L.close()
