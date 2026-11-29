// التجارب: الأهداف تُفحص من حالة الدائرة الفعلية عبر المحرك (لا سلاسل نقرات محفوظة).
import { analyze, idealNets, isSource, inSeries, inParallel, independentSwitches, switchControls, sampleUnderTest, litSet, sourceEmf, MATERIALS, TERMS } from '../engine/circuit.js';

const of = (c, t) => c.st.comps.filter((k) => k.type === t);
const srcs = (c) => c.st.comps.filter(isSource);
const pairs = (arr) => { const o = []; for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) o.push([arr[i], arr[j]]); return o; };
const wiresOn = (c) => c.st.wires.length;
const linked = (c, a, ta, b, tb) => { const n = idealNets(c.model); return n(a.id, ta) === n(b.id, tb); };
const touches = (c, comp, other) => { const n = idealNets(c.model); return TERMS[comp.type].some((t) => TERMS[other.type].some((u) => n(comp.id, t) === n(other.id, u))); };

function controlPair(c) {
  for (const s of of(c, 'switch')) for (const b of of(c, 'bulb')) if (switchControls(c.model, s.id, b.id)) return { s, b };
  return null;
}
function seriesPair(c) { return pairs(of(c, 'bulb')).find(([a, b]) => inSeries(c.model, c.res, a.id, b.id)); }
function parallelPair(c) { return pairs(of(c, 'bulb')).find(([a, b]) => inParallel(c.model, c.res, a.id, b.id)); }
function indep(c) {
  const sw = of(c, 'switch'), bl = of(c, 'bulb');
  for (const [s1, s2] of pairs(sw)) for (const [b1, b2] of pairs(bl)) {
    const others = {}; for (const s of sw) if (s !== s1 && s !== s2) others[s.id] = { closed: true };
    const test = (x, y) => { for (const p of [false, true]) for (const q of [false, true]) { const l = litSet(c.model, Object.assign({}, others, { [s1.id]: { closed: p }, [s2.id]: { closed: q } })); if (l.has(x.id) !== p || l.has(y.id) !== q) return false; } return true; };
    if (test(b1, b2)) return { s1, s2, b1, b2 }; if (test(b2, b1)) return { s1, s2, b1: b2, b2: b1 };
  }
  return null;
}
function ammeterOnBulb(c) {
  if (c.res.diags.some((d) => d.code === 'ammeter_parallel')) return null;
  for (const a of of(c, 'ammeter')) for (const b of of(c, 'bulb')) { const ra = c.res.comp[a.id], rb = c.res.comp[b.id]; if (rb.lit && Math.abs(ra.i) > 0.01 && Math.abs(Math.abs(ra.i) - Math.abs(rb.i)) < 0.02 * Math.abs(rb.i)) return { a, b }; }
  return null;
}
function voltmeterOn(c, type) {
  const n = idealNets(c.model);
  for (const v of of(c, 'voltmeter')) for (const b of of(c, type)) {
    const x = n(v.id, 'pos'), y = n(v.id, 'neg'), p = n(b.id, 'a'), q = n(b.id, 'b');
    if (x !== y && ((x === p && y === q) || (x === q && y === p))) return { v, b };
  }
  return null;
}
function seriesChain(c) { // مقاومة وأميتر ومصباح يمر فيها التيار نفسه
  for (const r of of(c, 'resistor')) for (const a of of(c, 'ammeter')) for (const b of of(c, 'bulb')) {
    const ir = Math.abs(c.res.comp[r.id].i), ia = Math.abs(c.res.comp[a.id].i), ib = Math.abs(c.res.comp[b.id].i);
    if (ia > 0.004 && Math.abs(ir - ia) < 0.02 * ia && Math.abs(ib - ia) < 0.02 * ia) return { r, a, b };
  }
  return null;
}
const distinct = (arr) => new Set(arr.map((x) => Math.round(x * 10) / 10)).size;

export const FAULTS = {
  wire: { name: 'أحد الأسلاك مقطوع من الداخل', tip: 'صِل الفولتميتر بين طرفي كل سلك والمفتاح مغلق: السلك السليم يقرأ صفرًا تقريبًا، والمقطوع يقرأ جهد البطارية. أو استبدل الأسلاك واحدًا واحدًا.' },
  bulb: { name: 'فتيل المصباح محترق', tip: 'قرّب الكاميرا من المصباح وانظر إلى الفتيل، أو جرّب مصباحًا جديدًا.' },
  battery: { name: 'البطاريات فارغة', tip: 'قِس الجهد بين قطبي حامل البطاريات: البطارية السليمة (عمودان) تقرأ نحو 3 فولت.' },
  switch: { name: 'المفتاح لا يوصّل مع أنه مغلق', tip: 'قِس الجهد بين طرفي المفتاح وهو مغلق: المفتاح السليم يقرأ صفرًا تقريبًا.' },
};

