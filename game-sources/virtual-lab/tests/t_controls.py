# وسائل التحكم من البداية للنهاية: لوحة المفاتيح، اللمس، وثبات الأسهم بعد القوائم واللوحات وتبديل الأدوات والمهام
import sys, json, time; sys.path.insert(0, 'tests')
from lib import Lab
ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('  ✓', name)
    else: fail += 1; print('  ✗', name, extra)

print('أ) لوحة المفاتيح فقط — التجربة 1 كاملة')
L = Lab(1100, 640); L.fast(); pg = L.page; J = L.js
pg.keyboard.press('Tab')  # التركيز داخل الصفحة
pg.click('[data-mode=missions]'); pg.focus('[data-act=enter]'); pg.keyboard.press('Enter'); L.wait_mode('board')
pg.keyboard.press('Digit2'); L.wait_mode('cabinet')
check('التركيز على المشهد بعد الدخول', J("document.activeElement === window.__lab.canvas"))
def cab_take(idx):
    cur = J("window.__lab.controls.cabKbOn ? window.__lab.controls.cabFocus : -1")
    while cur != idx:
        pg.keyboard.press('ArrowRight' if cur < idx else 'ArrowLeft'); cur = J("window.__lab.controls.cabFocus")
    pg.keyboard.press('Enter')
cab_take(0); cab_take(2); cab_take(9); pg.keyboard.press('Enter')
check('أخذ الأدوات من الخزانة بالمفاتيح', J("JSON.stringify(window.__lab.tray)") == '{"battery":1,"bulb3":1,"wire":2}', J("JSON.stringify(window.__lab.tray)"))
pg.keyboard.press('Digit3'); L.wait_mode('bench')
# Tab من المشهد (لا عناصر على الطاولة) ينتقل طبيعيًا إلى أزرار الواجهة؛ نصل إلى الصينية ونضع الأدوات بـ Enter
for i in range(40):
    pg.keyboard.press('Tab')
    if J("!!document.activeElement.closest && !!document.activeElement.closest('.t-item')"): break
check('Tab يصل إلى الصينية', J("!!document.activeElement.closest('.t-item')"), J("document.activeElement.outerHTML.slice(0,80)"))
for i in range(4): pg.keyboard.press('Enter'); time.sleep(0.1)
check('وضع 4 أدوات على الطاولة بـ Enter', J("window.__lab.bench.state.comps.length===2 && window.__lab.bench.state.wires.length===2"), J("JSON.stringify([window.__lab.bench.state.comps.length, window.__lab.bench.state.wires.length, document.activeElement.tagName])"))
pg.keyboard.press('Escape'); J("window.__lab.canvas.focus()")
ids = json.loads(J("JSON.stringify({c:window.__lab.bench.state.comps.map(c=>[c.id,c.type]), w:window.__lab.bench.state.wires.map(w=>w.id)})"))
B = [c[0] for c in ids['c'] if c[1]=='battery'][0]; Lb = [c[0] for c in ids['c'] if c[1]=='bulb'][0]
def focus_to(pred):
    for i in range(40):
        if not J("document.activeElement === window.__lab.canvas"): J("window.__lab.canvas.focus()")
        pg.keyboard.press('Tab')
        if J("(()=>{const f=window.__lab.controls.focus; return !!f && (%s);})()" % pred): return True
    return False
def connect(w, e, c, t):
    assert focus_to("f.kind==='end' && f.id==='%s' && f.end===%d" % (w, e)), 'no end focus'
    pg.keyboard.press('Enter')
    assert focus_to("f.kind==='term' && f.id==='%s' && f.term==='%s'" % (c, t)), 'no term focus'
    pg.keyboard.press('Enter')
