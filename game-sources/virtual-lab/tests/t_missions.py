# اختبار منطق التجارب التسع عبر الواجهة البرمجية (بناء دوائر فعلية، ثم التحقق من أطوار المهمة)
import sys, json, time; sys.path.insert(0, 'tests')
from lib import Lab
L = Lab(900, 520); L.fast()
ok = fail = 0
def check(name, cond, extra=''):
    global ok, fail
    if cond: ok += 1; print('  ✓', name)
    else: fail += 1; print('  ✗', name, extra)
J = lambda code: L.js(code)
J("""window.T = {
  a: window.__lab, get b(){return this.a.bench}, get r(){return this.a.runner},
  start(id, mode){ this.a.startSession(mode||'missions', id); this.a.controls.finishTween(); this.a.controls.goTo('bench'); },
  add(tool,x,z,extra){ return this.b.addComponent(tool,x,z,extra).id; },
  wire(c1,t1,c2,t2){ const w=this.b.addWire(); this.b.attach(w.id,0,c1,t1); this.b.attach(w.id,1,c2,t2); return w.id; },
  phase(){ return this.r.phase; }, lit(){ return this.b.res.lit.length; },
  finish(){ const r=this.r; if(r.phase==='explain'){ r.answerExplain(r.m.poe.explain.correct); r.continueAfterExplain(); } let g=0; while(r.phase==='closing' && g++<9){ r.answerClosing(r.questions()[r.closingIdx].correct); } return r.phase; },
}; true""")
wait = lambda s: time.sleep(s)

print('م1 — دائرة بسيطة')
J("T.start('m1'); T.B=T.add('battery',-0.3,0); T.L=T.add('bulb3',0.2,0); T.w1=T.wire(T.B,'pos',T.L,'a');")
check('سلك واحد لا يكفي', J("T.lit()===0 && T.phase()==='build'"))
J("T.w2=T.wire(T.L,'b',T.B,'neg')")
check('اكتمل المسار ⇒ توقّع', J("T.lit()===1 && T.phase()==='predict'"))
J("T.r.answerPredict(1); T.b.detach(T.w2,1)")
check('فصل طرف ⇒ فسّر', J("T.lit()===0 && T.phase()==='explain'"), J("T.phase()"))
J("T.r.answerExplain(1)"); check('تفسير خاطئ يُحتسب محاولة', J("T.r.stats.attempts===1 && T.phase()==='explain'"))
check('إكمال', J("T.finish()")=='done' and J("T.a.store.progress.m1.got")==2, J("JSON.stringify(T.a.store.progress.m1)"))

print('م2 — المفتوحة والمغلقة')
J("T.start('m2'); T.B=T.add('battery',-0.3,0); T.L=T.add('bulb3',0.3,0); T.S=T.add('switch',0,0.15); T.w1=T.wire(T.B,'pos',T.S,'a'); T.w2=T.wire(T.S,'b',T.L,'a'); T.w3=T.wire(T.L,'b',T.B,'neg');")
check('المفتاح يتحكم (هدف 1)', J("T.r.view.goals[0].done && !T.r.view.goals[1].done"))
J("T.b.toggleSwitch(T.S); T.a.recordMeasurement(); T.b.toggleSwitch(T.S); T.a.recordMeasurement();")
check('إغلاق/فتح + تسجيلان ⇒ توقّع', J("T.phase()")=='predict', J("JSON.stringify(T.r.view.goals)"))
J("T.r.answerPredict(0); T.b.detach(T.w1,1); T.b.detach(T.w2,0); T.b.detach(T.w2,1); T.b.detach(T.w3,1); T.b.attach(T.w1,1,T.L,'a'); T.b.attach(T.w2,0,T.L,'b'); T.b.detach(T.w3,0); T.b.attach(T.w2,1,T.S,'a'); T.b.attach(T.w3,0,T.S,'b'); T.b.attach(T.w3,1,T.B,'neg');")
check('بعد نقل المفتاح: ما زال في طور جرّب', J("T.phase()")=='try')
J("T.b.toggleSwitch(T.S)"); check('مضيء بالمفتاح في الجهة الأخرى', J("T.lit()===1"))
J("T.b.toggleSwitch(T.S)"); check('⇒ فسّر', J("T.phase()")=='explain', J("JSON.stringify(T.r.mem)"))
check('إكمال', J("T.finish()")=='done')