export const MISSIONS = [
  {
    id: 'm1', title: 'أضِئ المصباح', short: 'الدائرة الكهربائية البسيطة',
    brief: 'ابنِ دائرة كهربائية بسيطة تجعل المصباح يضيء، مستخدمًا بطارية ومصباحًا وأسلاك توصيل.',
    need: ['battery', 'bulb3', 'wire'],
    goals: [
      { id: 'g1', text: 'أحضر الأدوات من الخزانة وضعها على طاولة العمل', check: (c) => srcs(c).length > 0 && of(c, 'bulb').length > 0 },
      { id: 'g2', text: 'كوّن مسارًا مغلقًا يجعل المصباح يضيء', check: (c) => c.res.anyLit },
    ],
    hints: ['التيار يحتاج إلى مسار كامل: يخرج من أحد قطبي البطارية، يمر بالمصباح، ثم يعود إلى القطب الآخر.', 'للمصباح طرفان، ويجب أن يتصل كل طرف منهما بقطب مختلف من قطبي البطارية.'],
    steps: [
      { text: 'اذهب إلى خزانة الأدوات وخذ حامل بطاريات ومصباح 3 فولت وسلكين، ثم ضعها على طاولة العمل.', done: (c) => srcs(c).length > 0 && of(c, 'bulb').length > 0 && wiresOn(c) >= 2 },
      { text: 'اسحب طرف سلك إلى القطب الموجب (الأحمر) للبطارية، وطرفه الآخر إلى أحد طرفي المصباح.', done: (c) => of(c, 'bulb').some((b) => ['a', 'b'].some((t) => linked(c, srcs(c)[0], 'pos', b, t))), focus: (c) => [{ c: srcs(c)[0].id, t: 'pos' }, { c: of(c, 'bulb')[0].id, t: 'a' }] },
      { text: 'وصّل السلك الثاني بين الطرف الآخر للمصباح والقطب السالب (الأسود) ليكتمل المسار.', done: (c) => c.res.anyLit, focus: (c) => { const b = of(c, 'bulb')[0], s = srcs(c)[0]; const free = linked(c, s, 'pos', b, 'a') ? 'b' : 'a'; return [{ c: b.id, t: free }, { c: s.id, t: 'neg' }]; } },
    ],
    track(c) { if (c.res.anyLit) c.mem.sawLit = true; if (c.mem.inTry && c.mem.sawLitTry && !c.res.anyLit && c.act && (c.act.type === 'disconnect' || c.act.type === 'remove')) c.mem.cut = true; if (c.mem.inTry && c.res.anyLit) c.mem.sawLitTry = true; },
    poe: {
      predict: { q: 'ماذا سيحدث للمصباح إذا فصلتَ أحد السلكين عن البطارية؟', options: ['ينطفئ المصباح', 'يبقى مضيئًا لكن بإضاءة أضعف', 'يبقى مضيئًا كما هو'] },
      tryText: 'جرّب الآن: اسحب طرف أحد السلكين بعيدًا عن منفذه، ولاحظ المصباح.',
      tryDone: (c) => !!c.mem.cut,
      explain: { q: 'ما التفسير العلمي لما لاحظتَه؟', options: ['انقطع المسار فأصبحت الدائرة مفتوحة وتوقف مرور التيار', 'السلك المتبقي لا يكفي لحمل الكهرباء كلها', 'فرغت البطارية لحظة فصل السلك'], correct: 0, why: 'التيار الكهربائي لا يمر إلا في مسار مغلق. فصلُ أي طرف يفتح الدائرة، فيتوقف التيار في المسار كله وينطفئ المصباح فورًا.' },
    },
    closing: [
      { q: 'ما الشرط الأساسي ليضيء المصباح؟', options: ['مسار مغلق يصل قطبي البطارية مرورًا بالمصباح', 'توصيل المصباح بقطب واحد من البطارية', 'أن يكون لون السلك أحمر'], correct: 0 },
      { q: 'ما وظيفة البطارية في الدائرة الكهربائية؟', options: ['مصدر الطاقة الذي يدفع التيار في المسار', 'تحويل الكهرباء إلى ضوء', 'فتح الدائرة وإغلاقها'], correct: 0 },
    ],
  },
  {
    id: 'm2', title: 'الدائرة المفتوحة والمغلقة', short: 'المفتاح الكهربائي',
    brief: 'أضف مفتاحًا إلى دائرتك ليتحكم في المصباح، ثم استكشف الفرق بين الدائرة المفتوحة والدائرة المغلقة.',
    need: ['battery', 'bulb3', 'switch', 'wire'],
    goals: [
      { id: 'g1', text: 'ابنِ دائرة فيها مفتاح يتحكم في إضاءة المصباح', check: (c) => !!controlPair(c) },
      { id: 'g2', text: 'أغلق المفتاح ولاحظ المصباح، ثم افتحه ولاحظه', check: (c) => c.mem.cl && c.mem.op },
      { id: 'g3', text: 'سجّل ملاحظتك في الحالتين في دفتر المختبر', check: (c) => c.mem.recCl && c.mem.recOp },
    ],
    hints: ['المفتاح يوضع داخل المسار نفسه: يدخل التيار من أحد طرفيه ويخرج من الآخر.', 'تحتاج إلى ثلاثة أسلاك: من البطارية إلى المفتاح، ومن المفتاح إلى المصباح، ومن المصباح عودةً إلى البطارية.'],
    steps: [
      { text: 'ضع على الطاولة: حامل بطاريات، مصباحًا، مفتاحًا، وثلاثة أسلاك.', done: (c) => srcs(c).length > 0 && of(c, 'bulb').length > 0 && of(c, 'switch').length > 0 && wiresOn(c) >= 3 },
      { text: 'وصّل القطب الموجب للبطارية بأحد طرفي المفتاح.', done: (c) => of(c, 'switch').some((s) => touches(c, s, srcs(c)[0])), focus: (c) => [{ c: srcs(c)[0].id, t: 'pos' }, { c: of(c, 'switch')[0].id, t: 'a' }] },
      { text: 'وصّل الطرف الآخر للمفتاح بالمصباح، ثم أكمل المسار من المصباح إلى القطب السالب.', done: (c) => !!controlPair(c) },
      { text: 'انقر المفتاح لإغلاقه ثم لفتحه، ولاحظ المصباح في كل مرة.', done: (c) => c.mem.cl && c.mem.op },
      { text: 'اضغط «سجّل القراءة» مرة والمفتاح مغلق ومرة وهو مفتوح.', done: (c) => c.mem.recCl && c.mem.recOp },
    ],
    track(c) {
      const p = controlPair(c); if (!p) return;
      const lit = c.res.comp[p.b.id].lit, closed = p.s.state.closed;
      if (closed && lit) c.mem.cl = true; if (!closed && !lit) c.mem.op = true;
      if (c.act && c.act.type === 'record') { if (closed && lit) c.mem.recCl = true; if (!closed && !lit) c.mem.recOp = true; }
      const n = idealNets(c.model), s0 = srcs(c)[0]; if (!s0) return;
      const side = ['a', 'b'].some((t) => n(p.s.id, t) === n(s0.id, 'pos')) ? 'pos' : ['a', 'b'].some((t) => n(p.s.id, t) === n(s0.id, 'neg')) ? 'neg' : null;
      if (side) { c.mem[side + (closed && lit ? 'L' : !closed && !lit ? 'D' : 'x')] = true; }
    },
    poe: {
      predict: { q: 'هل يتغير تحكّم المفتاح في المصباح إذا نقلتَه إلى الجهة الأخرى من المصباح؟', options: ['لا، سيتحكم فيه كما كان', 'نعم، لن يستطيع إطفاءه', 'نعم، سيضيء المصباح أضعف'] },
      tryText: 'جرّب الآن: أعد التوصيل بحيث يصبح المفتاح في الجهة الأخرى من المصباح، ثم أغلقه وافتحه.',
      tryDone: (c) => c.mem.posL && c.mem.posD && c.mem.negL && c.mem.negD,
      explain: { q: 'لماذا يتحكم المفتاح في المصباح أينما وُضع في هذه الدائرة؟', options: ['لأن المسار واحد، وفتحه في أي موضع يقطع التيار عن الدائرة كلها', 'لأن المفتاح يخزّن الكهرباء ثم يطلقها', 'لأن التيار يُستهلك قبل أن يصل إلى المفتاح'], correct: 0, why: 'في دائرة التوالي يمر التيار نفسه في كل جزء من المسار. فتحُ المسار في أي نقطة — قبل المصباح أو بعده — يوقف التيار في الدائرة كلها.' },
    },
    closing: [
      { q: 'الدائرة التي لا يمر فيها تيار بسبب انقطاع مسارها تسمى دائرة:', options: ['مفتوحة', 'مغلقة', 'قصيرة'], correct: 0 },
      { q: 'ماذا يحدث عند إغلاق المفتاح؟', options: ['يكتمل المسار فيمر التيار', 'ينقطع المسار فيتوقف التيار', 'تزداد مقاومة المصباح'], correct: 0 },
    ],
  },
  {
    id: 'm3', title: 'موصل أم عازل؟', short: 'اختبار المواد',
    brief: 'ابنِ دائرة اختبار، ثم ضع عينات المواد فيها واحدة بعد الأخرى لتكتشف أيها يوصّل الكهرباء.',
    need: ['battery', 'bulb3', 'sample', 'wire'],
    goals: [
      { id: 'g1', text: 'ابنِ دائرة اختبار: بطارية ومصباح وحامل العينات في مسار واحد', check: (c) => of(c, 'sample').some((s) => sampleUnderTest(c.model, s.id)) },
    ],
    hints: ['حامل العينات يحلّ محلّ جزء من المسار: إذا كانت العينة موصلة اكتمل المسار وأضاء المصباح.', 'جرّب أولًا عينة النحاس: إن أضاء المصباح فدائرة الاختبار سليمة.'],
    steps: [
      { text: 'ضع على الطاولة: حامل بطاريات، مصباحًا، حامل عينات المواد، وثلاثة أسلاك.', done: (c) => srcs(c).length > 0 && of(c, 'bulb').length > 0 && of(c, 'sample').length > 0 && wiresOn(c) >= 3 },
      { text: 'وصّل الثلاثة في مسار واحد: البطارية ← حامل العينات ← المصباح ← البطارية.', done: (c) => of(c, 'sample').some((s) => sampleUnderTest(c.model, s.id)) },
      { text: 'حدّد حامل العينات، وسجّل توقعك لكل مادة في بطاقة المهمة، ثم بدّل العينة ولاحظ المصباح.', done: (c) => Object.keys(c.mem.tested || {}).length >= c.cfg.minSamples },
    ],
    track(c) {
      c.mem.tested = c.mem.tested || {}; c.mem.pred = c.mem.pred || {};
      for (const s of of(c, 'sample')) {
        if (!sampleUnderTest(c.model, s.id)) continue;
        const m = s.props.material; if (!c.mem.pred[m] || c.mem.tested[m]) continue;
        const best = of(c, 'bulb').map((b) => c.res.comp[b.id]).sort((p, q) => q.ratio - p.ratio)[0];
        c.mem.tested[m] = { level: best.level, lit: best.lit }; c.fresh = { type: 'sample', material: m, lit: best.lit, level: best.level };
      }
    },
    poe: {
      predict: { q: 'الجرافيت (قلب قلم الرصاص) ليس فلزًّا. ماذا تتوقع عند وضعه في دائرة الاختبار؟', options: ['يضيء المصباح بإضاءة أضعف', 'لا يضيء المصباح', 'يضيء المصباح بكامل شدته'] },
      tryText: 'اختبر المواد: سجّل توقعك لكل مادة أولًا، ثم بدّل العينة في الحامل ولاحظ المصباح.',
      widget: 'samples', essential: true,
      tryDone: (c) => Object.keys(c.mem.tested || {}).length >= c.cfg.minSamples && !!(c.mem.tested || {}).graphite,
      explain: { q: 'لماذا أضاء المصباح بإضاءة أضعف مع الجرافيت؟', options: ['الجرافيت يوصّل الكهرباء، لكن مقاومته أكبر من مقاومة الفلزات فيقل التيار', 'الجرافيت عازل تمامًا', 'الجرافيت يولّد كهرباء إضافية'], correct: 0, why: 'الجرافيت لافلز لكنه موصل. مقاومته أكبر من مقاومة النحاس والألومنيوم، فيمر تيار أقل ويضيء المصباح بخفوت. المواد العازلة (البلاستيك والخشب والزجاج والمطاط) لا تسمح بمرور تيار يُذكر.' },
    },
    closing: [
      { q: 'أي مجموعة كل موادها موصلة للكهرباء؟', options: ['نحاس، حديد، ألومنيوم', 'خشب، زجاج، نحاس', 'بلاستيك، مطاط، حديد'], correct: 0 },
      { q: 'لماذا تُغطّى أسلاك التوصيل بالبلاستيك؟', options: ['لأنه عازل يمنع ملامسة الموصل', 'لأنه يزيد شدة التيار', 'لأنه موصل أفضل من النحاس'], correct: 0 },
    ],
  },
  {
    id: 'm4', title: 'مصباحان على التوالي', short: 'التوصيل على التوالي',
    brief: 'وصّل مصباحين في مسار واحد، بحيث يمر التيار نفسه فيهما واحدًا بعد الآخر.',
    need: ['battery', 'bulb3', 'wire'],
    goals: [{ id: 'g1', text: 'اجعل مصباحين يضيئان معًا على التوالي (في مسار واحد)', check: (c) => !!seriesPair(c) }],
    hints: ['على التوالي: يخرج التيار من المصباح الأول ليدخل مباشرة في المصباح الثاني، ولا يوجد تفرّع.', 'تحتاج إلى ثلاثة أسلاك فقط: البطارية ← المصباح الأول ← المصباح الثاني ← البطارية.'],
    steps: [
      { text: 'ضع على الطاولة: حامل بطاريات، مصباحين، وثلاثة أسلاك.', done: (c) => srcs(c).length > 0 && of(c, 'bulb').length >= 2 && wiresOn(c) >= 3 },
      { text: 'وصّل القطب الموجب بطرف المصباح الأول، ثم الطرف الآخر للمصباح الأول بطرف المصباح الثاني.', done: (c) => { const b = of(c, 'bulb'); return b.length >= 2 && touches(c, b[0], b[1]) && b.some((x) => touches(c, x, srcs(c)[0])); } },
      { text: 'أكمل المسار من الطرف المتبقي للمصباح الثاني إلى القطب السالب.', done: (c) => !!seriesPair(c) },
    ],
    track(c) {
      const p = seriesPair(c); if (p) c.mem.pair = [p[0].id, p[1].id];
      if (c.mem.inTry && c.mem.pair && c.act && c.act.type === 'state' && c.act.key === 'removed' && c.act.val) { const other = c.mem.pair.find((id) => id !== c.act.id); if (c.mem.pair.includes(c.act.id) && c.res.comp[other] && !c.res.comp[other].lit) c.mem.broke = true; }
    },
    poe: {
      predict: { q: 'ماذا يحدث للمصباح الثاني إذا فككتَ المصباح الأول من حامله؟', options: ['ينطفئ هو أيضًا', 'يبقى مضيئًا', 'تزداد إضاءته'] },
      tryText: 'جرّب الآن: انقر أحد المصباحين لتحديده، ثم اضغط «فكّ المصباح» ولاحظ المصباح الآخر.',
      tryDone: (c) => !!c.mem.broke,
      explain: { q: 'لماذا انطفأ المصباح الآخر؟', options: ['لأن المصباحين في مسار واحد، وفكّ أحدهما يفتح المسار كله', 'لأن كل مصباح يستمد كهرباءه من المصباح الآخر', 'لأن البطارية لا تكفي إلا لمصباح واحد'], correct: 0, why: 'في التوالي يوجد مسار واحد للتيار. فكّ مصباح (أو احتراق فتيله) يقطع هذا المسار، فيتوقف التيار وتنطفئ كل المصابيح.' },
    },
    closing: [
      { q: 'إضاءة المصباحين على التوالي مقارنةً بمصباح واحد على البطارية نفسها:', options: ['أضعف، لأن جهد البطارية يتوزع عليهما', 'أقوى، لأن عددهما أكبر', 'لا تتغير'], correct: 0 },
      { q: 'شدة التيار في دائرة التوالي:', options: ['متساوية في جميع أجزاء المسار', 'أكبر في المصباح الأقرب إلى البطارية', 'تنعدم بعد المصباح الأول'], correct: 0 },
    ],
  },
  {
    id: 'm5', title: 'مصباحان على التوازي', short: 'التوصيل على التوازي',
    brief: 'وصّل مصباحين بحيث يكون لكل منهما فرع خاص متصل بقطبي البطارية.',
    need: ['battery', 'bulb3', 'wire'],
    goals: [{ id: 'g1', text: 'اجعل مصباحين يضيئان معًا على التوازي (لكل مصباح فرع مستقل)', check: (c) => !!parallelPair(c) }],
    hints: ['على التوازي: يتفرع التيار إلى فرعين، في كل فرع مصباح، ثم يلتقي الفرعان قبل العودة إلى البطارية.', 'يمكن وضع أكثر من قابس على المنفذ نفسه: صِل طرفي المصباح الثاني بطرفي المصباح الأول.'],
    steps: [
      { text: 'ابنِ أولًا دائرة بسيطة تضيء مصباحًا واحدًا.', done: (c) => c.res.anyLit || !!parallelPair(c) },
      { text: 'ضع المصباح الثاني، ثم صِل كل طرف منه بالطرف المقابل له في المصباح الأول (قابس فوق قابس).', done: (c) => !!parallelPair(c) },
    ],
    track(c) {
      const p = parallelPair(c); if (p) c.mem.pair = [p[0].id, p[1].id];
      if (c.mem.inTry && c.mem.pair && c.act && c.act.type === 'state' && c.act.key === 'removed' && c.act.val) { const other = c.mem.pair.find((id) => id !== c.act.id); if (c.mem.pair.includes(c.act.id) && c.res.comp[other] && c.res.comp[other].lit) c.mem.kept = true; }
    },
    poe: {
      predict: { q: 'ماذا يحدث للمصباح الثاني إذا فككتَ المصباح الأول من حامله؟', options: ['يبقى مضيئًا', 'ينطفئ هو أيضًا', 'يخفت ثم ينطفئ'] },
      tryText: 'جرّب الآن: حدّد أحد المصباحين واضغط «فكّ المصباح»، ولاحظ المصباح الآخر.',
      tryDone: (c) => !!c.mem.kept,
      explain: { q: 'لماذا بقي المصباح الآخر مضيئًا؟', options: ['لأن لكل مصباح فرعًا مستقلًا يُكمل مساره إلى البطارية', 'لأن المصباح المفكوك ما زال يوصّل التيار', 'لأن البطارية تضاعف جهدها عند فك مصباح'], correct: 0, why: 'في التوازي لكل فرع مساره الخاص إلى قطبي البطارية. قطعُ فرع يوقف التيار فيه وحده، وتبقى الفروع الأخرى تعمل. أما قطع السلك المشترك مع البطارية فيوقف كل الفروع التي تعتمد عليه.' },
    },
    closing: [
      { q: 'إذا فصلتَ السلك المشترك الذي يصل البطارية بالفرعين:', options: ['ينطفئ المصباحان لأن كليهما يعتمد عليه', 'ينطفئ مصباح واحد فقط', 'لا يتأثر أي مصباح'], correct: 0 },
      { q: 'لماذا توصَّل مصابيح المنزل على التوازي؟', options: ['ليعمل كل مصباح مستقلًا عن غيره وبالجهد الكامل', 'لتقليل عدد الأسلاك', 'لأن التوالي يجعل الإضاءة أقوى من اللازم'], correct: 0 },
    ],
  },
  {
    id: 'm6', title: 'مفتاح لكل مصباح', short: 'مفاتيح مستقلة',
    brief: 'صمّم دائرة فيها مصباحان ومفتاحان، بحيث يتحكم كل مفتاح في مصباح واحد دون أن يؤثر في الآخر.',
    need: ['battery', 'bulb3', 'switch', 'wire'],
    goals: [
      { id: 'g1', text: 'كل مفتاح يشغّل مصباحه ويطفئه دون أن يتأثر المصباح الآخر', check: (c) => !!indep(c) },
      { id: 'g2', text: 'جرّب الحالات الثلاث: الأول وحده، الثاني وحده، ثم الاثنان معًا', check: (c) => c.mem.o1 && c.mem.o2 && c.mem.both },
    ],
    hints: ['فكّر في التوازي: فرعان، وفي كل فرع مصباح ومفتاحه على التوالي معه.', 'المفتاح الذي يوضع داخل فرع يتحكم في ذلك الفرع فقط.'],
    steps: [
      { text: 'ضع على الطاولة: حامل بطاريات، مصباحين، مفتاحين، وستة أسلاك.', done: (c) => srcs(c).length > 0 && of(c, 'bulb').length >= 2 && of(c, 'switch').length >= 2 && wiresOn(c) >= 6 },
      { text: 'ابنِ الفرع الأول: القطب الموجب ← مفتاح ← مصباح ← القطب السالب.', done: (c) => !!controlPair(c) || !!indep(c) },
      { text: 'ابنِ فرعًا ثانيًا مماثلًا بالمفتاح والمصباح الآخرين، يبدأ من القطب الموجب وينتهي عند السالب.', done: (c) => !!indep(c) },
      { text: 'أضئ المصباح الأول وحده، ثم الثاني وحده، ثم الاثنين معًا.', done: (c) => c.mem.o1 && c.mem.o2 && c.mem.both },
    ],
    track(c) {
      const p = indep(c); if (!p) return;
      const l1 = c.res.comp[p.b1.id].lit, l2 = c.res.comp[p.b2.id].lit;
      if (l1 && !l2) c.mem.o1 = true; if (l2 && !l1) c.mem.o2 = true; if (l1 && l2) c.mem.both = true;
      const sw = of(c, 'switch');
      for (const m of sw) { if (m === p.s1 || m === p.s2) continue; const all = {}; for (const s of sw) all[s.id] = { closed: true }; if (litSet(c.model, Object.assign({}, all, { [m.id]: { closed: false } })).size === 0 && litSet(c.model, all).size >= 2) c.mem.master = true; }
    },
    poe: {
      predict: { q: 'أين تضع مفتاحًا ثالثًا ليطفئ المصباحين معًا بحركة واحدة؟', options: ['في السلك المشترك بين البطارية والفرعين', 'داخل فرع المصباح الأول', 'بين طرفي أحد المصباحين'] },
      tryText: 'جرّب الآن: أضف مفتاحًا ثالثًا يطفئ المصباحين معًا عند فتحه.',
      tryDone: (c) => !!c.mem.master,
      explain: { q: 'لماذا يتحكم المفتاح الثالث في المصباحين معًا؟', options: ['لأنه في الجزء المشترك من المسار الذي يمر فيه تيار الفرعين معًا', 'لأنه أقرب إلى البطارية من غيره', 'لأنه يعكس اتجاه التيار'], correct: 0, why: 'تيار الفرعين يمر مجتمعًا في السلك المشترك مع البطارية. فتحُ هذا الجزء يقطع التيار عن الفرعين معًا — وهذه فكرة المفتاح الرئيس في لوحة كهرباء المنزل.' },
    },
    closing: [
      { q: 'مفتاح موضوع داخل أحد فرعي دائرة توازٍ يتحكم في:', options: ['ذلك الفرع فقط', 'الدائرة كلها', 'الفرع الآخر فقط'], correct: 0 },
      { q: 'القاطع الرئيس في لوحة كهرباء المنزل يشبه:', options: ['مفتاحًا في السلك المشترك مع المصدر', 'مفتاحًا داخل فرع واحد', 'مصباحًا إضافيًا'], correct: 0 },
    ],
  },
  {
    id: 'm7', title: 'القياس الكهربائي', short: 'الأميتر والفولتميتر',
    brief: 'قِس شدة التيار المار في المصباح وفرق الجهد بين طرفيه، ثم غيّر جهد المصدر وقارن القراءات.',
    need: ['supply', 'bulb6', 'ammeter', 'voltmeter', 'wire'],
    goals: [
      { id: 'g1', text: 'وصّل الأميتر على التوالي مع المصباح ليقرأ شدة التيار', check: (c) => !!ammeterOnBulb(c) },
      { id: 'g2', text: 'وصّل الفولتميتر على التوازي بين طرفي المصباح', check: (c) => { const v = voltmeterOn(c, 'bulb'); return !!v && Math.abs(c.res.comp[v.v.id].reading) > 0.05; } },
    ],
    hints: ['الأميتر يدخل في المسار نفسه ليمر فيه التيار كله. الفولتميتر يوصَّل بطرفي المصباح دون فتح الدائرة.', 'إذا ظهرت القراءة سالبة فبدّل موضعي القابسين على الجهاز: يدخل التيار من المنفذ الأحمر.'],
    steps: [
      { text: 'ضع على الطاولة: مصدر تيار مستمر، مصباح 6 فولت، أميتر، فولتميتر، وخمسة أسلاك.', done: (c) => srcs(c).length > 0 && of(c, 'bulb').length > 0 && of(c, 'ammeter').length > 0 && of(c, 'voltmeter').length > 0 && wiresOn(c) >= 5 },
      { text: 'ابنِ المسار: القطب الموجب ← المنفذ الأحمر للأميتر، ثم المنفذ الأسود للأميتر ← المصباح ← القطب السالب.', done: (c) => !!ammeterOnBulb(c) },
      { text: 'صِل المنفذ الأحمر للفولتميتر بطرف المصباح الأقرب إلى القطب الموجب، والأسود بالطرف الآخر.', done: (c) => !!voltmeterOn(c, 'bulb') },
      { text: 'حدّد المصدر وغيّر جهده، واضغط «سجّل القراءة» عند كل قيمة.', done: (c) => distinct(c.mem.recV || []) >= c.cfg.minMeasures },
    ],
    track(c) {
      if (c.act && c.act.type === 'record' && ammeterOnBulb(c) && voltmeterOn(c, 'bulb')) { c.mem.recV = c.mem.recV || []; c.mem.recV.push(srcs(c).reduce((s, x) => s + sourceEmf(x), 0)); }
    },
    poe: {
      predict: { q: 'إذا زدتَ جهد المصدر إلى الضعف، ماذا يحدث لشدة التيار في المصباح؟', options: ['تزداد إلى الضعف تقريبًا', 'تبقى ثابتة', 'تقل إلى النصف'] },
      tryText: 'جرّب الآن: غيّر جهد المصدر وسجّل قراءتي الأميتر والفولتميتر عند كل قيمة.',
      widget: 'records', essential: true, target: (c) => c.cfg.minMeasures, count: (c) => distinct(c.mem.recV || []),
      tryDone: (c) => distinct(c.mem.recV || []) >= c.cfg.minMeasures,
      explain: { q: 'ما العلاقة التي تُظهرها قراءاتك؟', options: ['كلما زاد الجهد زاد التيار بالنسبة نفسها، فحاصل قسمة الجهد على التيار ثابت تقريبًا', 'شدة التيار ثابتة لا تتأثر بالجهد', 'كلما زاد الجهد قلّت شدة التيار'], correct: 0, why: 'شدة التيار تتناسب طرديًّا مع فرق الجهد (قانون أوم)، وحاصل قسمة الجهد على التيار يساوي المقاومة. ملاحظة: في المعمل الحقيقي ترتفع مقاومة فتيل المصباح قليلًا كلما سخن، وهذا مبسَّط في المحاكاة.' },
    },
    closing: [
      { q: 'كيف يوصَّل الأميتر؟', options: ['على التوالي، ليمر فيه التيار المراد قياسه', 'على التوازي مع المصباح', 'بأي طريقة، فالقراءة واحدة'], correct: 0 },
      { q: 'كيف يوصَّل الفولتميتر؟', options: ['على التوازي بين طرفي المكوّن', 'على التوالي داخل المسار', 'بين قطبي البطارية فقط'], correct: 0 },
      { q: 'حاصل قسمة فرق الجهد على شدة التيار يمثل:', options: ['المقاومة الكهربائية', 'القدرة الكهربائية', 'الشحنة الكهربائية'], correct: 0 },
    ],
  },
  {
    id: 'm8', title: 'مهندس الأعطال', short: 'اكتشاف عطل وإصلاحه',
    brief: 'هذه الدائرة لا تعمل مع أن مفتاحها مغلق. استخدم الفحص بالنظر، أو أجهزة القياس، أو الاستبدال، لتحديد العطل ثم أصلحه.',
    need: ['voltmeter', 'wire', 'bulb3'],
    setup(app, mem) { const kinds = Object.keys(FAULTS); let k = app.cfg.fault; if (!k || k === 'random') k = kinds[Math.floor(Math.random() * kinds.length)]; mem.fault = k; mem.ids = app.bench.loadFault(k); },
    widget: 'diagnose',
    goals: [
      { id: 'g1', text: 'حدّد العطل (اختر تشخيصك في بطاقة المهمة)', check: (c) => !!c.mem.diagnosed },
      { id: 'g2', text: 'أصلح العطل ليضيء المصباح', check: (c) => c.res.anyLit },
    ],
    hints: ['تتبّع المسار جزءًا جزءًا. الفولتميتر بين طرفي جزء سليم يمر فيه المسار يقرأ صفرًا تقريبًا، وبين طرفي موضع القطع يقرأ جهد البطارية.', 'طريقة الاستبدال: بدّل مكوّنًا واحدًا في كل مرة بآخر سليم، ولاحظ هل يضيء المصباح.'],
    steps: [
      { text: 'افحص الدائرة بالنظر: قرّب الكاميرا من المصباح وتأمّل الفتيل، وتأكد من أن كل قابس في منفذه.', done: (c) => !!c.mem.looked || !!c.mem.diagnosed },
      { text: 'أحضر فولتميتر وسلكين، وقِس الجهد بين قطبي البطارية ثم بين طرفي كل جزء من المسار.', done: (c) => !!c.mem.measured || !!c.mem.diagnosed },
      { text: 'اختر تشخيصك في بطاقة المهمة.', done: (c) => !!c.mem.diagnosed },
      { text: 'أصلح العطل: استبدل الجزء المعطوب (حدّده ثم استعمل زر الاستبدال أو أعده إلى الخزانة وضع بديلًا).', done: (c) => c.res.anyLit },
    ],
    track(c) {
      if (c.app.controls.orb.rad < 0.6) c.mem.looked = true;
      if (of(c, 'voltmeter').some((v) => Math.abs(c.res.comp[v.id].reading) > 0.05)) c.mem.measured = true;
      const n = idealNets(c.model);
      for (const v of of(c, 'voltmeter')) for (const s of of(c, 'switch')) { const x = n(v.id, 'pos'), y = n(v.id, 'neg'), p = n(s.id, 'a'), q = n(s.id, 'b'); if (c.mem.inTry && !s.state.closed && x !== y && ((x === p && y === q) || (x === q && y === p)) && Math.abs(c.res.comp[v.id].reading) > 1) c.mem.openV = true; }
    },
    poe: {
      predict: { q: 'في دائرة سليمة مفتاحها مفتوح، ماذا يقرأ فولتميتر موصَّل بين طرفي المفتاح؟', options: ['جهد البطارية تقريبًا', 'صفرًا', 'نصف جهد البطارية'] },
      tryText: 'جرّب الآن بعد إصلاح الدائرة: افتح المفتاح، وصِل الفولتميتر بين طرفيه، واقرأ الجهد.',
      tryDone: (c) => !!c.mem.openV,
      explain: { q: 'لماذا يظهر جهد البطارية بين طرفي موضع القطع؟', options: ['لأن التيار منعدم، فلا يهبط جهد على بقية المكوّنات ويظهر كله عند موضع القطع', 'لأن المفتاح المفتوح يولّد جهدًا', 'لأن الفولتميتر يضاعف القراءة'], correct: 0, why: 'عند انقطاع المسار ينعدم التيار، فلا يوجد هبوط في الجهد على المصباح والأسلاك، ويظهر جهد المصدر كله بين طرفي موضع القطع. بهذه الفكرة يحدّد الفنيون مكان العطل.' },
    },
    closing: [
      { q: 'مصباح لا يضيء في دائرة توالٍ مغلقة. أيّ الفحوص الآتية أسرع بداية؟', options: ['قياس جهد البطارية وفحص الفتيل بالنظر', 'تبديل كل المكوّنات دفعة واحدة', 'زيادة عدد الأسلاك'], correct: 0 },
      { q: 'فولتميتر بين طرفي سلك في دائرة مغلقة يقرأ جهد البطارية كاملًا. ماذا تستنتج؟', options: ['السلك مقطوع من الداخل', 'السلك سليم تمامًا', 'البطارية فارغة'], correct: 0 },
    ],
  },
  {
    id: 'm9', title: 'المقاومة تتحكم في التيار', short: 'أثر المقاومة', extra: true,
    brief: 'أضف مقاومة على التوالي مع المصباح وغيّر قيمتها، ولاحظ أثر ذلك في شدة التيار وإضاءة المصباح.',
    need: ['battery', 'bulb3', 'resistor', 'ammeter', 'wire'],
    goals: [{ id: 'g1', text: 'ابنِ دائرة فيها مقاومة وأميتر ومصباح على التوالي', check: (c) => !!seriesChain(c) }],
    hints: ['على التوالي يمر التيار نفسه في المقاومة والأميتر والمصباح، فيكفي أميتر واحد في أي موضع من المسار.', 'حدّد المقاومة لتظهر قيمها المتاحة، وغيّرها دون فك الدائرة.'],
    steps: [
      { text: 'ضع على الطاولة: حامل بطاريات، مصباحًا، مقاومة، أميتر، وأربعة أسلاك.', done: (c) => srcs(c).length > 0 && of(c, 'bulb').length > 0 && of(c, 'resistor').length > 0 && of(c, 'ammeter').length > 0 && wiresOn(c) >= 4 },
      { text: 'وصّلها في مسار واحد: البطارية ← الأميتر ← المقاومة ← المصباح ← البطارية.', done: (c) => !!seriesChain(c) },
      { text: 'حدّد المقاومة وغيّر قيمتها، واضغط «سجّل القراءة» عند كل قيمة.', done: (c) => distinct(c.mem.recR || []) >= c.cfg.minMeasures },
    ],
    track(c) { const ch = seriesChain(c); if (c.act && c.act.type === 'record' && ch) { c.mem.recR = c.mem.recR || []; c.mem.recR.push(ch.r.props.ohms); } },
    poe: {
      predict: { q: 'ماذا يحدث لإضاءة المصباح كلما زدتَ قيمة المقاومة؟', options: ['تضعف الإضاءة', 'تقوى الإضاءة', 'لا تتغير'] },
      tryText: 'جرّب الآن: غيّر قيمة المقاومة وسجّل قراءة الأميتر عند كل قيمة.',
      widget: 'records', essential: true, target: (c) => c.cfg.minMeasures, count: (c) => distinct(c.mem.recR || []),
      tryDone: (c) => distinct(c.mem.recR || []) >= c.cfg.minMeasures,
      explain: { q: 'ما العلاقة بين المقاومة وشدة التيار عند ثبات جهد المصدر؟', options: ['كلما زادت المقاومة قلّت شدة التيار', 'كلما زادت المقاومة زادت شدة التيار', 'لا علاقة بينهما'], correct: 0, why: 'المقاومة تُعيق مرور التيار. عند ثبات الجهد، زيادة المقاومة الكلية للمسار تُنقص شدة التيار، فتقل القدرة التي يحوّلها المصباح إلى ضوء.' },
    },
    closing: [
      { q: 'لتقليل شدة التيار في دائرة دون تغيير البطارية:', options: ['نزيد المقاومة في المسار', 'نقصّر الأسلاك', 'نضيف مفتاحًا مغلقًا'], correct: 0 },
      { q: 'مفتاح التحكم في شدة إضاءة المصباح (الخافت) يعمل بتغيير:', options: ['المقاومة في مسار التيار', 'لون الضوء', 'عدد الأسلاك'], correct: 0 },
    ],
  },
];