connect(ids['w'][0], 0, B, 'pos'); connect(ids['w'][0], 1, Lb, 'a'); connect(ids['w'][1], 0, Lb, 'b'); connect(ids['w'][1], 1, B, 'neg')
check('توصيل الدائرة بـ Tab و Enter ⇒ المصباح يضيء', J("window.__lab.bench.res.anyLit && window.__lab.runner.phase==='predict'"), J("JSON.stringify(window.__lab.bench.state.wires.map(w=>w.ends))"))
pg.keyboard.press('Control+z'); check('Ctrl+Z يتراجع عن آخر توصيل', J("!window.__lab.bench.res.anyLit"))
pg.keyboard.press('Control+y'); check('Ctrl+Y يعيده', J("window.__lab.bench.res.anyLit"))
assert focus_to("f.kind==='comp' && f.id==='%s'" % Lb); pg.keyboard.press('Enter'); pg.keyboard.press('KeyR')
check('R يدوّر المكوّن المحدد', J("window.__lab.bench.comp('%s').rot===45" % Lb))
pg.keyboard.press('Delete'); check('Delete يعيد المكوّن إلى الصينية (والأسلاك تتحرر)', J("window.__lab.bench.state.comps.length===1 && window.__lab.tray.bulb3===1"))
print('  أخطاء:', L.errors[:4]); L.close()

print('ب) ثبات الأسهم بعد القوائم واللوحات والأدوات والمهام')
L = Lab(1100, 640); L.fast(); pg = L.page; J = L.js
L.enter('free')
pos = lambda: json.loads(J("JSON.stringify([window.__lab.controls.ex.x, window.__lab.controls.ex.z, window.__lab.controls.ex.yaw])"))
orb = lambda: json.loads(J("JSON.stringify([window.__lab.controls.orb.az, window.__lab.controls.orb.pol, window.__lab.controls.orb.rad])"))
def hold(key, t=0.5): pg.keyboard.down(key); time.sleep(t); pg.keyboard.up(key); time.sleep(0.15)
def moved(fn, key, t=0.5):
    a = fn(); hold(key, t); b = fn(); return a != b
check('المشي بالسهم عند البداية', moved(pos, 'ArrowUp'))
pg.click('#hud [data-act=settings]'); time.sleep(0.2)
a = pos(); hold('ArrowUp', 0.3); check('الأسهم لا تحرك المشهد والنافذة مفتوحة', a == pos())
pg.keyboard.press('Escape'); check('Esc يغلق النافذة', J("window.__lab.ui.modalOpen===false"))
check('الأسهم تعمل بعد إغلاق الإعدادات', moved(pos, 'ArrowLeft'))
pg.click('#hud [data-act=panel-notebook]'); check('…وبعد فتح دفتر المختبر', moved(pos, 'ArrowUp'))
pg.click('#nb-text'); pg.keyboard.type('ملاحظة'); a = pos(); hold('ArrowUp', 0.3)
check('الكتابة في الدفتر لا تحرك المشهد', a == pos() and J("document.querySelector('#nb-text').value") == 'ملاحظة')
pg.click('[data-act=nb-add]'); check('…وبعد النقر على المشهد تعود الأسهم', moved(pos, 'ArrowDown'))
pg.click('#hud [data-act=panel-notebook]')
pg.click('#nav [data-act=go-cabinet]'); L.wait_mode('cabinet')
x,y = J("(()=>{const a=window.__lab,c=a.controls; const p=a.cellPicks[4]; const s=c.screenOf(p.position); return [s.x,s.y];})()"); pg.mouse.click(x,y)
pg.click('#nav [data-act=go-bench]'); L.wait_mode('bench')
check('الأسهم تدوّر مشهد الطاولة', moved(orb, 'ArrowLeft'))
pg.click('.t-item[data-tool=switch]'); check('…وبعد وضع أداة من الصينية', moved(orb, 'ArrowRight'))
sw = J("window.__lab.bench.state.comps[0].id")
x,y = J("(()=>{const a=window.__lab; const s=a.controls.screenOf(a.bench.compWorld('%s')); return [s.x,s.y];})()" % sw); pg.mouse.click(x,y)
check('نقر المفتاح يغلقه', J("window.__lab.bench.comp('%s').state.closed===true" % sw))
check('…وبعد تشغيل المفتاح وظهور الشريط السياقي', moved(orb, 'ArrowUp'))
pg.click('#ctx [data-ctx=rotr]'); check('…وبعد زر في الشريط السياقي', moved(orb, 'ArrowDown') and J("document.activeElement===window.__lab.canvas"))
pg.click('#hud [data-act=flow]'); check('…وبعد زر مسار التيار', moved(orb, 'ArrowLeft'))
pg.click('#hud [data-act=home]'); pg.click('#modal [data-act=yes]'); pg.click('[data-mode=guided]'); pg.click('[data-mission=m2]'); pg.click('[data-act=enter]'); L.wait_mode('board')
pg.keyboard.press('Digit3'); L.wait_mode('bench'); check('…وبعد الانتقال إلى مهمة أخرى', moved(orb, 'ArrowRight'))
pg.click('#panel-mission .x'); check('…وبعد طيّ بطاقة المهمة', moved(orb, 'ArrowLeft'))
pg.keyboard.press('Escape'); L.wait_mode('explore'); check('Esc يعود للتجول والأسهم تمشي', moved(pos, 'ArrowUp'))
print('  أخطاء:', L.errors[:4]); L.close()