print('م3 — المواد')
J("T.start('m3'); T.B=T.add('battery',-0.3,0); T.L=T.add('bulb3',0.3,0); T.X=T.add('sample',0,0.15); T.wire(T.B,'pos',T.X,'a'); T.wire(T.X,'b',T.L,'a'); T.wire(T.L,'b',T.B,'neg');")
check('دائرة الاختبار ⇒ توقّع', J("T.phase()")=='predict')
J("T.r.answerPredict(0)")
J("T.b.setProp(T.X,'material','plastic')"); check('اختبار بلا توقع لا يُحتسب', J("Object.keys(T.r.mem.tested||{}).length===0"))
J("for (const [m,p] of [['plastic','i'],['copper','c'],['iron','c'],['wood','i'],['glass','c'],['graphite','i']]) { T.r.predictSample(m,p); T.b.setProp(T.X,'material',m); }")
check('6 مواد ⇒ فسّر', J("T.phase()")=='explain', J("JSON.stringify(T.r.mem.tested)"))
check('النتائج صحيحة علميًا', J("(()=>{const t=T.r.mem.tested; return t.copper.lit && t.iron.lit && !t.plastic.lit && !t.wood.lit && !t.glass.lit && t.graphite.lit && t.graphite.level==='dim';})()"))
check('إكمال', J("T.finish()")=='done')

print('م4 — التوالي')
J("T.start('m4'); T.B=T.add('battery',-0.3,0); T.L1=T.add('bulb3',0.1,0); T.L2=T.add('bulb3',0.4,0); T.wire(T.B,'pos',T.L1,'a'); T.wire(T.L1,'b',T.L2,'a'); T.wire(T.L2,'b',T.B,'neg');")
check('توالٍ ⇒ توقّع', J("T.phase()")=='predict' and J("T.lit()")==2)
J("T.r.answerPredict(0); T.b.setState(T.L1,'removed',true)")
check('فك مصباح يطفئ الآخر ⇒ فسّر', J("T.lit()===0") and J("T.phase()")=='explain')
check('إكمال', J("T.finish()")=='done')
print('   (توازٍ لا يحقق هدف التوالي)')
J("T.start('m4'); T.B=T.add('battery',-0.3,0); T.L1=T.add('bulb3',0.1,0); T.L2=T.add('bulb3',0.4,0); T.wire(T.B,'pos',T.L1,'a'); T.wire(T.L1,'b',T.B,'neg'); T.wire(T.L1,'a',T.L2,'a'); T.wire(T.L2,'b',T.L1,'b');")
check('توازٍ في مهمة التوالي يبقى في البناء', J("T.phase()")=='build' and J("T.lit()")==2)

print('م5 — التوازي')
J("T.start('m5'); T.B=T.add('battery',-0.3,0); T.L1=T.add('bulb3',0.1,0); T.L2=T.add('bulb3',0.4,0); T.wc=T.wire(T.B,'pos',T.L1,'a'); T.wire(T.L1,'b',T.B,'neg'); T.wire(T.L1,'a',T.L2,'a'); T.wire(T.L2,'b',T.L1,'b');")
check('توازٍ ⇒ توقّع', J("T.phase()")=='predict')
J("T.r.answerPredict(0); T.b.setState(T.L2,'removed',true)")
check('فك مصباح لا يطفئ الآخر ⇒ فسّر', J("T.lit()===1") and J("T.phase()")=='explain')
J("T.b.setState(T.L2,'removed',false); T.b.detach(T.wc,0)"); check('فصل السلك المشترك يطفئ الفرعين', J("T.lit()===0"))
check('إكمال', J("T.finish()")=='done')

print('م6 — مفاتيح مستقلة')
J("T.start('m6'); T.B=T.add('battery',-0.5,0); T.L1=T.add('bulb3',0.2,-0.15); T.L2=T.add('bulb3',0.2,0.2); T.S1=T.add('switch',-0.1,-0.15); T.S2=T.add('switch',-0.1,0.2); T.c1=T.wire(T.B,'pos',T.S1,'a'); T.wire(T.S1,'b',T.L1,'a'); T.wire(T.L1,'b',T.B,'neg'); T.c2=T.wire(T.B,'pos',T.S2,'a'); T.wire(T.S2,'b',T.L2,'a'); T.wire(T.L2,'b',T.B,'neg');")
check('الاستقلال (هدف 1)', J("T.r.view.goals[0].done"))
J("T.b.toggleSwitch(T.S1)"); a=J("T.lit()"); J("T.b.toggleSwitch(T.S1); T.b.toggleSwitch(T.S2)"); b=J("T.lit()"); J("T.b.toggleSwitch(T.S1)"); c=J("T.lit()")
check('الحالات الثلاث ⇒ توقّع', (a,b,c)==(1,1,2) and J("T.phase()")=='predict', str((a,b,c)))
J("T.r.answerPredict(0); T.S3=T.add('switch',-0.35,0.25); T.b.detach(T.c1,0); T.b.detach(T.c2,0); T.wire(T.B,'pos',T.S3,'a'); T.b.attach(T.c1,0,T.S3,'b'); T.b.attach(T.c2,0,T.S3,'b');")
check('مفتاح رئيس مفتوح ⇒ الكل مطفأ', J("T.lit()===0"))
J("T.b.toggleSwitch(T.S3)"); check('مغلق ⇒ يضيئان ⇒ فسّر', J("T.lit()===2") and J("T.phase()")=='explain', J("T.phase()"))
check('إكمال', J("T.finish()")=='done')

