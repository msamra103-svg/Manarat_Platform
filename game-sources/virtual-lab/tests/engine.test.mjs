// اختبارات محرك الدائرة — تشغيل: node tests/engine.test.mjs
import { analyze, inSeries, inParallel, independentSwitches, switchControls, sampleUnderTest, K } from '../src/engine/circuit.js';

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('  ✓', name); } else { fail++; console.log('  ✗', name, extra); } };
const near = (a, b, tol = 0.01) => Math.abs(a - b) <= tol;

let wid = 0;
const C = (id, type, props = {}, state = {}) => ({ id, type, props, state });
const W = (a, b, extra = {}) => { const [ac, at] = a.split(':'), [bc, bt] = b.split(':'); return { id: 'w' + (++wid), ends: [{ c: ac, t: at }, { c: bc, t: bt }], ...extra }; };
const bat = (id = 'B', cells = 2, st = {}) => C(id, 'battery', { cells }, st);
const bulb = (id, rated = 3, st = {}) => C(id, 'bulb', { rated }, st);
const sw = (id, closed = true, st = {}) => C(id, 'switch', {}, { closed, ...st });

console.log('1) دائرة بسيطة');
{
  const m = { comps: [bat(), bulb('L1')], wires: [W('B:pos', 'L1:a'), W('L1:b', 'B:neg')] };
  const r = analyze(m);
  ok('المصباح مضيء', r.comp.L1.lit);
  ok('التيار ≈ 3/(10+0.24+0.02)', near(r.comp.L1.i, 3 / 10.26, 0.002), r.comp.L1.i);
  ok('تيار المصدر = تيار المصباح', near(r.comp.B.iOut, r.comp.L1.i, 1e-6));
  ok('لا قصر', !r.short);
  const m2 = { comps: m.comps, wires: [m.wires[0]] };
  ok('فصل سلك يطفئ المصباح', !analyze(m2).comp.L1.lit && analyze(m2).comp.L1.i === 0);
}

console.log('2) مفتاح');
{
  const mk = (closed) => ({ comps: [bat(), bulb('L1'), sw('S', closed)], wires: [W('B:pos', 'S:a'), W('S:b', 'L1:a'), W('L1:b', 'B:neg')] });
  ok('مغلق ⇒ مضيء', analyze(mk(true)).comp.L1.lit);
  ok('مفتوح ⇒ مطفأ', !analyze(mk(false)).comp.L1.lit);
  ok('switchControls', switchControls(mk(false), 'S', 'L1'));
}

console.log('3) التوالي');
{
  const m = { comps: [bat(), bulb('L1'), bulb('L2')], wires: [W('B:pos', 'L1:a'), W('L1:b', 'L2:a'), W('L2:b', 'B:neg')] };
  const r = analyze(m);
  ok('كلاهما مضيء', r.comp.L1.lit && r.comp.L2.lit);
  ok('نفس التيار', near(r.comp.L1.i, r.comp.L2.i, 1e-6));
  ok('أخفت من مصباح منفرد (نسبة القدرة ≈ 0.25)', near(r.comp.L1.ratio, 0.25, 0.03), r.comp.L1.ratio);
  ok('inSeries', inSeries(m, r, 'L1', 'L2'));
  ok('ليست توازيًا', !inParallel(m, r, 'L1', 'L2'));
  m.comps[1].state.removed = true;
  ok('فك أحدهما يطفئ الآخر', !analyze(m).comp.L2.lit);
}

console.log('4) التوازي');
{
  const mk = () => ({ comps: [bat(), bulb('L1'), bulb('L2')], wires: [W('B:pos', 'L1:a'), W('L1:b', 'B:neg'), W('L1:a', 'L2:a'), W('L2:b', 'L1:b')] });
  const m = mk(); const r = analyze(m);
  ok('كلاهما مضيء بكامل الشدة تقريبًا', r.comp.L1.ratio > 0.8 && r.comp.L2.ratio > 0.8, r.comp.L1.ratio);
  ok('تيار المصدر ≈ مجموع الفرعين', near(r.comp.B.iOut, r.comp.L1.i + r.comp.L2.i, 1e-4));
  ok('inParallel', inParallel(m, r, 'L1', 'L2'));
  ok('ليست تواليًا', !inSeries(m, r, 'L1', 'L2'));
  m.comps[2].state.removed = true;
  ok('فك أحدهما لا يطفئ الآخر', analyze(m).comp.L1.lit);
  const m3 = mk(); m3.wires.shift(); // فصل السلك المشترك مع المصدر
  const r3 = analyze(m3);
  ok('فصل السلك المشترك يطفئ الفرعين', !r3.comp.L1.lit && !r3.comp.L2.lit);
}

