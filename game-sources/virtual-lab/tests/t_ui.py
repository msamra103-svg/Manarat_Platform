# مسارات الواجهة بأحداث ماوس حقيقية: سحب من الصينية، الشريط السياقي، التنبيهات، الدفتر، لوحة المعلم
import sys, json, time; sys.path.insert(0, 'tests')
from lib import Lab
ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('  ✓', name)
    else: fail += 1; print('  ✗', name, extra)
L = Lab(1280, 720); L.fast(); pg = L.page; J = L.js
L.enter('free'); L.js("(()=>{const a=window.__lab; for (const t of ['battery','bulb3','switch','sample','resistor','ammeter','wire','wire','wire']) a.takeTool(t);})()")
L.go('bench')
scr = lambda x,z: J("(()=>{const a=window.__lab,b=a.bench; const v=b.root.localToWorld(new (a.camera.position.constructor)(%f,0.02,%f)); const s=a.controls.screenOf(v); return [s.x,s.y];})()" % (x,z))
comp = lambda c: J("(()=>{const a=window.__lab; const s=a.controls.screenOf(a.bench.compWorld('%s')); return [s.x,s.y];})()" % c)
def drag(a,b,steps=8):
    pg.mouse.move(a[0],a[1]); pg.mouse.down()
    for i in range(1,steps+1): pg.mouse.move(a[0]+(b[0]-a[0])*i/steps, a[1]+(b[1]-a[1])*i/steps); time.sleep(0.03)
    pg.mouse.up(); time.sleep(0.2)
def from_tray(tool, x, z):
    bb = pg.locator('.t-item[data-tool=%s]' % tool).bounding_box(); drag([bb['x']+bb['width']/2, bb['y']+bb['height']/2], scr(x,z), 10)
    return J("(()=>{const c=window.__lab.bench.state.comps; const k=c[c.length-1]; return JSON.stringify([k.id,k.type,+k.x.toFixed(2),+k.z.toFixed(2)]);})()")