print('ج) اللمس: الصينية والتوصيل بطريقة «انقر الطرف ثم المنفذ» وسحب الطرف')
L = Lab(1024, 600, touch=True); L.fast(); pg = L.page; J = L.js
pg.tap('[data-mode=free]'); pg.tap('[data-act=enter]'); L.wait_mode('explore')
pg.tap('#nav [data-act=go-cabinet]'); L.wait_mode('cabinet')
for i in (0, 2, 9, 9):
    x,y = J("(()=>{const a=window.__lab,c=a.controls; const p=a.cellPicks[%d]; const s=c.screenOf(p.position); return [s.x,s.y];})()" % i); pg.touchscreen.tap(x,y); time.sleep(0.15)
check('أخذ الأدوات باللمس', J("JSON.stringify(window.__lab.tray)") == '{"battery":1,"bulb3":1,"wire":2}', J("JSON.stringify(window.__lab.tray)"))
pg.tap('#nav [data-act=go-bench]'); L.wait_mode('bench')
for t in ('battery','bulb3','wire','wire'): pg.tap('.t-item[data-tool=%s]' % t); time.sleep(0.15)
check('وضع الأدوات باللمس', J("window.__lab.bench.state.comps.length===2 && window.__lab.bench.state.wires.length===2"))
ids = json.loads(J("JSON.stringify({c:Object.fromEntries(window.__lab.bench.state.comps.map(c=>[c.type,c.id])), w:window.__lab.bench.state.wires.map(w=>w.id)})"))
end = lambda w,i: J("(()=>{const a=window.__lab; const s=a.controls.screenOf(a.bench.endWorld('%s',%d)); return [s.x,s.y];})()" % (w,i))
term = lambda c,t: J("(()=>{const a=window.__lab; const s=a.controls.screenOf(a.bench.termWorld('%s','%s')); return [s.x,s.y];})()" % (c,t))
comp = lambda c: J("(()=>{const a=window.__lab; const s=a.controls.screenOf(a.bench.compWorld('%s')); return [s.x,s.y];})()" % c)
def taptap(w,i,c,t):
    x,y = end(w,i); pg.touchscreen.tap(x,y); time.sleep(0.2); armed = J("!!window.__lab.controls.armed")
    x,y = term(c,t); pg.touchscreen.tap(x,y); time.sleep(0.2); return armed