export const missionById = (id) => MISSIONS.find((m) => m.id === id);

// ————— مشغّل المهمة: الأطوار والتقييم —————
export class MissionRunner {
  constructor(app) {
    this.app = app; this.m = null; this.mode = 'free';
    app.on('sim', () => this.evaluate(null));
    app.on('action', (a) => this.onAction(a));
  }
  questions() { const o = this.app.cfg.questions[this.m.id]; return o && o.length ? o : this.m.closing; }
  start(id, mode) {
    this.mode = mode; this.m = id ? missionById(id) : null;
    this.mem = {}; this.phase = this.m ? 'build' : 'free'; this.hintLevel = 0; this.sig = '';
    this.stats = { steps: 0, attempts: 0, hints: 0, shorts: 0, measures: 0, t0: Date.now(), time: 0 };
    this.ans = { predict: null, explain: [], closing: [], diag: [] };
    this.goalDone = {}; this.result = null; this.feedback = null; this.closingIdx = 0;
    if (this.m && this.m.setup) this.m.setup(this.app, this.mem);
    this.evaluate(null);
  }
  ctx(act) { const b = this.app.bench; return { app: this.app, st: b.state, model: b.model(), res: b.res, mem: this.mem, cfg: this.app.cfg, act }; }
  onAction(a) {
    if (!this.m || this.phase === 'done') return;
    if (['add', 'remove', 'connect', 'disconnect', 'switch', 'prop', 'state', 'replace', 'resetFuse'].includes(a.type)) this.stats.steps++;
    if (a.type === 'short') { this.stats.shorts++; this.stats.attempts++; }
    if (a.type === 'record') this.stats.measures++;
    this.evaluate(a);
  }
  evaluate(act) {
    if (!this.m) { this.app.emit('mission', null); return; }
    const m = this.m, c = this.ctx(act); c.fresh = null;
    this.mem.inTry = this.phase === 'try';
    if (m.track) { try { m.track(c); } catch (e) { console.warn(e); } }
    if (c.fresh) this.app.emit('sampleTested', c.fresh);
    if (this.phase === 'build') {
      let all = true;
      for (const g of m.goals) { let ok = false; try { ok = !!g.check(c); } catch (e) { ok = false; } this.goalDone[g.id] = ok; if (!ok) all = false; }
      if (all) this.advance(c);
    } else if (this.phase === 'try') {
      let ok = false; try { ok = !!m.poe.tryDone(c); } catch (e) {}
      if (ok) { this.phase = this.app.cfg.requirePOE ? 'explain' : this.nextAfterPoe(); this.app.audio.play('goal'); if (this.phase === 'done') this.finish(); }
    }
    this.publish(c);
  }
  advance(c) {
    for (const g of this.m.goals) this.goalDone[g.id] = true;
    this.app.audio.play('goal');
    const poe = this.m.poe, cfg = this.app.cfg;
    if (poe && cfg.requirePOE) this.phase = 'predict';
    else if (poe && poe.essential) { this.phase = 'try'; this.mem.inTry = true; }
    else { this.phase = this.nextAfterPoe(); if (this.phase === 'done') this.finish(); }
  }
  nextAfterPoe() { return this.app.cfg.requireClosing && this.questions().length ? 'closing' : 'done'; }
  answerPredict(i) { if (this.phase !== 'predict') return; this.ans.predict = i; this.phase = 'try'; this.mem.inTry = true; this.evaluate({ type: 'answer' }); }
  answerExplain(i) {
    if (this.phase !== 'explain') return;
    const ok = i === this.m.poe.explain.correct; this.ans.explain.push(i);
    if (!ok) { this.stats.attempts++; this.feedback = { ok: false, text: 'ليست هذه الإجابة الأدق. راجع ما لاحظتَه في التجربة ثم اختر مرة أخرى.' }; this.app.audio.play('wrong'); }
    else { this.feedback = { ok: true, text: this.m.poe.explain.why, next: true }; this.app.audio.play('goal'); }
    this.publish(this.ctx(null));
  }
  continueAfterExplain() { this.feedback = null; this.phase = this.nextAfterPoe(); if (this.phase === 'done') this.finish(); this.publish(this.ctx(null)); }
  answerClosing(i) {
    if (this.phase !== 'closing') return;
    const q = this.questions()[this.closingIdx]; const ok = i === q.correct;
    this.ans.closing[this.closingIdx] = this.ans.closing[this.closingIdx] || []; this.ans.closing[this.closingIdx].push(i);
    if (!ok) { this.stats.attempts++; this.feedback = { ok: false, text: 'فكّر مرة أخرى؛ استعن بما رأيتَه على الطاولة.' }; this.app.audio.play('wrong'); }
    else { this.feedback = null; this.closingIdx++; this.app.audio.play('goal'); if (this.closingIdx >= this.questions().length) { this.phase = 'done'; this.finish(); } }
    this.publish(this.ctx(null));
  }
  diagnose(kind) {
    if (!this.m || this.m.widget !== 'diagnose' || this.mem.diagnosed) return;
    this.ans.diag.push(kind);
    if (kind === this.mem.fault) { this.mem.diagnosed = true; this.feedback = { ok: true, text: 'تشخيص صحيح. أصلح العطل الآن ليضيء المصباح.' }; this.app.audio.play('goal'); }
    else { this.stats.attempts++; this.feedback = { ok: false, text: 'القياسات لا تؤيد هذا التشخيص. ' + FAULTS[kind].tip }; this.app.audio.play('wrong'); }
    this.evaluate({ type: 'answer' });
  }
  predictSample(material, v) { this.mem.pred = this.mem.pred || {}; if (this.mem.tested && this.mem.tested[material]) return; this.mem.pred[material] = v; this.evaluate({ type: 'answer' }); }
  hint() {
    if (!this.m || this.app.cfg.guidance === 'none') return null;
    this.stats.hints++; this.hintLevel = Math.min(3, this.hintLevel + 1); this.publish(this.ctx(null)); return this.hintLevel;
  }
  currentStep(c) { if (!this.m.steps) return null; for (let i = 0; i < this.m.steps.length; i++) { let d = false; try { d = !!this.m.steps[i].done(c); } catch (e) {} if (!d) return { i, n: this.m.steps.length, step: this.m.steps[i] }; } return null; }
  understanding() {
    let got = 0, total = 0; const m = this.m, cfg = this.app.cfg;
    if (m.poe && cfg.requirePOE) { total++; if (this.ans.explain.length && this.ans.explain[0] === m.poe.explain.correct) got++; }
    if (cfg.requireClosing) this.questions().forEach((q, i) => { total++; const a = this.ans.closing[i]; if (a && a[0] === q.correct) got++; });
    return { got, total };
  }
  finish() {
    this.stats.time = Math.round((Date.now() - this.stats.t0) / 1000);
    this.result = { practical: true, understanding: this.understanding(), stats: Object.assign({}, this.stats) };
    this.app.audio.play('done');
    this.app.onMissionDone(this.m, this.result, this.ans);
  }
  publish(c) {
    const m = this.m, guided = this.mode === 'guided' && this.app.cfg.guidance === 'steps';
    let step = null, hints = [];
    if (this.phase === 'build') {
      const cs = this.currentStep(c);
      if (guided && cs) step = { i: cs.i, n: cs.n, text: cs.step.text };
      if (!guided && this.hintLevel > 0) { hints = m.hints.slice(0, Math.min(this.hintLevel, m.hints.length)); if (this.hintLevel >= 3 && cs) hints.push(cs.step.text); }
      let focus = [];
      if (cs && cs.step.focus && (guided || this.hintLevel >= 3)) { try { focus = cs.step.focus(c) || []; } catch (e) { focus = []; } }
      this.app.bench.setHints(focus);
    } else this.app.bench.setHints([]);
    const v = {
      id: m.id, title: m.title, brief: m.brief, phase: this.phase, mode: this.mode,
      goals: m.goals.map((g) => ({ text: g.text, done: !!this.goalDone[g.id] })),
      step, hints, canHint: this.phase === 'build' && !guided && this.app.cfg.guidance !== 'none' && this.hintLevel < 3,
      widget: m.widget || null, diagnosed: !!this.mem.diagnosed, poe: m.poe, predict: this.ans.predict, feedback: this.feedback,
      closing: this.phase === 'closing' ? { i: this.closingIdx, n: this.questions().length, q: this.questions()[this.closingIdx] } : null,
      samples: m.poe && m.poe.widget === 'samples' ? { pred: this.mem.pred || {}, tested: this.mem.tested || {}, min: this.app.cfg.minSamples } : null,
      records: m.poe && m.poe.widget === 'records' && this.phase === 'try' ? { count: m.poe.count(c), target: m.poe.target(c) } : null,
      result: this.result, need: m.need,
    };
    const sig = JSON.stringify(v);
    if (sig !== this.sig) { this.sig = sig; this.view = v; this.app.emit('mission', v); }
  }
}