r = json.loads(from_tray('battery', -0.4, -0.1)); B = r[0]
check('سحب أداة من الصينية إلى موضع محدد على الطاولة', r[1]=='battery' and abs(r[2]+0.4)<0.05 and abs(r[3]+0.1)<0.05, str(r))
Lb = json.loads(from_tray('bulb3', 0.1, -0.1))[0]; S = json.loads(from_tray('switch', -0.15, 0.15))[0]
check('الصينية تنقص بعد السحب', J("!window.__lab.tray.battery && !window.__lab.tray.bulb3"))
# أسلاك عبر الواجهة البرمجية ثم تجربة الشريط السياقي
J("(()=>{const b=window.__lab.bench; const w=(x,t,y,u)=>{const W=b.addWire(); b.attach(W.id,0,x,t); b.attach(W.id,1,y,u); return W.id;}; window.W1=w('%s','pos','%s','a'); w('%s','b','%s','a'); w('%s','b','%s','neg');})()" % (B,S,S,Lb,Lb,B))
x,y = comp(S); pg.mouse.click(x,y); time.sleep(0.2)
check('نقر المفتاح يغلقه ويضيء المصباح', J("window.__lab.bench.res.anyLit"))
x,y = comp(B); pg.mouse.click(x,y); time.sleep(0.2)
check('تحديد البطارية يظهر شريطها', pg.is_visible('#ctx [data-ctx="cells+"]'))
pg.click('#ctx [data-ctx="cells+"]'); pg.click('#ctx [data-ctx="cells+"]'); time.sleep(2.2)
check('زيادة الأعمدة إلى 6 فولت ⇒ يحترق مصباح 3 فولت + تنبيه', J("window.__lab.bench.comp('%s').state.blown" % Lb) and 'احترق' in pg.inner_text('#alerts'))
pg.click('#ctx [data-ctx="cells-"]'); pg.click('#ctx [data-ctx="cells-"]')
x,y = comp(Lb); pg.mouse.click(x,y); time.sleep(0.2); pg.click('#ctx [data-ctx=newbulb]'); time.sleep(0.2)
check('«مصباح جديد» يعيد الإضاءة ويخفي التنبيه', J("window.__lab.bench.res.anyLit") and J("document.querySelectorAll('#alerts .alert').length")==0)
pg.click('#ctx [data-ctx=unscrew]'); check('«فكّ المصباح» يطفئه', J("!window.__lab.bench.res.anyLit")); pg.click('#ctx [data-ctx=unscrew]')
pg.click('#ctx [data-ctx=rotr]'); check('زر التدوير', J("window.__lab.bench.comp('%s').rot" % Lb) == 315)
# تحريك مكوّن موصول: الأسلاك تبقى مرتبطة والدائرة تعمل
drag(comp(Lb), scr(0.35, 0.1)); 
check('تحريك مصباح موصول يبقيه مضيئًا وأسلاكه مرتبطة', J("window.__lab.bench.res.anyLit && Math.abs(window.__lab.bench.comp('%s').x-0.35)<0.06" % Lb), J("JSON.stringify(window.__lab.bench.comp('%s'))" % Lb))
# قصر ثم زر التنبيه
J("(()=>{const b=window.__lab.bench; const W=b.addWire(); b.attach(W.id,0,'%s','pos'); b.attach(W.id,1,'%s','neg'); window.WS=W.id;})()" % (B,B)); time.sleep(2.0)
check('تنبيه القصر يظهر بزر «بدّل المصهر»', pg.is_visible('#alerts [data-alert=fuse]'))
# حدّد سلك القصر بالنقر على جسمه ثم أعده
mid = J("(()=>{const a=window.__lab,b=a.bench,c=a.controls; const v=b.wviews.get(window.WS); for (const t of [0.5,0.4,0.6,0.3,0.7,0.2,0.8]) { const p=b.root.localToWorld(v.curve.getPointAt(t)); const s=c.screenOf(p); const k=c.pickBench(s.x,s.y); if (k && k.kind==='wire' && k.id===window.WS) return [s.x,s.y]; } return [0,0]; })()")
pg.mouse.click(mid[0], mid[1]); time.sleep(0.2)
check('النقر على جسم السلك يحدده', J("window.__lab.bench.selection && window.__lab.bench.selection.kind==='wire'"), J("JSON.stringify(window.__lab.bench.selection)"))
if J("window.__lab.bench.selection && window.__lab.bench.selection.kind==='wire'"): pg.click('#ctx [data-ctx=return]')
else: J("window.__lab.bench.removeWire(window.WS)")
pg.click('#alerts [data-alert=fuse]'); time.sleep(1.5)
check('إزالة سلك القصر ثم تبديل المصهر ⇒ يضيء', J("window.__lab.bench.res.anyLit && !window.__lab.bench.wire(window.WS)"), J("JSON.stringify([window.__lab.bench.res.anyLit, !!window.__lab.bench.wire(window.WS)])"))
# حامل العينات والمقاومة عبر الشريط
X = json.loads(from_tray('sample', 0.0, 0.28))[0]; x,y = comp(X); pg.mouse.click(x,y); time.sleep(0.2)
pg.click('#ctx [data-ctx=mat][data-v=glass]'); check('تبديل العينة من الشريط', J("window.__lab.bench.comp('%s').props.material" % X)=='glass')
pg.click('#ctx [data-ctx=return]'); check('«أعِدها» يعيد الأداة إلى الصينية', J("!window.__lab.bench.comp('%s') && window.__lab.tray.sample===1" % X))
R = json.loads(from_tray('resistor', 0.0, 0.28))[0]; x,y = comp(R); pg.mouse.click(x,y); time.sleep(0.2); pg.click('#ctx [data-ctx=ohms][data-v="50"]')
check('تغيير قيمة المقاومة من الشريط', J("window.__lab.bench.comp('%s').props.ohms" % R)==50)
pg.mouse.click(*scr(0.6, 0.3)); check('النقر على سطح فارغ يلغي التحديد', J("!window.__lab.bench.selection") and pg.is_hidden('#ctx'))
# الدفتر
pg.click('#acts [data-act=record]'); pg.click('#hud [data-act=panel-notebook]'); time.sleep(0.2)
check('«سجّل القراءة» يضيف قياسًا إلى الدفتر', 'قياس' in pg.inner_text('#panel-notebook'))
pg.fill('#nb-text', 'المصباح يضيء عند إغلاق المفتاح.'); pg.click('[data-act=nb-add]')
check('إضافة ملاحظة مكتوبة', 'المصباح يضيء عند إغلاق المفتاح.' in pg.inner_text('#panel-notebook'))
pg.click('#hud [data-act=panel-notebook]')
# مسار التيار والتراجع وإعادة التجربة
pg.click('#hud [data-act=flow]'); time.sleep(0.6)
check('طبقة مسار التيار تظهر أسهمًا على الأسلاك', J("[...window.__lab.bench.wviews.values()].some(v=>v.arrows.some(a=>a.visible))"))
n = J("window.__lab.bench.state.comps.length"); pg.click('#hud [data-act=undo]'); pg.click('#hud [data-act=undo]')
check('زر التراجع يعيد حالة سابقة', J("window.__lab.bench.hi") >= 0 and J("window.__lab.bench.canRedo()"))
pg.click('#hud [data-act=restart]'); pg.click('#modal [data-act=yes]'); check('إعادة التجربة بعد التأكيد', J("window.__lab.bench.isEmpty()"))
# لوحة المعلم: تعديل سؤال ختامي وتعطيل تجربة
pg.click('#hud [data-act=home]'); pg.click('#modal [data-act=yes]'); pg.click('[data-act=teacher]')
pg.click('#modal input[data-cfg="missions.m9"]'); pg.click('#modal [data-t=q]'); pg.fill('#modal input[data-q="0"][data-f=q]', 'سؤال المعلم التجريبي؟'); pg.keyboard.press('Tab')
pg.click('#modal [data-t=sum]'); s_ok = 'ملخص ما جرى' in pg.inner_text('#modal'); pg.click('#modal .foot [data-act=close-modal]')
check('لوحة المعلم: تعطيل التجربة 9 يخفيها من القائمة', pg.locator('[data-mission=m9]').count()==0 and s_ok)
check('لوحة المعلم: السؤال المعدّل محفوظ ويُستخدم', J("window.__lab.cfg.questions.m1[0].q")=='سؤال المعلم التجريبي؟')
J("(()=>{const a=window.__lab; a.resetData(); })()")
print('  أخطاء:', L.errors[:5]); L.close()
print('\nالنتيجة: %d ناجح، %d فاشل' % (ok, fail))