console.log('5) مفاتيح مستقلة');
{
  const m = { comps: [bat(), bulb('L1'), bulb('L2'), sw('S1', false), sw('S2', false)], wires: [
    W('B:pos', 'S1:a'), W('S1:b', 'L1:a'), W('L1:b', 'B:neg'),
    W('B:pos', 'S2:a'), W('S2:b', 'L2:a'), W('L2:b', 'B:neg')] };
  ok('مستقلان', independentSwitches(m, 'S1', 'S2', 'L1', 'L2'));
  const ser = { comps: [bat(), bulb('L1'), bulb('L2'), sw('S1'), sw('S2')], wires: [
    W('B:pos', 'S1:a'), W('S1:b', 'L1:a'), W('L1:b', 'S2:a'), W('S2:b', 'L2:a'), W('L2:b', 'B:neg')] };
  ok('التوالي ليس مستقلًا', !independentSwitches(ser, 'S1', 'S2', 'L1', 'L2'));
}

console.log('6) أجهزة القياس');
{
  const m = { comps: [bat(), bulb('L1'), C('A', 'ammeter'), C('V', 'voltmeter')], wires: [
    W('B:pos', 'A:pos'), W('A:neg', 'L1:a'), W('L1:b', 'B:neg'), W('V:pos', 'L1:a'), W('V:neg', 'L1:b')] };
  const r = analyze(m);
  ok('الأميتر يقرأ تيار المصباح', near(r.comp.A.reading, r.comp.L1.i, 1e-5) && r.comp.A.reading > 0.25, r.comp.A.reading);
  ok('الفولتميتر يقرأ جهد المصباح', near(r.comp.V.reading, r.comp.L1.i * 10, 1e-3), r.comp.V.reading);
  ok('V/I ≈ 10 أوم', near(r.comp.V.reading / r.comp.A.reading, 10, 0.01));
  ok('لا أخطاء قياس', r.diags.length === 0, JSON.stringify(r.diags));
  // أميتر على التوازي مع المصباح
  const mp = { comps: [bat(), bulb('L1'), C('A', 'ammeter')], wires: [W('B:pos', 'L1:a'), W('L1:b', 'B:neg'), W('A:pos', 'L1:a'), W('A:neg', 'L1:b')] };
  const rp = analyze(mp);
  ok('أميتر على التوازي ⇒ تشخيص + قصر', rp.diags.some((d) => d.code === 'ammeter_parallel') && !!rp.short, JSON.stringify(rp.diags));
  // فولتميتر على التوالي
  const ms = { comps: [bat(), bulb('L1'), C('V', 'voltmeter')], wires: [W('B:pos', 'V:pos'), W('V:neg', 'L1:a'), W('L1:b', 'B:neg')] };
  const rs = analyze(ms);
  ok('فولتميتر على التوالي ⇒ تشخيص', rs.diags.some((d) => d.code === 'voltmeter_series'), JSON.stringify(rs.diags));
  ok('…والمصباح مطفأ والقراءة ≈ جهد المصدر', !rs.comp.L1.lit && near(rs.comp.V.reading, 3, 0.01), rs.comp.V.reading);
  // عكس القطبية
  const mr = { comps: [bat(), bulb('L1'), C('A', 'ammeter')], wires: [W('B:pos', 'A:neg'), W('A:pos', 'L1:a'), W('L1:b', 'B:neg')] };
  ok('أميتر معكوس ⇒ قراءة سالبة + تشخيص', analyze(mr).comp.A.reading < 0 && analyze(mr).diags.some((d) => d.code === 'meter_reversed'));
  // فولتميتر عبر مفتاح مفتوح لا يعد خطأ
  const mo = { comps: [bat(), bulb('L1'), sw('S', false), C('V', 'voltmeter')], wires: [W('B:pos', 'S:a'), W('S:b', 'L1:a'), W('L1:b', 'B:neg'), W('V:pos', 'S:a'), W('V:neg', 'S:b')] };
  const ro = analyze(mo);
  ok('فولتميتر عبر مفتاح مفتوح: يقرأ جهد المصدر بلا تشخيص خطأ', near(ro.comp.V.reading, 3, 0.01) && !ro.diags.some((d) => d.code === 'voltmeter_series'));
}

console.log('7) القصر الكهربائي');
{
  const m = { comps: [bat(), bulb('L1')], wires: [W('B:pos', 'L1:a'), W('L1:b', 'B:neg'), W('B:pos', 'B:neg')] };
  const r = analyze(m);
  ok('اكتشاف القصر', !!r.short && r.short.current > K.I_TRIP, r.short && r.short.current);
  ok('تيار القصر محدود وواقعي (< 20 أمبير)', r.short.current < 20 && isFinite(r.short.current), r.short.current);
  ok('مسار القصر يتضمن السلك المباشر فقط', r.short.wires.length === 1, JSON.stringify(r.short.wires));
  ok('المصباح شبه مطفأ أثناء القصر', r.comp.L1.ratio < 0.02, r.comp.L1.ratio);
  m.comps[0].state.tripped = true;
  const r2 = analyze(m);
  ok('بعد فصل المصهر: لا تيار', r2.comp.B.iOut === 0 && !r2.short && !r2.anyLit);
  // قصر على مصباح واحد في التوالي لا يُعد قصرًا للمصدر
  const m2 = { comps: [bat(), bulb('L1'), bulb('L2')], wires: [W('B:pos', 'L1:a'), W('L1:b', 'L2:a'), W('L2:b', 'B:neg'), W('L1:a', 'L1:b')] };
  const r3 = analyze(m2);
  ok('تجاوز مصباح بسلك: الآخر يضيء بقوة ولا قصر للمصدر', !r3.short && !r3.comp.L1.lit && r3.comp.L2.ratio > 0.8);
}

