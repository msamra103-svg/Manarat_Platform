# رحلة الطالب كاملة بأحداث مؤشر حقيقية: الخزانة ← الصينية ← الطاولة ← سحب أطراف الأسلاك ← المفتاح
import sys, json, time; sys.path.insert(0, 'tests')
from lib import Lab
L = Lab(1100, 640)
L.fast()
pg = L.page
L.enter('missions', 'm1')
L.shot('10_board', 1.5)
pg.click('#nav [data-act=go-cabinet]'); L.wait_mode('cabinet')
def cell_xy(tool):
    return L.js("(()=>{const a=window.__lab,c=a.controls; const p=a.cellPicks.find(m=>m.userData.tool==='%s'); const s=c.screenOf(p.position); return [s.x,s.y];})()" % tool)
for tool in ['battery','bulb3','wire','wire','switch']:
    x,y = cell_xy(tool); pg.mouse.click(x,y); time.sleep(0.15)
print('tray', L.js("JSON.stringify(window.__lab.tray)"))
L.shot('11_cabinet_tray', 1.0)
pg.click('#nav [data-act=go-bench]'); L.wait_mode('bench')
for tool in ['battery','bulb3','wire','wire']:
    pg.click('.t-item[data-tool=%s]' % tool); time.sleep(0.2)
print('bench comps', L.js("JSON.stringify(window.__lab.bench.state.comps.map(c=>[c.id,c.type,+c.x.toFixed(2),+c.z.toFixed(2)]))"))
print('wires', L.js("JSON.stringify(window.__lab.bench.state.wires.map(w=>[w.id,w.free]))"))
L.shot('12_bench_placed', 1.5)
def end_xy(w,i): return L.js("(()=>{const a=window.__lab; const s=a.controls.screenOf(a.bench.endWorld('%s',%d)); return [s.x,s.y];})()" % (w,i))
def term_xy(c,t): return L.js("(()=>{const a=window.__lab; const s=a.controls.screenOf(a.bench.termWorld('%s','%s')); return [s.x,s.y];})()" % (c,t))
def drag(a,b,steps=8, hold=None):
    pg.mouse.move(a[0],a[1]); pg.mouse.down(); 
    for i in range(1,steps+1): pg.mouse.move(a[0]+(b[0]-a[0])*i/steps, a[1]+(b[1]-a[1])*i/steps); time.sleep(0.03)
    if hold: hold()
    pg.mouse.up(); time.sleep(0.15)
ids = json.loads(L.js("JSON.stringify(Object.fromEntries(window.__lab.bench.state.comps.map(c=>[c.type,c.id])))"))
ws = json.loads(L.js("JSON.stringify(window.__lab.bench.state.wires.map(w=>w.id))"))
B, Lb = ids['battery'], ids['bulb']
# اسحب البطارية والمصباح إلى مواضع مريحة
def comp_xy(c): return L.js("(()=>{const a=window.__lab; const s=a.controls.screenOf(a.bench.compWorld('%s')); return [s.x,s.y];})()" % c)
bench_pt = lambda x,z: L.js("(()=>{const a=window.__lab,b=a.bench; const v=b.root.localToWorld(new (a.camera.position.constructor)(%f,0.02,%f)); const s=a.controls.screenOf(v); return [s.x,s.y];})()" % (x,z))
drag(comp_xy(B), bench_pt(-0.3,-0.05)); drag(comp_xy(Lb), bench_pt(0.25,-0.05))
print('after move', L.js("JSON.stringify(window.__lab.bench.state.comps.map(c=>[c.type,+c.x.toFixed(2),+c.z.toFixed(2)]))"))
# وصّل السلك الأول: موجب ← طرف المصباح a  (مع لقطة أثناء الاقتراب)
drag(end_xy(ws[0],0), term_xy(B,'pos'), hold=lambda: L.shot('13_near_snap', 0.5))
drag(end_xy(ws[0],1), term_xy(Lb,'a'))
print('lit after 1 wire:', L.js("window.__lab.bench.res.anyLit"))
drag(end_xy(ws[1],0), term_xy(Lb,'b'))
drag(end_xy(ws[1],1), term_xy(B,'neg'))
print('lit after 2 wires:', L.js("window.__lab.bench.res.anyLit"), L.js("JSON.stringify(window.__lab.bench.state.wires.map(w=>w.ends))"))
print('phase', L.js("window.__lab.runner.phase"))
L.shot('14_lit', 1.5)
# توقّع ← جرّب (افصل طرفًا بالسحب) ← فسّر
pg.click('[data-ans=predict][data-i="0"]'); time.sleep(0.3)
print('phase', L.js("window.__lab.runner.phase"))
drag(term_xy(B,'neg'), bench_pt(0.0,0.25))
print('lit after detach:', L.js("window.__lab.bench.res.anyLit"), 'phase', L.js("window.__lab.runner.phase"))
L.shot('15_explain', 1.0)
pg.click('[data-ans=explain][data-i="0"]'); time.sleep(0.3); pg.click('[data-act=continue]'); time.sleep(0.3)
print('phase', L.js("window.__lab.runner.phase"))
for k in range(2):
    pg.click('[data-ans=closing][data-i="0"]'); time.sleep(0.3)
print('phase', L.js("window.__lab.runner.phase"), L.js("JSON.stringify(window.__lab.store.progress)"))
L.shot('16_done', 1.0)
print('errors:', L.errors[:8])
L.close()
