# الطالب الظاهر: التحميل، الخيار من شاشة البداية، المشي (أسهم + ضغطتان)، الوقوف في المحطات، الإمساك بالأدوات ووضعها
import sys, json, time, os; sys.path.insert(0, 'tests')
os.environ['LAB_BOY'] = '1'
from lib import Lab, ROOT
ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('  ✓', name)
    else: fail += 1; print('  ✗', name, extra)

ST = """(()=>{const a=window.__lab,b=a.boy,c=a.controls,T=window.__THREE_V||(window.__THREE_V=b.pos.clone());
  const hp=b.b.Head.getWorldPosition(T.clone()), ndc=hp.clone().project(a.camera);
  const hand=b.b[b.hand+'_Hand'].getWorldPosition(T.clone()), f2=b.b[b.hand+'_Finger2'].getWorldPosition(T.clone());
  let nan=false; for(const k in b.b){const q=b.b[k].quaternion; if(!isFinite(q.x+q.y+q.z+q.w)) nan=true;}
  return {mode:c.mode,st:b.station,arr:b.arrived,vis:b.root.visible,x:b.pos.x,z:b.pos.z,yaw:((b.yaw%(2*Math.PI))+2*Math.PI)%(2*Math.PI),speed:b.speed,walkW:b.walkW,reach:b.reachW,lean:b.lean,hand:b.hand,
    ex:[c.ex.x,c.ex.z],cam:[a.camera.position.x,a.camera.position.y,a.camera.position.z],head:[ndc.x,ndc.y,ndc.z],handPos:[hand.x,hand.y,hand.z],finger:[f2.x,f2.y,f2.z],nan,carry:!!b.carry,touch:!!b.touch}})()"""
def dist(a, b): return sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5

print('أ) التحميل والخيار في شاشة البداية')
L = Lab(1280, 720)
L.js("window.__lab.fps.checked=true; window.__lab.setQuality('low')")
check('نموذج الطالب محمَّل دون فشل', L.js("window.__lab.boy.ready && !window.__lab.boy.failed"))
info = L.js("(()=>{const b=window.__lab.boy; let m=0,sk=0; b.model.traverse(o=>{ if(o.isMesh) m++; if(o.isSkinnedMesh) sk++; }); return {m,sk,clips:Object.keys(b.act).sort(),bones:Object.keys(b.b).length,walk:b.walkSpeed}})()")
check('تسع قطع مكسوّة على هيكل واحد (رأس، عينان، جسم علوي بكمّيه ويديه، ثوب، ذيل البالطو وتفاصيله، غترة، عقال)', info['m'] == 9 and info['sk'] == 9, str(info))
names = L.js("(()=>{const n=[]; window.__lab.boy.model.traverse(o=>{ if(o.isMesh) n.push(o.name); }); return n.sort()})()")
check('الذراعان واليدان قطعة واحدة متصلة من النموذج الأصلي (لا أكمام منفصلة)', 'body' in names and 'lab_coat' not in names and 'hands_shoes' not in names, str(names))
check('حركات مسجّلة: وقوف، مشي، عمل على الطاولة، عمل بمستوى الصدر؛ وسرعة المشي نحو 1.16 م/ث', info['clips'] == ['idle', 'walk', 'work', 'workmid'] and 1.0 < info['walk'] < 1.35, str(info))
check('خيار «إظهار الطالب» ظاهر في شاشة البداية ومفعّل افتراضيًا', L.js("(()=>{const c=document.querySelector('[data-boy]'); if(!c) return false; const r=c.getBoundingClientRect(); return c.checked && r.top>0 && r.bottom<innerHeight;})()"))
check('الطالب مخفي خلف شاشة البداية', L.js("!window.__lab.boy.root.visible"))