console.log('8) المواد والأعطال والمقاومات');
{
  const mk = (material) => ({ comps: [bat(), bulb('L1'), C('X', 'sample', { material })], wires: [W('B:pos', 'X:a'), W('X:b', 'L1:a'), W('L1:b', 'B:neg')] });
  ok('نحاس ⇒ مضيء', analyze(mk('copper')).comp.L1.lit);
  ok('بلاستيك ⇒ مطفأ', !analyze(mk('plastic')).comp.L1.lit);
  const g = analyze(mk('graphite')).comp.L1;
  ok('جرافيت ⇒ مضيء بخفوت', g.lit && g.level === 'dim', g.ratio);
  ok('sampleUnderTest للعازل داخل دائرة اختبار', sampleUnderTest(mk('glass'), 'X'));
  const lone = { comps: [bat(), bulb('L1'), C('X', 'sample', { material: 'glass' })], wires: [W('B:pos', 'X:a')] };
  ok('عينة غير موصولة ليست قيد الاختبار', !sampleUnderTest(lone, 'X'));
  const base = () => ({ comps: [bat(), bulb('L1'), sw('S')], wires: [W('B:pos', 'S:a'), W('S:b', 'L1:a'), W('L1:b', 'B:neg')] });
  const f1 = base(); f1.wires[1].broken = true; ok('سلك مقطوع ⇒ مطفأ', !analyze(f1).anyLit);
  const f2 = base(); f2.comps[1].state.blown = true; ok('مصباح محترق ⇒ مطفأ', !analyze(f2).anyLit);
  const f3 = base(); f3.comps[0].state.dead = true; ok('بطارية فارغة ⇒ مطفأ', !analyze(f3).anyLit);
  const f4 = base(); f4.comps[2].state.stuck = true; ok('مفتاح معطل ⇒ مطفأ', !analyze(f4).anyLit);
  const rr = (ohms) => analyze({ comps: [bat(), bulb('L1'), C('R', 'resistor', { ohms })], wires: [W('B:pos', 'R:a'), W('R:b', 'L1:a'), W('L1:b', 'B:neg')] }).comp.L1.i;
  ok('زيادة المقاومة تقلل التيار', rr(5) > rr(10) && rr(10) > rr(20) && rr(20) > rr(50));
  const over = analyze({ comps: [bat('B', 4), bulb('L1', 3)], wires: [W('B:pos', 'L1:a'), W('L1:b', 'B:neg')] });
  ok('6 فولت على مصباح 3 فولت ⇒ تحذير جهد زائد', over.diags.some((d) => d.code === 'bulb_over') && over.comp.L1.ratio > K.BURN_RATIO, over.comp.L1.ratio);
}

console.log('9) حالات حدّية');
{
  ok('لوحة فارغة', analyze({ comps: [], wires: [] }).diags.length === 0);
  const r = analyze({ comps: [bat(), bulb('L1')], wires: [{ id: 'x', ends: [{ c: 'B', t: 'pos' }, null] }] });
  ok('سلك بطرف حر', r.comp.L1.i === 0 && !r.short);
  const self = analyze({ comps: [bat()], wires: [W('B:pos', 'B:pos')] });
  ok('سلك طرفاه على المنفذ نفسه', !self.short && isFinite(self.comp.B.iOut));
  const opp = analyze({ comps: [bat('B1'), bat('B2'), bulb('L1')], wires: [W('B1:pos', 'B2:pos'), W('B2:neg', 'L1:a'), W('L1:b', 'B1:neg')] });
  ok('بطاريتان متعاكستان ⇒ لا تيار', Math.abs(opp.comp.L1.i) < 1e-6);
  const add = analyze({ comps: [bat('B1'), bat('B2'), bulb('L1', 6)], wires: [W('B1:pos', 'L1:a'), W('L1:b', 'B2:neg'), W('B2:pos', 'B1:neg')] });
  ok('بطاريتان على التوالي تجمعان الجهد', near(add.comp.L1.v, 6 * 20 / 20.5, 0.02), add.comp.L1.v);
  let finite = true;
  for (const k in add.V) if (!isFinite(add.V[k])) finite = false;
  ok('كل الجهود قيم منتهية', finite);
}

console.log(`\nالنتيجة: ${pass} ناجح، ${fail} فاشل`);
process.exit(fail ? 1 : 0);
