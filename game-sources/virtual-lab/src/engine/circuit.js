// محرك الدائرة الكهربائية — تحليل عُقدي (Nodal Analysis) لدوائر التيار المستمر.
// لا يعتمد على أي مكتبة رسومية؛ يُختبر منفردًا في Node (انظر tests/engine.test.mjs).
//
// التبسيطات العلمية المعتمدة (موثقة أيضًا في docs/SCIENCE_MODEL.md):
//  - المصباح مقاومة أومية ثابتة (لا نحاكي ارتفاع مقاومة الفتيل مع الحرارة).
//  - لكل عمود جاف مقاومة داخلية صغيرة ثابتة؛ الأسلاك والمفاتيح مقاومات صغيرة جدًا.
//  - الأميتر مقاومة صغيرة (0.05 أوم) والفولتميتر مقاومة كبيرة (1 ميجا أوم).
//  - العوازل تُعامل كدائرة مفتوحة.

export const K = {
  CELL_EMF: 1.5,     // فولت لكل عمود
  CELL_R: 0.12,      // أوم مقاومة داخلية لكل عمود
  DEAD_EMF: 0.12,    // عمود مستهلك
  DEAD_R: 6,
  SUPPLY_R: 0.05,
  WIRE_R: 0.01,
  SWITCH_R: 0.005,
  AMM_R: 0.05,
  VOLT_R: 1e6,
  I_TRIP: 3.0,       // أمبير: حد المصهر / الحماية الإلكترونية
  LIT_RATIO: 0.05,   // أقل نسبة قدرة يُعد عندها المصباح مضيئًا
  OVER_RATIO: 1.6,   // تحذير جهد زائد
  BURN_RATIO: 2.5,   // احتراق الفتيل (يطبّقه التطبيق بعد زمن قصير)
};

export const BULBS = {
  3: { v: 3, i: 0.3, r: 10, p: 0.9 },
  6: { v: 6, i: 0.3, r: 20, p: 1.8 },
};

export const MATERIALS = {
  copper:    { name: 'نحاس',     r: 0.02, conductor: true },
  iron:      { name: 'حديد',     r: 0.1,  conductor: true },
  aluminium: { name: 'ألومنيوم', r: 0.03, conductor: true },
  graphite:  { name: 'جرافيت',   r: 6,    conductor: true },
  plastic:   { name: 'بلاستيك',  r: Infinity, conductor: false },
  wood:      { name: 'خشب',      r: Infinity, conductor: false },
  glass:     { name: 'زجاج',     r: Infinity, conductor: false },
  rubber:    { name: 'مطاط',     r: Infinity, conductor: false },
};

export const TERMS = {
  battery: ['pos', 'neg'], supply: ['pos', 'neg'],
  bulb: ['a', 'b'], switch: ['a', 'b'], resistor: ['a', 'b'],
  ammeter: ['pos', 'neg'], voltmeter: ['pos', 'neg'], sample: ['a', 'b'],
};

export const isSource = (c) => c.type === 'battery' || c.type === 'supply';
export const isLoad = (c) => c.type === 'bulb' || c.type === 'resistor';
export const tkey = (compId, term) => compId + ':' + term;

export function sourceEmf(c) {
  if (c.type === 'battery') {
    const n = c.props.cells || 1;
    return n * (c.state.dead ? K.DEAD_EMF : K.CELL_EMF);
  }
  return Math.max(0, +c.props.volts || 0);
}

// العنصر الكهربائي المكافئ لكل مكوّن: { r, e } أو null إذا كان مفتوحًا.
function elementOf(c, ov) {
  const o = ov && ov[c.id];
  if (o && o.open) return null;
  if (o && o.r != null) return { r: o.r, e: 0 };
  const st = c.state || {}, pr = c.props || {};
  switch (c.type) {
    case 'battery': {
      if (st.tripped) return null;
      const n = pr.cells || 1;
      return { r: n * (st.dead ? K.DEAD_R : K.CELL_R), e: sourceEmf(c), src: true };
    }
    case 'supply':
      if (st.tripped) return null;
      return { r: K.SUPPLY_R, e: sourceEmf(c), src: true };
    case 'bulb':
      if (st.blown || st.removed) return null;
      return { r: BULBS[pr.rated || 3].r, e: 0 };
    case 'switch': {
      const closed = o && o.closed != null ? o.closed : st.closed;
      if (!closed || st.stuck) return null;
      return { r: K.SWITCH_R, e: 0 };
    }
    case 'resistor': return { r: Math.max(0.1, +pr.ohms || 10), e: 0 };
    case 'ammeter': return { r: K.AMM_R, e: 0 };
    case 'voltmeter': return { r: K.VOLT_R, e: 0 };
    case 'sample': {
      const m = MATERIALS[pr.material];
      if (!m || !isFinite(m.r)) return null;
      return { r: m.r, e: 0 };
    }
  }
  return null;
}