print('ب) الدخول والمشي في وضع التجول')
L.page.click('[data-mode=free]'); L.page.click('[data-act=enter]'); L.ff(0.3)
s = L.js(ST)
check('يظهر عند الباب ويبدأ المشي إلى الداخل', s['vis'] and s['z'] > 2.2 and s['speed'] > 0.3, str(s))
L.ff(0.5); s = L.js(ST); check('حركة المشي مفعّلة أثناء السير', s['walkW'] > 0.6, str(s['walkW']))
L.ff(4); L.wait_mode('explore'); L.ff(0.5); s = L.js(ST)
check('يصل إلى موضع التجول ويتوقف (حركة الوقوف)', dist([s['x'], s['z']], s['ex']) < 0.08 and s['walkW'] < 0.1 and s['speed'] < 0.1, str(s))
check('الكاميرا خلفه بمنظور الشخص الثالث ورأسه داخل الصورة', 1.6 < dist(s['cam'][::2], [s['x'], s['z']]) < 2.6 and abs(s['head'][0]) < 0.9 and abs(s['head'][1]) < 0.9, str(s))
# الأسهم
x0, z0 = s['x'], s['z']
L.js("window.__lab.controls.keys.add('ArrowDown')"); L.ff(1.0); L.js("window.__lab.controls.keys.clear()"); s = L.js(ST)   # نحو المساحة المفتوحة قرب الباب
d = dist([x0, z0], [s['x'], s['z']])
check('الأسهم تحرّكه بسرعة مشي طبيعية (نحو 1.45 م في الثانية)', 1.1 < d < 1.6, 'd=%.2f' % d)
import math
want = math.atan2(s['x'] - x0, s['z'] - z0) % (2 * math.pi); dy = abs((s['yaw'] - want + math.pi) % (2 * math.pi) - math.pi)
check('وجهه في اتجاه حركته', dy < 0.35, 'dyaw=%.2f' % dy)
L.ff(0.6)
# ضغطة واحدة ثم ضغطتان
s0 = L.js(ST); px, py = 400, 470
L.page.mouse.click(px, py); L.ff(1.0); s = L.js(ST)
check('ضغطة واحدة على الأرض لا تحرّكه', dist([s0['x'], s0['z']], [s['x'], s['z']]) < 0.02, str(s))
time.sleep(0.6)
L.page.mouse.click(px, py, click_count=2)
tgt = L.js("(()=>{const c=window.__lab.controls; return c.walkPath ? c.walkPath[c.walkPath.length-1] : null})()")
check('ضغطتان متتاليتان تحددان وجهة ومسارًا', tgt is not None, str(tgt))
bad = 0
for i in range(40):
    L.ff(0.2)
    bad += L.js("(()=>{const a=window.__lab,b=a.boy; return a.room.colliders.some(c=>b.pos.x>c.x0-0.2&&b.pos.x<c.x1+0.2&&b.pos.z>c.z0-0.2&&b.pos.z<c.z1+0.2)?1:0})()")
s = L.js(ST)
check('يمشي إلى الوجهة ويقف عندها', tgt and dist([s['x'], s['z']], [tgt['x'], tgt['z']]) < 0.1 and s['speed'] < 0.1, str(s))
check('لا يخترق الطاولات أو الخزانة في الطريق', bad == 0, 'bad=%d' % bad)
# وجهة خلف الطاولات: المسار يلتف حول العوائق
p = L.js("(()=>{const a=window.__lab,b=a.boy; const path=b.nav.path({x:2.2,z:2.6},{x:-1.4,z:-2.9}); let okp=true, prev={x:2.2,z:2.6}; for(const q of path){ if(!b.nav.clear(prev,q)) okp=false; prev=q; } return {n:path.length, okp, end:path[path.length-1]}})()")
check('مخطط المسار يلتف حول الطاولات بخطوط خالية من العوائق', p['okp'] and p['n'] >= 2 and dist([p['end']['x'], p['end']['z']], [-1.4, -2.9]) < 0.05, str(p))

print('ج) طاولة العمل: يقف خلفها ويمسك الأدوات بيده')
L.js("window.__lab.goStation('bench')"); L.ff(8); L.wait_mode('bench'); L.ff(1); s = L.js(ST)
check('يصل خلف الطاولة مواجهًا الكاميرا', s['arr'] and abs(s['z'] + 1.065) < 0.03 and (s['yaw'] < 0.1 or s['yaw'] > 6.18), str(s))
check('رأسه ظاهر في مشهد الطاولة الافتراضي', abs(s['head'][0]) < 0.9 and -0.9 < s['head'][1] < 0.86, str(s['head']))
HANDS = """(()=>{const a=window.__lab,b=a.boy,T=b.pos.clone(); const o={}; for(const S of ['L','R']){ const h=b.b[S+'_Hand'].getWorldPosition(T.clone()), e=b.b[S+'_Forearm'].getWorldPosition(T.clone()), u=b.b[S+'_UpperArm'].getWorldPosition(T.clone());
  const v1=u.clone().sub(e).normalize(), v2=h.clone().sub(e).normalize(); o[S]={p:[h.x,h.y,h.z], elbow:Math.acos(Math.max(-1,Math.min(1,v1.dot(v2))))*180/Math.PI}; } o.work=b.workW; o.lid=b.b.REyeBlinkTop.position.x; return o})()"""