print('م7 — القياس')
J("T.start('m7'); T.P=T.add('supply',-0.45,-0.1); T.L=T.add('bulb6',0.3,0); T.A=T.add('ammeter',-0.05,-0.15); T.V=T.add('voltmeter',0.5,-0.2); T.wire(T.P,'pos',T.A,'pos'); T.wire(T.A,'neg',T.L,'a'); T.wire(T.L,'b',T.P,'neg');")
check('الأميتر على التوالي (هدف 1 فقط)', J("T.r.view.goals[0].done && !T.r.view.goals[1].done"))
J("T.wire(T.V,'pos',T.L,'a'); T.wire(T.V,'neg',T.L,'b')"); check('الفولتميتر على التوازي ⇒ توقّع', J("T.phase()")=='predict')
J("T.r.answerPredict(0)")
rs=[]
for v in [3,4.5,6]:
    J("T.b.setProp(T.P,'volts',%s); T.a.recordMeasurement()" % v); rs.append(json.loads(J("JSON.stringify([T.b.res.comp[T.A].reading, T.b.res.comp[T.V].reading])")))
print('   قراءات:', [[round(x,3) for x in r] for r in rs], ' V/I:', [round(r[1]/r[0],2) for r in rs])
check('V/I ثابت ≈ 20 أوم', all(abs(r[1]/r[0]-20)<0.05 for r in rs))
check('التيار يتضاعف بتضاعف الجهد', abs(rs[2][0]/rs[0][0]-2)<0.02)
check('3 قراءات ⇒ فسّر', J("T.phase()")=='explain')
check('إكمال', J("T.finish()")=='done')

print('م8 — الأعطال (الأنواع الأربعة)')
for kind in ['wire','bulb','battery','switch']:
    J("T.a.cfg.fault='%s'; T.start('m8')" % kind)
    check(kind+': الدائرة الجاهزة لا تضيء', J("T.lit()===0 && T.r.mem.fault==='%s'" % kind))
    wrong = 'bulb' if kind != 'bulb' else 'wire'
    J("T.r.diagnose('%s')" % wrong); check(kind+': تشخيص خاطئ يُسجَّل محاولة', J("!T.r.mem.diagnosed && T.r.stats.attempts===1"))
    J("T.r.diagnose('%s')" % kind)
    ids = "T.r.mem.ids"
    if kind=='wire': J("(()=>{const i=%s,b=T.b; b.removeWire(i.wire); const w=b.addWire(); b.attach(w.id,0,i.sw,'b'); b.attach(w.id,1,i.bulb,'a');})()" % ids)
    if kind=='bulb': J("T.b.replaceBulb(%s.bulb)" % ids)
    if kind=='battery': J("T.b.replaceCells(%s.battery)" % ids)
    if kind=='switch': J("(()=>{const i=%s,b=T.b; b.select({kind:'comp',id:i.sw}); T.a.returnSelected(); const s=T.a.placeFromTray('switch',0,0.12); b.toggleSwitch(s.id); for(const w of b.state.wires){ w.ends.forEach((e,k)=>{ if(!e){ const used=b.state.wires.some(x=>x.ends.some(y=>y&&y.c===s.id&&y.t==='a')); b.attach(w.id,k,s.id, used?'b':'a'); } }); } i.sw=s.id; })()" % ids)
    check(kind+': الإصلاح يضيء المصباح ⇒ توقّع', J("T.lit()===1") and J("T.phase()")=='predict', J("T.phase()")+' '+J("JSON.stringify(T.b.state.wires.map(w=>w.ends))"))
    J("T.r.answerPredict(0); T.Vm=T.add('voltmeter',0.45,0.2); T.b.toggleSwitch(%s.sw); T.wire(T.Vm,'pos',%s.sw,'a'); T.wire(T.Vm,'neg',%s.sw,'b');" % (ids,ids,ids))
    rd = J("Math.abs(T.b.res.comp[T.Vm].reading)")
    check(kind+': فولتميتر عبر المفتاح المفتوح ≈ 3 فولت ⇒ فسّر', abs(rd-3)<0.05 and J("T.phase()")=='explain', str(rd))
    check(kind+': إكمال', J("T.finish()")=='done')
J("T.a.cfg.fault='random'")

