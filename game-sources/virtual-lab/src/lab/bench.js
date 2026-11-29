// طاولة العمل: حالة التجربة (المكوّنات والأسلاك)، ربطها بالمحرك العلمي، والتراجع/الإعادة.
import * as THREE from 'three';
import { analyze, TERMS, K, isSource } from '../engine/circuit.js';
import { buildComponent, defaultProps, defaultState, TOOL_INFO } from '../gfx/models.js';
import { WireView } from '../gfx/wires.js';
import { BENCH } from '../gfx/room.js';

export const BOUNDS = { x: 0.82, z: 0.37 };
const STACK_H = 0.021;
export const MAX_STACK = 3;
const COLORS = ['red', 'black', 'blue', 'yellow', 'green'];

export class Bench {
  constructor(app) {
    this.app = app;
    this.root = new THREE.Group(); this.root.position.set(BENCH.x, BENCH.top + 0.0022, BENCH.z); app.scene.add(this.root);
    this.state = { comps: [], wires: [], seq: 1 };
    this.views = new Map(); this.wviews = new Map();
    this.res = analyze({ comps: [], wires: [] });
    this.history = [JSON.stringify(this.state)]; this.hi = 0;
    this.shortT = 0; this.burnT = {};
    this.held = null; this.dragComp = null; this.selection = null;
    this.flow = false;
    // حلقات الإرشاد البصري: اقتراب (كهرماني)، توصيل (أخضر)، تحديد، تلميح
    const ring = (color, r0, r1) => { const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthTest: false, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.renderOrder = 9; m.visible = false; this.root.add(m); return m; };
    this.ringNear = ring(0xe8a21c, 0.012, 0.0165);
    this.ringOk = ring(0x35d08f, 0.012, 0.017); this.okT = 9;
    this.ringSel = ring(0xffffff, 0.96, 1.0);
    this.ringFocus = ring(0x53c8ff, 0.013, 0.0175);
    this.hintRings = [ring(0x53c8ff, 0.013, 0.018), ring(0x53c8ff, 0.013, 0.018), ring(0x53c8ff, 0.013, 0.018), ring(0x53c8ff, 0.013, 0.018)];
    this.hints = [];
    this.lights = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffd7a0, 0, 1.1, 2); this.root.add(l); this.lights.push(l); }
    this.clock = 0;
  }

  // ————— استعلامات —————
  comp(id) { return this.state.comps.find((c) => c.id === id); }
  wire(id) { return this.state.wires.find((w) => w.id === id); }
  model() { return { comps: this.state.comps, wires: this.state.wires }; }
  endsOn(compId, term, exceptWire, exceptEnd) {
    const out = [];
    for (const w of this.state.wires) w.ends.forEach((e, i) => { if (e && e.c === compId && e.t === term && !(w.id === exceptWire && i === exceptEnd)) out.push({ w, i, o: e.o }); });
    return out.sort((a, b) => a.o - b.o);
  }
  termPos(compId, term, out = new THREE.Vector3()) {
    const v = this.views.get(compId); if (!v) return out.set(0, 0, 0);
    v.group.updateMatrix();
    return out.copy(v.terms[term]).applyMatrix4(v.group.matrix);
  }
  termWorld(compId, term, out = new THREE.Vector3()) { return this.root.localToWorld(this.termPos(compId, term, out)); }
  compWorld(id, out = new THREE.Vector3()) { const c = this.comp(id); return this.root.localToWorld(out.set(c.x, 0.03, c.z)); }
  isEmpty() { return !this.state.comps.length && !this.state.wires.length; }

  // ————— تعديل الحالة —————
  addComponent(tool, x, z, extra) {
    const info = TOOL_INFO[tool]; const type = info.type || tool;
    const c = { id: 'c' + this.state.seq++, type, x: 0, z: 0, rot: 0, props: Object.assign(defaultProps(tool), info.props || {}, (extra && extra.props) || {}), state: Object.assign(defaultState(type), (extra && extra.state) || {}) };
    this.app.teacherClamp(c);
    this.state.comps.push(c);
    const v = buildComponent(c); this.views.set(c.id, v); this.root.add(v.group);
    const p = x == null ? this.spot(v.radius) : this.clampPos(x, z, v.radius);
    c.x = p.x; c.z = p.z; this.place(c);
    if (!(extra && extra.silent)) { this.commit({ type: 'add', tool, id: c.id }); }
    return c;
  }
  addWire(color, x, z, silent) {
    if (!color) color = COLORS[this.state.wires.length % COLORS.length];
    const w = { id: 'w' + this.state.seq++, color, ends: [null, null], free: [{ x: 0, z: 0 }, { x: 0, z: 0 }], broken: false };
    const p = x == null ? this.wireSpot() : { x, z };
    w.free[0] = { x: p.x - 0.055, z: p.z }; w.free[1] = { x: p.x + 0.055, z: p.z };
    this.state.wires.push(w);
    this.wviews.set(w.id, new WireView(w, this.root, this.state.seq));
    this.refreshWire(w);
    if (!silent) this.commit({ type: 'add', tool: 'wire', id: w.id });
    return w;
  }
  removeComponent(id) {
    const c = this.comp(id); if (!c) return;
    for (const w of this.state.wires) w.ends.forEach((e, i) => { if (e && e.c === id) { const p = this.termPos(id, e.t); w.free[i] = { x: p.x, z: p.z }; w.ends[i] = null; } });
    this.state.comps = this.state.comps.filter((k) => k !== c);
    const v = this.views.get(id); this.root.remove(v.group); this.views.delete(id);
    if (this.selection && this.selection.id === id) this.select(null);
    this.refreshAllWires(); this.commit({ type: 'remove', tool: c.type, id });
  }
  removeWire(id) {
    const w = this.wire(id); if (!w) return;
    this.state.wires = this.state.wires.filter((k) => k !== w);
    this.wviews.get(id).dispose(); this.wviews.delete(id);
    if (this.selection && this.selection.id === id) this.select(null);
    this.refreshAllWires(); this.commit({ type: 'remove', tool: 'wire', id });
  }
  attach(wireId, end, compId, term) {
    const w = this.wire(wireId); if (!w) return false;
    if (this.endsOn(compId, term, wireId, end).length >= MAX_STACK) return false;
    w.ends[end] = { c: compId, t: term, o: this.state.seq++ };
    this.refreshAllWires();
    const p = this.termPos(compId, term); this.ringOk.position.set(p.x, p.y + 0.004, p.z); this.okT = 0;
    this.commit({ type: 'connect', wire: wireId, comp: compId, term });
    return true;
  }
  detach(wireId, end, x, z, silent) {
    const w = this.wire(wireId); if (!w || !w.ends[end]) return;
    const old = w.ends[end];
    if (x == null) { const p = this.termPos(old.c, old.t); x = p.x + 0.03; z = p.z + 0.04; }
    w.ends[end] = null; w.free[end] = this.clampFree(x, z);
    this.refreshAllWires();
    if (!silent) this.commit({ type: 'disconnect', wire: wireId, comp: old.c, term: old.t });
    else this.simulate();
  }
  moveFree(wireId, end, x, z) { const w = this.wire(wireId); w.free[end] = this.clampFree(x, z); this.refreshWire(w); }
  rotate(id, d) { const c = this.comp(id); c.rot = (c.rot + d + 360) % 360; this.place(c); this.refreshAllWires(); this.commit({ type: 'rotate', id }); }
  setProp(id, key, val) { const c = this.comp(id); if (!c || c.props[key] === val) return; c.props[key] = val; this.app.teacherClamp(c); this.views.get(id).sync(c); this.commit({ type: 'prop', id, key, val: c.props[key], ctype: c.type }); }
  setState(id, key, val, meta) { const c = this.comp(id); if (!c) return; c.state[key] = val; const v = this.views.get(id); v.sync(c); this.commit(Object.assign({ type: 'state', id, key, val, ctype: c.type }, meta)); }
  toggleSwitch(id) { const c = this.comp(id); c.state.closed = !c.state.closed; this.commit({ type: 'switch', id, closed: c.state.closed }); return c.state.closed; }

  // ————— المواضع —————
  place(c) { const v = this.views.get(c.id); v.group.position.x = c.x; v.group.position.z = c.z; v.group.rotation.y = (c.rot * Math.PI) / 180; }
  clampPos(x, z, r = 0.07) { const mx = BOUNDS.x - Math.min(r, 0.1), mz = BOUNDS.z - Math.min(r, 0.07) * 0.6; return { x: Math.max(-mx, Math.min(mx, x)), z: Math.max(-mz, Math.min(mz, z)) }; }
  clampFree(x, z) { return { x: Math.max(-BOUNDS.x - 0.04, Math.min(BOUNDS.x + 0.04, x)), z: Math.max(-BOUNDS.z - 0.03, Math.min(BOUNDS.z + 0.03, z)) }; }
  overlaps(x, z, r, exceptId) {
    for (const c of this.state.comps) { if (c.id === exceptId) continue; const v = this.views.get(c.id); if (Math.hypot(c.x - x, c.z - z) < (r + v.radius) * 0.86) return true; }
    return false;
  }
  spot(r, prefer) {
    const p0 = prefer || { x: 0, z: 0.05 };
    let best = null, bd = 1e9;
    for (let x = -0.7; x <= 0.701; x += 0.07) for (let z = -0.28; z <= 0.281; z += 0.07) {
      if (this.overlaps(x, z, r)) continue;
      const d = Math.hypot(x - p0.x, (z - p0.z) * 1.3);
      if (d < bd) { bd = d; best = { x, z }; }
    }
    return this.clampPos(best ? best.x : p0.x, best ? best.z : p0.z, r);
  }
  // موضع سلك جديد: في مقدمة الطاولة، بعيدًا عن الأدوات وعن أطراف الأسلاك الأخرى
  wireSpot() {
    const frees = []; for (const w of this.state.wires) w.ends.forEach((e, i) => { if (!e) frees.push(w.free[i]); });
    let best = null, bd = 1e9;
    for (let z = 0.3; z >= -0.3; z -= 0.06) for (let x = -0.66; x <= 0.661; x += 0.11) {
      if (this.overlaps(x, z, 0.075)) continue;
      if (frees.some((f) => Math.abs(f.x - x) < 0.1 && Math.abs(f.z - z) < 0.045)) continue;
      const d = Math.abs(x) * 0.6 + (0.3 - z) * 2.2;
      if (d < bd) { bd = d; best = { x, z }; }
    }
    return best || { x: (Math.random() - 0.5) * 1.2, z: 0.3 };
  }
  settle(id) {
    const c = this.comp(id), v = this.views.get(id);
    for (let it = 0; it < 12; it++) {
      let moved = false;
      for (const o of this.state.comps) {
        if (o === c) continue; const ov = this.views.get(o.id);
        const dx = c.x - o.x, dz = c.z - o.z, d = Math.hypot(dx, dz), min = (v.radius + ov.radius) * 0.86;
        if (d < min) { const k = (min - d + 0.002) / (d || 1); c.x += (dx || 0.01) * k; c.z += (dz || 0.01) * k; moved = true; }
      }
      const p = this.clampPos(c.x, c.z, v.radius); c.x = p.x; c.z = p.z;
      if (!moved) break;
    }
    this.place(c); this.refreshAllWires();
  }

  // ————— الأسلاك —————
  endInfo(w, i) {
    const e = w.ends[i], h = this.held;
    if (h && h.wire === w.id && h.end === i) {
      if (h.hover) { const p = this.termPos(h.hover.c, h.hover.t); const n = this.endsOn(h.hover.c, h.hover.t, w.id, i).length; p.y += n * STACK_H + 0.026; return { pos: p, attached: true, hover: true, stack: n, tableY: 0 }; }
      return { pos: h.pos.clone(), held: true, attached: false, tableY: 0 };
    }
    if (e) {
      const list = this.endsOn(e.c, e.t); const n = Math.max(0, list.findIndex((k) => k.w === w && k.i === i)); const p = this.termPos(e.c, e.t); const c = this.comp(e.c);
      const out = new THREE.Vector3(p.x - c.x, 0, p.z - c.z); if (out.lengthSq() > 1e-6) out.normalize(); else out.set(0, 0, 1);
      p.y += n * STACK_H; return { pos: p, attached: true, stack: n, tableY: 0, out };
    }
    return { pos: new THREE.Vector3(w.free[i].x, 0, w.free[i].z), attached: false, tableY: 0 };
  }
  obstacles() { return this.state.comps.map((c) => { const v = this.views.get(c.id); return { x: c.x, z: c.z, r: Math.max(v.size[0], v.size[2]) * 0.45 }; }); }
  refreshWire(w, obs) { const v = this.wviews.get(w.id); if (v) v.update([this.endInfo(w, 0), this.endInfo(w, 1)], obs || this.obstacles()); }
  refreshAllWires() { const obs = this.obstacles(); for (const w of this.state.wires) this.refreshWire(w, obs); }
  refreshWiresOf(compId) { for (const w of this.state.wires) if (w.ends.some((e) => e && e.c === compId) || (this.held && this.held.wire === w.id)) this.refreshWire(w); }
  endWorld(wireId, end, out = new THREE.Vector3()) { const w = this.wire(wireId); const inf = this.endInfo(w, end); return this.root.localToWorld(out.copy(inf.pos).setY(inf.pos.y + 0.012)); }
  nearestTerminal(p, maxDist, wireId, end) {
    let best = null, bd = maxDist; const t = new THREE.Vector3();
    for (const c of this.state.comps) for (const term of TERMS[c.type]) {
      this.termPos(c.id, term, t);
      const d = Math.hypot(t.x - p.x, t.z - p.z);
      if (d < bd && this.endsOn(c.id, term, wireId, end).length < MAX_STACK) { bd = d; best = { c: c.id, t: term }; }
    }
    return best;
  }

  // ————— التحديد والإرشاد —————
  select(sel) {
    if (this.selection && this.selection.kind === 'wire') { const v = this.wviews.get(this.selection.id); if (v) v.setSelected(false); }
    this.selection = sel;
    if (sel && sel.kind === 'wire') { const v = this.wviews.get(sel.id); if (v) v.setSelected(true); }
    this.app.emit('select', sel);
  }
  setHints(list) { this.hints = list || []; }

  // ————— المحاكاة —————
  simulate() { this.res = analyze(this.model()); this.app.emit('sim', this.res); return this.res; }
  commit(action) {
    this.simulate();
    this.history.length = this.hi + 1; this.history.push(JSON.stringify(this.state)); this.hi++;
    if (this.history.length > 90) { this.history.shift(); this.hi--; }
    this.app.emit('action', action); this.app.emit('change', action);
  }
  canUndo() { return this.hi > 0; } canRedo() { return this.hi < this.history.length - 1; }
  undo() { if (!this.canUndo()) return false; this.hi--; this.load(JSON.parse(this.history[this.hi]), true); this.app.emit('action', { type: 'undo' }); this.app.emit('change', { type: 'undo' }); return true; }
  redo() { if (!this.canRedo()) return false; this.hi++; this.load(JSON.parse(this.history[this.hi]), true); this.app.emit('change', { type: 'redo' }); return true; }
  serialize() { return JSON.parse(JSON.stringify(this.state)); }
  clearViews() {
    for (const v of this.views.values()) this.root.remove(v.group);
    for (const v of this.wviews.values()) v.dispose();
    this.views.clear(); this.wviews.clear();
  }
  load(state, keepHistory) {
    this.clearViews(); this.held = null; this.dragComp = null; this.select(null);
    this.state = state && state.comps ? state : { comps: [], wires: [], seq: 1 };
    for (const c of this.state.comps) { const v = buildComponent(c); this.views.set(c.id, v); this.root.add(v.group); this.place(c); }
    this.state.wires.forEach((w, i) => this.wviews.set(w.id, new WireView(w, this.root, i + 1)));
    this.refreshAllWires(); this.shortT = 0; this.burnT = {};
    if (!keepHistory) { this.history = [JSON.stringify(this.state)]; this.hi = 0; }
    this.simulate();
  }
  reset() { this.load({ comps: [], wires: [], seq: 1 }); this.app.emit('change', { type: 'reset' }); }

  // دائرة جاهزة فيها عطل خفي (تجربة «مهندس الأعطال»)
  loadFault(kind) {
    this.load({ comps: [], wires: [], seq: 1 });
    const o = { silent: true };
    const b = this.addComponent('battery', -0.33, -0.1, o), s = this.addComponent('switch', 0, 0.12, { silent: true, state: { closed: true } }), l = this.addComponent('bulb3', 0.3, -0.1, o);
    const w1 = this.addWire('red', 0, 0, true), w2 = this.addWire('blue', 0, 0, true), w3 = this.addWire('black', 0, 0, true);
    const at = (w, i, c, t) => { w.ends[i] = { c: c.id, t, o: this.state.seq++ }; };
    at(w1, 0, b, 'pos'); at(w1, 1, s, 'a'); at(w2, 0, s, 'b'); at(w2, 1, l, 'a'); at(w3, 0, l, 'b'); at(w3, 1, b, 'neg');
    if (kind === 'wire') w2.broken = true;
    if (kind === 'bulb') l.state.blown = true;
    if (kind === 'battery') b.state.dead = true;
    if (kind === 'switch') s.state.stuck = true;
    for (const c of this.state.comps) this.views.get(c.id).sync(c);
    this.refreshAllWires(); this.history = [JSON.stringify(this.state)]; this.hi = 0; this.simulate();
    return { battery: b.id, sw: s.id, bulb: l.id, wire: w2.id };
  }

  // ————— التحديث لكل إطار —————
  update(dt, rdt) {
    this.clock += dt; rdt = rdt || dt;   // rdt: الزمن الحقيقي للمؤقتات حتى لا تتأخر الحماية على الأجهزة البطيئة
    const res = this.res, cfg = this.app.cfg;
    // القصر: يسخن المسار لحظة ثم يفصل مصهر الحماية
    if (res.short) {
      this.shortT += rdt;
      if (this.shortT > 0.55) {
        const info = { current: res.short.current, sources: res.short.sources.slice(), viaAmmeter: res.diags.some((d) => d.code === 'ammeter_parallel') };
        for (const id of res.short.sources) { const c = this.comp(id); c.state.tripped = true; this.views.get(id).sync(c); }
        this.shortT = 0; this.history[this.hi] = JSON.stringify(this.state); this.simulate();
        this.app.emit('short', info); this.app.emit('action', { type: 'short' });
      }
    } else this.shortT = 0;
    // احتراق الفتيل عند قدرة تتجاوز الحد
    if (cfg.burnout) for (const c of this.state.comps) {
      if (c.type !== 'bulb') continue; const r = res.comp[c.id];
      if (r && r.ratio > K.BURN_RATIO && !c.state.blown && !c.state.removed) {
        this.burnT[c.id] = (this.burnT[c.id] || 0) + rdt;
        if (this.burnT[c.id] > 0.9) { c.state.blown = true; this.views.get(c.id).sync(c); this.burnT[c.id] = 0; this.history[this.hi] = JSON.stringify(this.state); this.simulate(); this.app.emit('burn', { id: c.id, ratio: r.ratio }); this.app.emit('action', { type: 'burn' }); }
      } else this.burnT[c.id] = 0;
    }
    // النماذج
    const glows = [];
    for (const c of this.state.comps) {
      const v = this.views.get(c.id); v.tick(c, this.res.comp[c.id], dt);
      const lift = this.dragComp === c.id ? 0.028 : 0; v.group.position.y += (lift - v.group.position.y) * Math.min(1, dt * 14);
      v.blob.material.opacity = 0.55; v.blob.position.y = 0.0012 - v.group.position.y;
      if (v.glow > 0.01) glows.push(v);
    }
    glows.sort((a, b) => b.glow - a.glow);
    this.lights.forEach((l, i) => { const v = glows[i]; if (v) { l.position.copy(v.lightPos).applyMatrix4(v.group.matrix); l.intensity = Math.min(1.6, v.glow) * 0.15; } else l.intensity = 0; });
    const shortW = res.short ? res.short.wires : [];
    for (const w of this.state.wires) { const v = this.wviews.get(w.id); v.tick(dt, shortW.includes(w.id)); v.tickFlow(res.wire[w.id] ? res.wire[w.id].i : 0, this.flow, dt, this.app.settings.reduceMotion); }
    // الحلقات
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 7);
    const h = this.held && this.held.hover;
    this.ringNear.visible = !!h;
    if (h) { const p = this.termPos(h.c, h.t); this.ringNear.position.set(p.x, p.y + 0.003, p.z); this.ringNear.material.opacity = 0.65 + 0.35 * pulse; const s = 1.25 + 0.25 * pulse; this.ringNear.scale.set(s, s, s); }
    this.okT += dt; this.ringOk.visible = this.okT < 0.5;
    if (this.ringOk.visible) { const k = this.okT / 0.5; const s = 1 + k * 2.2; this.ringOk.scale.set(s, s, s); this.ringOk.material.opacity = 1 - k; }
    const sel = this.selection;
    this.ringSel.visible = !!(sel && sel.kind === 'comp' && this.views.get(sel.id));
    if (this.ringSel.visible) { const c = this.comp(sel.id), v = this.views.get(sel.id); const s = v.radius * 1.06; this.ringSel.scale.set(s, s, s); this.ringSel.position.set(c.x, 0.0016, c.z); this.ringSel.material.opacity = 0.75; }
    this.hintRings.forEach((r, i) => {
      const t = this.hints[i]; r.visible = !!t && !!this.views.get(t.c);
      if (r.visible) { const p = this.termPos(t.c, t.t); r.position.set(p.x, p.y + 0.004, p.z); const s = 1.5 + 0.6 * pulse; r.scale.set(s, s, s); r.material.opacity = 0.55 + 0.4 * pulse; }
    });
  }
  setFocusRing(pos) { this.ringFocus.visible = !!pos; if (pos) { this.ringFocus.position.copy(pos); this.ringFocus.material.opacity = 0.95; this.ringFocus.scale.setScalar(pos.s || 1.6); } }
  resetProtection(id) { const c = this.comp(id); if (!c) return; c.state.tripped = false; this.views.get(id).sync(c); this.commit({ type: 'resetFuse', id }); }
  replaceCells(id) { const c = this.comp(id); c.state.dead = false; this.views.get(id).sync(c); this.commit({ type: 'replace', id, ctype: 'battery' }); }
  replaceBulb(id) { const c = this.comp(id); c.state.blown = false; c.state.removed = false; this.views.get(id).sync(c); this.commit({ type: 'replace', id, ctype: 'bulb' }); }
}