h = L.js(HANDS); top = 0.9
check('في وقفته أمام الطاولة تستند يداه إلى سطحها (لا تتدليان)', all(top + 0.005 < h[S]['p'][1] < top + 0.1 and -0.86 < h[S]['p'][2] < -0.55 for S in 'LR'), str(h))
check('وضعية العمل المسجّلة مفعّلة عند الطاولة والمرفقان منثنيان طبيعيًا', h['work'] > 0.2 and all(70 < h[S]['elbow'] < 165 for S in 'LR'), str(h))
lid = L.js("(()=>{const a=window.__lab,b=a.boy; let mn=1e9,mx=-1e9; for(let i=0;i<400;i++){ b.update(0.03); const x=b.b.REyeBlinkTop.position.x; mn=Math.min(mn,x); mx=Math.max(mx,x); } return [mn,mx]})()")
check('يرمش بعينيه (الجفن ينغلق ثم يعود خلال 12 ثانية)', lid[1] - lid[0] > 0.5, str(lid))
L.js("(()=>{const a=window.__lab; a.tray={battery:1,bulb3:1,switch:1,wire:3}; window.__c1=a.placeFromTray('battery',-0.3,-0.15).id;})()"); L.ff(0.2)
c = L.js("(()=>{const a=window.__lab,b=a.bench,v=b.views.get(window.__c1),c=b.comp(window.__c1); return {y:v.group.position.y,dx:Math.hypot(v.group.position.x-c.x,v.group.position.z-c.z),carry:!!a.boy.carry}})()")
check('الأداة الجديدة تُحمل من يده ولا تظهر فجأة في مكانها', c['carry'] and (c['y'] > 0.04 or c['dx'] > 0.05), str(c))
L.ff(0.36)
g = L.js("(()=>{const a=window.__lab,b=a.bench,v=b.views.get(window.__c1); const p=v.group.getWorldPosition(a.boy.pos.clone()); return [p.x,p.y+0.05,p.z]})()"); s = L.js(ST)
check('يده على الأداة أثناء حملها', dist(s['finger'], g) < 0.14 and s['reach'] > 0.85, 'd=%.3f reach=%.2f' % (dist(s['finger'], g), s['reach']))
L.ff(1.5)
c = L.js("(()=>{const a=window.__lab,b=a.bench,v=b.views.get(window.__c1),c=b.comp(window.__c1); return {y:v.group.position.y,dx:Math.hypot(v.group.position.x-c.x,v.group.position.z-c.z),carry:!!a.boy.carry,reach:a.boy.reachW}})()")
check('توضع الأداة في مكانها تمامًا ثم تعود يده', c['dx'] < 1e-6 and c['y'] < 0.005 and not c['carry'] and c['reach'] < 0.1, str(c))
# السحب
L.js("(()=>{const a=window.__lab,b=a.bench; b.dragComp=window.__c1;})()")
# نعومة الحركة: اليد تنتقل تدريجيًا (لا قفزة) وتصل خلال جزء من الثانية
# (تُقاس داخل نداء واحد حتى لا تتداخل معها إطارات الرسم الحقيقية)
steps = L.js("""(()=>{const a=window.__lab,b=a.boy,out=[]; let prev=b.b[b.hand+'_Hand'].getWorldPosition(b.pos.clone());
  for(let i=0;i<30;i++){ a.controls.update(0.03,0.03); a.bench.update(0.03,0.03); b.update(0.03); const h=b.b[b.hand+'_Hand'].getWorldPosition(b.pos.clone()); if(prev) out.push(h.distanceTo(prev)); prev=h; }
  return out})()""")