class UF {
  constructor() { this.p = new Map(); }
  find(x) {
    if (!this.p.has(x)) this.p.set(x, x);
    let r = x;
    while (this.p.get(r) !== r) r = this.p.get(r);
    while (this.p.get(x) !== r) { const n = this.p.get(x); this.p.set(x, r); x = n; }
    return r;
  }
  union(a, b) { a = this.find(a); b = this.find(b); if (a !== b) this.p.set(a, b); }
}

function wireKeys(w) {
  const [a, b] = w.ends;
  if (!a || !b) return null;
  return [tkey(a.c, a.t), tkey(b.c, b.t)];
}

// حلّ خطي بالحذف الغاوسي مع ارتكاز جزئي. يعيد null إذا كانت المصفوفة شاذة.
function gauss(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c, mx = Math.abs(A[c][c]);
    for (let r = c + 1; r < n; r++) { const v = Math.abs(A[r][c]); if (v > mx) { mx = v; p = r; } }
    if (mx < 1e-14) return null;
    if (p !== c) { [A[p], A[c]] = [A[c], A[p]]; [b[p], b[c]] = [b[c], b[p]]; }
    const d = A[c][c];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / d;
      if (f === 0) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

// الحل الخام: جهود العُقد وتيارات العناصر. ov: تعديلات «ماذا لو» لكل مكوّن.
export function solveRaw(model, ov) {
  const els = []; // {a,b,g,is,kind,id}
  for (const c of model.comps) {
    const e = elementOf(c, ov);
    if (!e) continue;
    const t = TERMS[c.type];
    els.push({ a: tkey(c.id, t[0]), b: tkey(c.id, t[1]), g: 1 / e.r, is: e.e / e.r, e: e.e, r: e.r, src: !!e.src, kind: 'c', id: c.id });
  }
  for (const w of model.wires) {
    if (w.broken) continue;
    if (ov && ov[w.id] && ov[w.id].open) continue;
    const k = wireKeys(w);
    if (!k || k[0] === k[1]) continue;
    els.push({ a: k[0], b: k[1], g: 1 / K.WIRE_R, is: 0, e: 0, r: K.WIRE_R, kind: 'w', id: w.id });
  }
  // الجزر الكهربائية
  const uf = new UF();
  for (const e of els) uf.union(e.a, e.b);
  const islands = new Map();
  for (const e of els) {
    const r = uf.find(e.a);
    if (!islands.has(r)) islands.set(r, { nodes: new Set(), els: [], hasSrc: false });
    const is = islands.get(r);
    is.nodes.add(e.a); is.nodes.add(e.b); is.els.push(e);
    if (e.e > 0) is.hasSrc = true;
  }
  const V = {};
  for (const is of islands.values()) {
    const nodes = [...is.nodes];
    if (!is.hasSrc) { for (const n of nodes) V[n] = 0; continue; }
    // الأرضي: الطرف السالب لأول مصدر
    const src = is.els.find((e) => e.e > 0);
    const gnd = src.b;
    const idx = new Map(); let n = 0;
    for (const nd of nodes) if (nd !== gnd) idx.set(nd, n++);
    const A = Array.from({ length: n }, () => new Array(n).fill(0));
    const rhs = new Array(n).fill(0);
    for (const e of is.els) {
      const ia = idx.get(e.a), ib = idx.get(e.b);
      if (ia != null) { A[ia][ia] += e.g; rhs[ia] += e.is; }
      if (ib != null) { A[ib][ib] += e.g; rhs[ib] -= e.is; }
      if (ia != null && ib != null) { A[ia][ib] -= e.g; A[ib][ia] -= e.g; }
    }
    const x = n ? gauss(A, rhs) : [];
    V[gnd] = 0;
    for (const nd of nodes) if (nd !== gnd) V[nd] = x ? x[idx.get(nd)] : 0;
  }
  const comp = {}, wire = {};
  for (const e of els) {
    const vab = (V[e.a] || 0) - (V[e.b] || 0);
    if (e.kind === 'w') wire[e.id] = { i: vab * e.g };
    else if (e.src) comp[e.id] = { v: vab, i: (e.e - vab) / e.r, src: true };
    else comp[e.id] = { v: vab, i: vab * e.g };
  }
  return { V, comp, wire };
}

// الشبكات المثالية: الأطراف الموصولة بسلك سليم أو مفتاح مغلق تُعد نقطة واحدة.
export function idealNets(model) {
  const uf = new UF();
  for (const c of model.comps) for (const t of TERMS[c.type]) uf.find(tkey(c.id, t));
  for (const w of model.wires) {
    if (w.broken) continue;
    const k = wireKeys(w);
    if (k) uf.union(k[0], k[1]);
  }
  for (const c of model.comps) {
    if (c.type === 'switch' && c.state.closed && !c.state.stuck) uf.union(tkey(c.id, 'a'), tkey(c.id, 'b'));
  }
  return (compId, term) => uf.find(tkey(compId, term));
}

function clean(x, eps = 1e-7) { return Math.abs(x) < eps ? 0 : x; }

export function bulbLevel(ratio) {
  if (ratio < 0.01) return 'off';
  if (ratio < K.LIT_RATIO) return 'glow';
  if (ratio < 0.45) return 'dim';
  if (ratio <= 1.4) return 'normal';
  return 'over';
}

// التحليل الكامل: الحل + القراءات + التشخيص التعليمي.
export function analyze(model, ov) {
  const raw = solveRaw(model, ov);
  const out = { V: raw.V, comp: {}, wire: {}, short: null, diags: [], anyLit: false, lit: [] };
  for (const w of model.wires) out.wire[w.id] = { i: clean(raw.wire[w.id]?.i || 0) };
  for (const c of model.comps) {
    const r = raw.comp[c.id] || { v: 0, i: 0 };
    const t = TERMS[c.type];
    const v = clean((raw.V[tkey(c.id, t[0])] || 0) - (raw.V[tkey(c.id, t[1])] || 0), 1e-6);
    const o = { v, i: clean(r.i), p: 0 };
    if (isSource(c)) {
      o.iOut = raw.comp[c.id] ? o.i : 0;
      o.emf = sourceEmf(c);
      o.p = o.iOut * v;
    } else {
      o.p = Math.abs(v * o.i);
    }
    if (c.type === 'bulb') {
      const B = BULBS[c.props.rated || 3];
      o.ratio = o.p / B.p;
      o.level = bulbLevel(o.ratio);
      o.lit = o.ratio >= K.LIT_RATIO;
      o.vis = Math.min(1.7, Math.pow(o.ratio, 0.8));
      if (o.lit) { out.anyLit = true; out.lit.push(c.id); }
      if (o.ratio > K.OVER_RATIO) out.diags.push({ code: 'bulb_over', id: c.id, ratio: o.ratio });
    }
    if (c.type === 'ammeter') { o.reading = o.i; if (o.i < -0.004) out.diags.push({ code: 'meter_reversed', id: c.id }); }
    if (c.type === 'voltmeter') { o.reading = v; if (v < -0.02) out.diags.push({ code: 'meter_reversed', id: c.id }); }
    out.comp[c.id] = o;
  }
  // القصر الكهربائي / تجاوز الحد
  const over = model.comps.filter((c) => isSource(c) && Math.abs(out.comp[c.id].iOut) > K.I_TRIP);
  if (over.length) {
    const cur = Math.max(...over.map((c) => Math.abs(out.comp[c.id].iOut)));
    const thr = cur * 0.6;
    out.short = {
      sources: over.map((c) => c.id), current: cur,
      wires: model.wires.filter((w) => Math.abs(out.wire[w.id].i) > thr).map((w) => w.id),
      comps: model.comps.filter((c) => !isSource(c) && Math.abs(out.comp[c.id].i) > thr).map((c) => c.id),
    };
    out.diags.push({ code: 'short', current: cur, sources: out.short.sources });
  }
  // أخطاء أجهزة القياس
  const net = idealNets(model);
  for (const m of model.comps) {
    if (m.type === 'ammeter') {
      const a = net(m.id, 'pos'), b = net(m.id, 'neg');
      if (a === b) continue;
      const across = model.comps.find((c) => c.id !== m.id && (isSource(c) || isLoad(c) || c.type === 'sample') && (() => {
        const t = TERMS[c.type]; const x = net(c.id, t[0]), y = net(c.id, t[1]);
        return (x === a && y === b) || (x === b && y === a);
      })());
      const inShort = out.short && out.short.comps.includes(m.id);
      if (across || inShort) out.diags.push({ code: 'ammeter_parallel', id: m.id, across: across ? across.id : null });
    }
    if (m.type === 'voltmeter' && !ov) {
      const rd = Math.abs(out.comp[m.id].v);
      if (rd < 0.05) continue;
      const a = net(m.id, 'pos'), b = net(m.id, 'neg');
      // فولتميتر عبر مفتاح مفتوح: قياس مشروع لتتبع الأعطال، لا يُعد خطأ.
      const acrossOpen = model.comps.some((c) => c.type === 'switch' && (() => {
        const x = net(c.id, 'a'), y = net(c.id, 'b');
        return x !== y && ((x === a && y === b) || (x === b && y === a));
      })());
      if (acrossOpen) continue;
      const alt = solveRaw(model, { [m.id]: { r: K.WIRE_R } });
      const altOver = model.comps.some((c) => isSource(c) && alt.comp[c.id] && Math.abs(alt.comp[c.id].i) > K.I_TRIP);
      if (altOver) continue;
      const starved = model.comps.find((c) => isLoad(c) && Math.abs(out.comp[c.id].i) < 1e-3 && alt.comp[c.id] && Math.abs(alt.comp[c.id].i) > 0.01);
      if (starved) out.diags.push({ code: 'voltmeter_series', id: m.id, starved: starved.id });
    }
  }
  return out;
}

// ————— دوال «ماذا لو» التي تعتمد عليها شروط المهام —————
export function litSet(model, ov) { return new Set(analyze(model, ov || {}).lit); }

export function switchControls(model, swId, bulbId, others) {
  const base = Object.assign({}, others);
  const on = litSet(model, Object.assign({}, base, { [swId]: { closed: true } }));
  const off = litSet(model, Object.assign({}, base, { [swId]: { closed: false } }));
  return on.has(bulbId) && !off.has(bulbId);
}

// هل المصباحان على التوالي؟ (كلاهما مضيء، وفكّ أحدهما يطفئ الآخر)
export function inSeries(model, res, b1, b2) {
  const r1 = res.comp[b1], r2 = res.comp[b2];
  if (!r1 || !r2 || !r1.lit || !r2.lit) return false;
  if (Math.abs(Math.abs(r1.i) - Math.abs(r2.i)) > 0.02 * Math.max(Math.abs(r1.i), 1e-6)) return false;
  return !litSet(model, { [b1]: { open: true } }).has(b2) && !litSet(model, { [b2]: { open: true } }).has(b1);
}

// هل المصباحان على التوازي؟ (كلاهما مضيء، وفكّ أحدهما لا يطفئ الآخر)
export function inParallel(model, res, b1, b2) {
  const r1 = res.comp[b1], r2 = res.comp[b2];
  if (!r1 || !r2 || !r1.lit || !r2.lit) return false;
  return litSet(model, { [b1]: { open: true } }).has(b2) && litSet(model, { [b2]: { open: true } }).has(b1);
}

// مفتاحان مستقلان: كل مفتاح يتحكم في مصباح واحد فقط (جدول الحقيقة كاملًا).
export function independentSwitches(model, s1, s2, b1, b2) {
  for (const c1 of [false, true]) for (const c2 of [false, true]) {
    const l = litSet(model, { [s1]: { closed: c1 }, [s2]: { closed: c2 } });
    if (l.has(b1) !== c1 || l.has(b2) !== c2) return false;
  }
  return true;
}

// هل العيّنة موضوعة داخل دائرة اختبار صالحة؟ (لو استُبدلت بسلك لأضاء مصباح)
export function sampleUnderTest(model, sampleId) {
  const l = litSet(model, { [sampleId]: { r: K.WIRE_R } });
  return l.size > 0;
}

export function fmtA(i) {
  const a = Math.abs(i);
  if (a < 0.0005) return '0.00';
  return i.toFixed(2);
}
export function fmtV(v) { return (Math.abs(v) < 0.005 ? 0 : v).toFixed(2); }