print('م9 — المقاومة')
J("T.start('m9'); T.B=T.add('battery',-0.45,0); T.A=T.add('ammeter',-0.1,-0.15); T.R=T.add('resistor',0.2,0.15); T.L=T.add('bulb3',0.45,-0.05); T.wire(T.B,'pos',T.A,'pos'); T.wire(T.A,'neg',T.R,'a'); T.wire(T.R,'b',T.L,'a'); T.wire(T.L,'b',T.B,'neg');")
check('سلسلة التوالي ⇒ توقّع', J("T.phase()")=='predict')
J("T.r.answerPredict(0)"); cur=[]
for o in [5,20,100]:
    J("T.b.setProp(T.R,'ohms',%d); T.a.recordMeasurement()" % o); cur.append(J("T.b.res.comp[T.A].reading"))
print('   التيارات:', [round(x,3) for x in cur])
check('التيار يقل بزيادة المقاومة', cur[0]>cur[1]>cur[2])
check('3 قراءات ⇒ فسّر ثم إكمال', J("T.phase()")=='explain' and J("T.finish()")=='done')

print('القصر والحماية والاحتراق والتراجع')
J("T.start(null,'free'); T.B=T.add('battery',-0.3,0); T.L=T.add('bulb3',0.2,0); T.wire(T.B,'pos',T.L,'a'); T.wire(T.L,'b',T.B,'neg'); T.ws=T.wire(T.B,'pos',T.B,'neg');")
check('قصر مكتشف فورًا', J("!!T.b.res.short && T.b.res.short.current>3 && T.b.res.short.current<20"), J("JSON.stringify(T.b.res.short)"))
wait(2.5)
check('المصهر فصل بعد لحظة + تنبيه تعليمي', J("T.b.comp(T.B).state.tripped && T.b.res.comp[T.B].iOut===0 && document.querySelectorAll('#alerts .alert.danger').length===1"))
J("T.b.resetProtection(T.B)"); wait(2.5)
check('إعادة الضبط مع بقاء القصر تفصل من جديد', J("T.b.comp(T.B).state.tripped"))
J("T.b.removeWire(T.ws); T.b.resetProtection(T.B)"); wait(1.5)
check('إزالة السبب ثم إعادة الضبط ⇒ يضيء', J("T.lit()===1 && !T.b.comp(T.B).state.tripped && document.querySelectorAll('#alerts .alert.danger').length===0"))
J("T.b.setProp(T.B,'cells',4)"); check('6 فولت على مصباح 3 فولت ⇒ تحذير', J("T.b.res.diags.some(d=>d.code==='bulb_over')"))
wait(3.0); check('احتراق الفتيل بعد لحظة', J("T.b.comp(T.L).state.blown && T.lit()===0"))
J("T.b.setProp(T.B,'cells',2); T.b.replaceBulb(T.L)"); check('مصباح جديد بجهد مناسب يضيء', J("T.lit()===1"))
n=J("T.b.state.wires.length"); J("T.a.undo(); T.a.undo()"); check('تراجع مرتين يعيد المصباح المحترق و4 أعمدة', J("T.b.comp(T.L).state.blown && T.b.comp(T.B).props.cells===4"), J("JSON.stringify([T.b.comp(T.L).state, T.b.comp(T.B).props])"))
J("T.a.redo(); T.a.redo()"); check('إعادة الخطوتين', J("T.lit()===1"))
J("T.Am=T.add('ammeter',0.4,0.2); T.wire(T.Am,'pos',T.L,'a'); T.wire(T.Am,'neg',T.L,'b')"); wait(2.5)
check('أميتر على التوازي ⇒ قصر + شرح خاص بالأميتر', J("T.b.comp(T.B).state.tripped && /الأميتر/.test(document.querySelector('#alerts').textContent)"), J("document.querySelector('#alerts').textContent.slice(0,120)"))
J("T.a.restart()"); check('إعادة التجربة تفرغ الطاولة', J("T.b.state.comps.length===0 && T.b.state.wires.length===0"))
J("T.B=T.add('battery',-0.3,0); T.L=T.add('bulb3',0.2,0); T.Vm=T.add('voltmeter',0,0.2); T.wire(T.B,'pos',T.Vm,'pos'); T.wire(T.Vm,'neg',T.L,'a'); T.wire(T.L,'b',T.B,'neg');"); wait(0.8)
check('فولتميتر على التوالي ⇒ تنبيه تعليمي', J("/الفولتميتر موصَّل على التوالي/.test(document.querySelector('#alerts').textContent) && T.lit()===0"))
print('\nالنتيجة: %d ناجح، %d فاشل' % (ok, fail)); print('أخطاء المتصفح:', L.errors[:6])
L.close()