check('اليد تتحرك بنعومة: لا قفزة مفاجئة بين إطارين', max(steps) < 0.09, 'max=%.3f' % max(steps))
pk = steps.index(max(steps))
check('الحركة تتسارع ثم تتباطأ (ليست قفزة ولا سرعة ثابتة آلية)', 1 <= pk <= 12 and steps[0] < 0.7 * max(steps) and sum(steps[-5:]) / 5 < 0.3 * max(steps), str([round(x, 3) for x in steps[:16]]))
h = L.js(HANDS)
check('المرفق يبقى منثنيًا عند الإمساك بأداة قريبة (الذراع ليست مشدودة كعصا)', h[L.js("window.__lab.boy.hand")]['elbow'] < 168, str(h))
g = L.js("(()=>{const a=window.__lab; const p=a.boy.compTop(window.__c1,a.boy.pos.clone()); return [p.x,p.y,p.z]})()"); s = L.js(ST)
check('عند سحب أداة تتبعها يده وتقبض عليها', dist(s['finger'], g) < 0.13 and s['reach'] > 0.9, 'd=%.3f' % dist(s['finger'], g))
L.js("(()=>{const a=window.__lab,b=a.bench,c=b.comp(window.__c1); c.x=0.55; c.z=-0.2; b.place(c);})()"); L.ff(1.6)
g = L.js("(()=>{const a=window.__lab; const p=a.boy.compTop(window.__c1,a.boy.pos.clone()); return [p.x,p.y,p.z]})()"); s = L.js(ST)
check('ينتقل جانبيًا خلف الطاولة ليبقى قريبًا من الأداة', abs(s['x'] - 0.55) < 0.35 and dist(s['finger'], g) < 0.13, str([s['x'], dist(s['finger'], g)]))
L.js("(()=>{const a=window.__lab,b=a.bench,c=b.comp(window.__c1); c.x=0.2; c.z=0.3; b.place(c);})()"); L.ff(1.2); s = L.js(ST)
check('عند الحافة البعيدة عنه يميل ويمد ذراعه دون تشوّه (لا قيم فاسدة)', not s['nan'] and 0.3 < s['lean'] < 0.9, str(s['lean']))
L.js("(()=>{const a=window.__lab,b=a.bench,c=b.comp(window.__c1); c.x=-0.3; c.z=-0.15; b.place(c); b.dragComp=null;})()"); L.ff(1.5); s = L.js(ST)
check('بعد الإفلات تعود يده إلى وضعها الطبيعي', s['reach'] < 0.05 and s['lean'] < 0.05, str(s))
# الأسلاك والدائرة
r = L.js("""(()=>{const a=window.__lab,b=a.bench; const bulb=a.placeFromTray('bulb3',0.25,-0.15); const w1=b.addWire(null,0,0), w2=b.addWire(null,0,0.1);
  b.attach(w1.id,0,window.__c1,'pos'); b.attach(w1.id,1,bulb.id,'a'); b.attach(w2.id,0,window.__c1,'neg'); window.__w2=w2.id; window.__bulb=bulb.id; return {touch:!!a.boy.touch||!!a.boy.carry}})()""")
check('كل توصيل يحرّك يده نحو المنفذ', r['touch'], str(r))
L.js("window.__lab.controls.setArmed({wire:window.__w2,end:1})"); L.ff(1.0)
g = L.js("(()=>{const a=window.__lab; const p=a.bench.endWorld(window.__w2,1,a.boy.pos.clone()); return [p.x,p.y+0.03,p.z]})()"); s = L.js(ST)
check('عند حمل طرف سلك تمسك يده بالطرف', dist(s['finger'], g) < 0.14 and s['reach'] > 0.9, 'd=%.3f' % dist(s['finger'], g))
L.js("(()=>{const a=window.__lab; a.controls.setArmed(null); a.bench.attach(window.__w2,1,window.__bulb,'b');})()"); L.ff(1.2)
check('الدائرة تعمل علميًا كما هي مع وجود الطالب (المصباح يضيء)', L.js("window.__lab.bench.res.anyLit === true"))

print('د) الخزانة ولوحة المهمة')
L.js("window.__lab.goStation('cabinet')"); L.ff(8); L.wait_mode('cabinet'); L.ff(1); s = L.js(ST)
inside = L.js("(()=>{const a=window.__lab,b=a.boy; return a.room.colliders.some(c=>b.pos.x>c.x0-0.15&&b.pos.x<c.x1+0.15&&b.pos.z>c.z0-0.15&&b.pos.z<c.z1+0.15)})()")
check('يصل إلى الخزانة ويقف أمامها دون اختراقها', s['arr'] and not inside and s['x'] > 3.0, str(s))
n0 = L.js("window.__lab.tray.ammeter||0"); L.js("window.__lab.takeTool('ammeter')"); L.ff(0.35); s = L.js(ST)
check('أخذ أداة يمد يده نحوها وتُضاف إلى الصينية', s['reach'] > 0.6 and L.js("window.__lab.tray.ammeter||0") == n0 + 1, str(s['reach']))
L.ff(1.5); s = L.js(ST); check('تعود يده بعد الأخذ', s['reach'] < 0.1)
L.js("window.__lab.goStation('board')"); L.ff(9); L.wait_mode('board'); L.ff(0.5); s = L.js(ST)
check('يمشي إلى لوحة المهمة ويقف أمامها', s['arr'] and s['z'] < -1.5 and s['speed'] < 0.1, str(s))