B, Lb = ids['c']['battery'], ids['c']['bulb']
a1 = taptap(ids['w'][0],0,B,'pos'); taptap(ids['w'][0],1,Lb,'a'); taptap(ids['w'][1],0,Lb,'b'); taptap(ids['w'][1],1,B,'neg')
check('النقر على الطرف يسلّحه (رسالة «انقر المنفذ»)', a1)
check('توصيل الدائرة باللمس ⇒ المصباح يضيء', J("window.__lab.bench.res.anyLit"), J("JSON.stringify(window.__lab.bench.state.wires.map(w=>w.ends))"))
# سحب باللمس عبر CDP: فصل طرف
cdp = pg.context.new_cdp_session(pg)
def touch_drag(a, b, steps=8):
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':a[0],'y':a[1]}]})
    for i in range(1, steps+1):
        cdp.send('Input.dispatchTouchEvent', {'type':'touchMove','touchPoints':[{'x':a[0]+(b[0]-a[0])*i/steps,'y':a[1]+(b[1]-a[1])*i/steps}]}); time.sleep(0.04)
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]}); time.sleep(0.25)
p = term(B,'neg'); touch_drag(p, [p[0]+120, p[1]+90])
check('سحب الطرف باللمس يفصله ⇒ المصباح ينطفئ', J("!window.__lab.bench.res.anyLit"))
p2 = end(ids['w'][1],1); touch_drag(p2, term(B,'neg'))
check('إعادة سحبه إلى المنفذ توصله ⇒ يضيء', J("window.__lab.bench.res.anyLit"))
# موضع فارغ على السجادة يُحسب من إحداثيات الطاولة نفسها (لا إزاحة بالبكسل) ليصحّ الفحص مع أي تأطير للكاميرا
free = J("""(()=>{const a=window.__lab,b=a.bench,c=a.controls; let best=null,bd=-1;
  for(const [x,z] of [[0.55,0.2],[-0.55,0.2],[0.55,-0.25],[-0.55,-0.25],[0,0.24],[0.3,0.22],[-0.3,0.22]]){ const s=c.screenOf(b.root.localToWorld(a.camera.position.clone().set(x,0,z)));
    if(document.elementFromPoint(s.x,s.y)!==a.canvas || c.pickBench(s.x,s.y)) continue; const d=Math.min(...b.state.comps.map(k=>Math.hypot(k.x-x,k.z-z))); if(d>bd){bd=d;best=[s.x,s.y];} }
  return best})()""")
x,y = term(B,'neg'); pg.touchscreen.tap(x,y); time.sleep(0.2); pg.touchscreen.tap(free[0],free[1]); time.sleep(0.2)
check('انقر الطرف ثم سطح الطاولة يفصله', J("!window.__lab.bench.res.anyLit && !window.__lab.controls.armed"))
x,y = end(ids['w'][1],1); pg.touchscreen.tap(x,y); time.sleep(0.2); x,y = comp(B); pg.touchscreen.tap(x-25,y); time.sleep(0.2)
check('انقر الطرف ثم جسم الأداة يوصله بأقرب منفذ', J("window.__lab.bench.state.wires.every(w=>w.ends[0]&&w.ends[1])"), J("JSON.stringify(window.__lab.bench.state.wires.map(w=>w.ends))"))
# تكبير بإصبعين
r0 = J("window.__lab.controls.orb.rad")
cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':[{'x':300,'y':130,'id':1},{'x':420,'y':130,'id':2}]})
for i in range(1,7):
    cdp.send('Input.dispatchTouchEvent', {'type':'touchMove','touchPoints':[{'x':300-i*20,'y':130,'id':1},{'x':420+i*20,'y':130,'id':2}]}); time.sleep(0.04)
cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]}); time.sleep(0.2)
check('تقريب بإصبعين', J("window.__lab.controls.orb.rad") < r0 - 0.05, str([r0, J("window.__lab.controls.orb.rad")]))
check('لا يبقى مؤشر عالقًا بعد اللمس', J("window.__lab.controls.pointers.size===0 && !window.__lab.controls.drag && !window.__lab.controls.pinch"))
print('  أخطاء:', L.errors[:4]); L.close()
print('\nالنتيجة: %d ناجح، %d فاشل' % (ok, fail))