print('هـ) الإخفاء والإظهار وتقليل الحركة')
L.js("window.__lab.goStation('explore')"); L.wait_mode('explore'); L.ff(0.5)
L.js("(()=>{const a=window.__lab; a.settings.showBoy=false; a.boy.setShown(false);})()"); L.ff(0.3); s = L.js(ST)
check('إخفاؤه يعيد المنظور المباشر (الكاميرا في موضع التحكم بارتفاع العين)', (not s['vis']) and dist(s['cam'][::2], s['ex']) < 0.02 and abs(s['cam'][1] - 1.55) < 0.02, str(s))
L.js("(()=>{const a=window.__lab; a.settings.showBoy=true; a.boy.setShown(true);})()"); L.ff(6); s = L.js(ST)
check('إظهاره من جديد يدخله من الباب إلى موضعه', s['vis'] and dist([s['x'], s['z']], s['ex']) < 0.1, str(s))
L.js("window.__lab.settings.reduceMotion=true; window.__lab.goStation('bench')"); L.wait_mode('bench'); L.ff(0.1); s = L.js(ST)
check('مع «تقليل الحركة» ينتقل فورًا بلا مشي', s['arr'] and abs(s['z'] + 1.065) < 0.01, str(s))
L.js("window.__lab.exitToTitle()"); L.ff(0.1)
check('يختفي عند العودة إلى شاشة البداية', L.js("!window.__lab.boy.root.visible"))
check('لا أخطاء في المتصفح طوال التجربة', len(L.errors) == 0, str(L.errors[:3]))
L.shot('boy_final', 0.2); L.browser.close(); L.pw.stop()

print('و) الملف الواحد بلا إنترنت يتضمن الطالب')
L = Lab(1024, 600, url='file://' + ROOT + '/dist-single/virtual-electricity-lab.html', offline=True)
check('يُحمَّل الطالب من الملف الواحد والشبكة مقطوعة', L.js("window.__lab.boy.ready && !window.__lab.boy.failed"))
L.page.click('[data-mode=free]'); L.page.click('[data-act=enter]'); L.ff(5)
check('يدخل ويمشي في نسخة الملف الواحد', L.js("window.__lab.boy.root.visible && window.__lab.boy.arrived") and len(L.errors) == 0, str(L.errors[:3]))
L.browser.close(); L.pw.stop()

print('ز) شاشة هاتف طولية باللمس')
L = Lab(390, 844, touch=True, scale=2)
L.page.tap('[data-mode=free]'); L.page.tap('[data-act=enter]'); L.ff(5); L.wait_mode('explore'); L.ff(0.5); s = L.js(ST)
check('الطالب ظاهر في شاشة الهاتف', s['vis'] and abs(s['head'][0]) < 0.95 and abs(s['head'][1]) < 0.95, str(s['head']))
x0, z0 = s['x'], s['z']
L.js("""(()=>{const d=window.__lab.canvas, t0=performance.now(); const ev=(type,t)=>d.dispatchEvent(new PointerEvent(type,{pointerId:7,pointerType:'touch',isPrimary:true,clientX:140,clientY:520,bubbles:true,button:0,buttons:type==='pointerdown'?1:0}));
  ev('pointerdown'); ev('pointerup'); ev('pointerdown'); ev('pointerup');})()"""); L.ff(4); s = L.js(ST)
check('الضغط مرتين باللمس يجعله يمشي', dist([x0, z0], [s['x'], s['z']]) > 0.3, str([x0, z0, s['x'], s['z']]))
L.js("window.__lab.goStation('bench')"); L.ff(8); L.wait_mode('bench'); L.ff(1); s = L.js(ST)
check('يظهر خلف الطاولة في الوضع الطولي', s['arr'] and abs(s['head'][0]) < 0.95 and abs(s['head'][1]) < 0.95, str(s['head']))
L.shot('boy_phone_bench', 0.4)
check('لا أخطاء على الهاتف', len(L.errors) == 0, str(L.errors[:3]))
L.browser.close(); L.pw.stop()

print('\nالنتيجة: %d ناجح، %d فاشل' % (ok, fail))
