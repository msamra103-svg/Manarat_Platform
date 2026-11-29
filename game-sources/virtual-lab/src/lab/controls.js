// التحكم: التجول في المعمل، وضع الخزانة، وضع العمل الدقيق على الطاولة.
// يدعم الماوس واللمس والقلم (Pointer Events) ولوحة المفاتيح، ولا يعتمد على قفل المؤشر.
import * as THREE from 'three';
import { ROOM, BENCH, CAB, EYE } from '../gfx/room.js';
import { TERMS } from '../engine/circuit.js';

const TAP_PX = 7;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class Controls {
  constructor(app) {
    this.app = app; this.cam = app.camera; this.dom = app.canvas;
    this.mode = 'title';
    this.ex = { x: 2.55, z: 2.75, yaw: 0.72, pitch: -0.12 };
    this.orb = { az: 0, pol: 0.98, rad: 1.2, px: 0, pz: 0.04 };
    this.tween = null; this.walk = null;
    this.keys = new Set(); this.pointers = new Map(); this.drag = null; this.pinch = null;
    this.armed = null; this.focus = null; this.cabFocus = 0; this.cabPan = -0.38;
    this.ray = new THREE.Raycaster();
    this.hot = []; this.cellPicks = [];
    this.drift = 0;
    const d = this.dom;
    d.addEventListener('pointerdown', (e) => this.onDown(e));
    d.addEventListener('pointermove', (e) => this.onMove(e));
    d.addEventListener('pointerup', (e) => this.onUp(e, false));
    d.addEventListener('pointercancel', (e) => this.onUp(e, true));
    d.addEventListener('lostpointercapture', (e) => { if (this.pointers.has(e.pointerId)) this.onUp(e, true); });
    d.addEventListener('wheel', (e) => { e.preventDefault(); if (this.mode === 'bench') { this.orb.rad = clamp(this.orb.rad * (1 + Math.sign(e.deltaY) * 0.09), 0.36, 2.3); this.app.emit('camera'); } }, { passive: false });
    d.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('visibilitychange', () => this.keys.clear());
  }

  // ————— أوضاع الكاميرا —————
  hfov() { return 2 * Math.atan(Math.tan((this.cam.fov * Math.PI) / 360) * this.cam.aspect); }
  pose(name) {
    const pos = new THREE.Vector3(), look = new THREE.Vector3(), st = this.app.room.stations;
    // المساحة الحرة من الشاشة (بعد اللوحات الجانبية) تحدد بُعد الكاميرا عن الخزانة ولوحة المهمة
    const ui = this.app.ui, wide = window.innerWidth >= 760;
    const free = ui && wide ? Math.max(0.55, 1 - (2 * Math.abs(ui.panelShift())) / window.innerWidth) : 1;
    const th = Math.tan(this.hfov() / 2) * free;
    if (name === 'bench') {
      const o = this.orb; look.set(BENCH.x + o.px, BENCH.top + 0.03 + (o.py || 0), BENCH.z + o.pz);
      pos.set(look.x + o.rad * Math.sin(o.pol) * Math.sin(o.az), look.y + o.rad * Math.cos(o.pol), look.z + o.rad * Math.sin(o.pol) * Math.cos(o.az));
    } else if (name === 'cabinet') {
      // في الشاشات الطولية تُعرض ثلاثة أعمدة تقريبًا مع سحب أفقي لرؤية بقية الرف
      const half = this.cam.aspect < 1 ? 0.54 : 0.92, dist = clamp(half / th, this.boyOn ? 1.3 : 0.92, 3.4), maxPan = Math.max(0, 0.92 - half);
      this.cabHalf = half; this.cabPan = clamp(this.cabPan || 0, -maxPan, maxPan);
      look.copy(st.cabinet.look); look.y = 1.06; look.z = CAB.z + this.cabPan; pos.set(CAB.x - 0.25 - dist, 1.16 + dist * 0.12, CAB.z + this.cabPan);
    } else if (name === 'board') {
      const dist = clamp(1.3 / th, 1.75, 2.5);
      look.copy(st.board.look); pos.set(look.x, EYE, look.z + dist);
    } else if (name === 'explore' && this.boyOn) {
      // منظور الشخص الثالث: الكاميرا خلف الطالب وأعلى منه قليلًا، وتقترب منه إذا اعترضها جدار
      const e = this.ex, fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw), D = 2.35, bx = ROOM.W / 2 - 0.3, bz = ROOM.D / 2 - 0.3;
      let k = 1; const cx = e.x - fx * D, cz = e.z - fz * D;
      if (cx > bx) k = Math.min(k, (bx - e.x) / (cx - e.x)); if (cx < -bx) k = Math.min(k, (-bx - e.x) / (cx - e.x));
      if (cz > bz) k = Math.min(k, (bz - e.z) / (cz - e.z)); if (cz < -bz) k = Math.min(k, (-bz - e.z) / (cz - e.z));
      k = clamp(k, 0.32, 1);
      pos.set(e.x - fx * D * k, 1.62 + (1 - k) * 0.55, e.z - fz * D * k);
      look.set(e.x + fx * 0.5, 1.1 + Math.sin(e.pitch) * 1.6 - (1 - k) * 0.25, e.z + fz * 0.5);
    } else if (name === 'explore') {
      pos.set(this.ex.x, EYE, this.ex.z);
      look.set(pos.x - Math.sin(this.ex.yaw) * Math.cos(this.ex.pitch), EYE + Math.sin(this.ex.pitch), pos.z - Math.cos(this.ex.yaw) * Math.cos(this.ex.pitch));
    } else { pos.copy(st[name].pos); look.copy(st[name].look); }
    const m = new THREE.Matrix4().lookAt(pos, look, new THREE.Vector3(0, 1, 0));
    return { pos, quat: new THREE.Quaternion().setFromRotationMatrix(m), look };
  }
  get boyOn() { const b = this.app.boy; return !!(b && b.ready && b.want); }
  setExploreFromCamera() {
    const d = new THREE.Vector3(); this.cam.getWorldDirection(d);
    this.ex.x = this.cam.position.x; this.ex.z = this.cam.position.z;
    this.ex.yaw = Math.atan2(-d.x, -d.z); this.ex.pitch = clamp(Math.asin(d.y), -1.0, 0.7);
    this.pushOut(this.ex);
  }
  // الانتقال الهادئ بين المحطات
  goTo(name, opts = {}) {
    if (this.mode === 'moving' && this.tween && this.tween.name === name) return;
    this.cancelDrag(); this.walk = null; this.walkPath = null; this.setArmed(null);
    if (name === 'explore' && this.boyOn && !opts.from) {
      // مع الطالب: يبقى اتجاه النظر كما هو وتدور الكاميرا حول موضعه
      const b = this.app.boy, d = new THREE.Vector3(); this.cam.getWorldDirection(d);
      this.ex.x = b.pos.x; this.ex.z = b.pos.z; this.ex.yaw = Math.atan2(-d.x, -d.z); this.ex.pitch = -0.1; this.pushOut(this.ex);
    } else if (name === 'explore') {
      if (this.mode === 'bench') { this.ex.x = BENCH.x; this.ex.z = BENCH.z + 1.35; this.ex.yaw = 0; this.ex.pitch = -0.38; }
      else if (this.mode === 'cabinet') { this.ex.x = CAB.x - 1.7; this.ex.z = CAB.z; this.ex.yaw = -Math.PI / 2; this.ex.pitch = -0.1; }
      else if (this.mode === 'board') { this.ex.x = 0.2; this.ex.z = -1.3; this.ex.yaw = 0; this.ex.pitch = 0.02; }
      else if (opts.from) { this.ex.x = opts.from.x; this.ex.z = opts.from.z; this.ex.yaw = opts.from.yaw; this.ex.pitch = opts.from.pitch; }
    }
    if (name === 'bench' && opts.resetView) Object.assign(this.orb, this.defaultOrbit());
    const to = this.pose(name);
    const dist = this.cam.position.distanceTo(to.pos);
    let dur = opts.instant ? 0 : clamp(0.55 + dist * 0.27, 0.6, 1.7);
    if (this.app.settings.reduceMotion) dur = Math.min(dur, 0.001);
    this.tween = { name, t: 0, dur, p0: this.cam.position.clone(), q0: this.cam.quaternion.clone(), p1: to.pos, q1: to.quat, done: opts.done };
    const prev = this.mode; this.mode = 'moving';
    this.app.emit('mode', { mode: 'moving', to: name, from: prev });
    if (dur <= 0.001) this.finishTween();
  }
  finishTween() {
    const tw = this.tween; if (!tw) return;
    this.cam.position.copy(tw.p1); this.cam.quaternion.copy(tw.q1);
    this.tween = null; this.mode = tw.name;
    this.app.emit('mode', { mode: this.mode });
    if (tw.done) tw.done();
  }
  defaultOrbit() {
    const portrait = this.cam.aspect < 1;
    // مع الطالب (يقف خلف الطاولة مواجهًا لنا) ترتفع نقطة النظر قليلًا ليظهر وجهه مع سطح العمل
    // (في الشاشات القصيرة تُبعَد الكاميرا قليلًا بدل إنزال المشهد، كي لا تنزل حافة السجادة القريبة تحت أشرطة الواجهة)
    if (this.boyOn && !portrait) return window.innerHeight >= 800 ? { az: 0, pol: 1.04, rad: 1.4, px: 0, pz: 0.04, py: 0.14 } : { az: 0, pol: 1.04, rad: 1.5, px: 0, pz: 0.04, py: 0.1 };
    return { az: 0, pol: portrait ? 0.7 : 0.98, rad: portrait ? clamp(0.82 / Math.tan(this.hfov() / 2), 1.3, 2.3) : 1.2, px: 0, pz: 0.04, py: 0 };
  }
  topView() { Object.assign(this.orb, { az: 0, pol: 0.13, rad: this.cam.aspect < 1 ? 2.1 : 1.25, px: 0, pz: 0, py: 0 }); }

  // ————— التحديث —————
  update(dt, rdt) {
    if (this.tween) {
      const tw = this.tween; tw.t += (rdt || dt) / tw.dur;
      const k = ease(clamp(tw.t, 0, 1));
      this.cam.position.lerpVectors(tw.p0, tw.p1, k); this.cam.quaternion.slerpQuaternions(tw.q0, tw.q1, k);
      if (tw.t >= 1) this.finishTween();
      return;
    }
    const K = this.keys, block = this.app.ui && this.app.ui.modalOpen;
    if (this.mode === 'title') {
      // انجراف هادئ جدًا خلف شاشة البداية
      if (!this.app.settings.reduceMotion) this.drift += dt;
      const p = this.pose('door'); const a = Math.sin(this.drift * 0.12) * 0.1;
      this.cam.position.copy(p.pos); this.cam.position.x += Math.sin(this.drift * 0.1) * 0.12;
      this.cam.quaternion.copy(p.quat); this.cam.rotateY(a);
    } else if (this.mode === 'explore') {
      const e = this.ex;
      if (!block) {
        const turn = (K.has('ArrowLeft') || K.has('KeyQ') ? 1 : 0) - (K.has('ArrowRight') || K.has('KeyE') ? 1 : 0);
        const fwd = (K.has('ArrowUp') || K.has('KeyW') ? 1 : 0) - (K.has('ArrowDown') || K.has('KeyS') ? 1 : 0);
        const str = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0);
        const jv = this.app.ui ? this.app.ui.joy : null;
        const jf = jv ? -jv.y : 0, jt = jv ? -jv.x : 0;
        if (turn || fwd || str || jf || jt) { this.walk = null; this.walkPath = null; }
        e.yaw += (turn + jt * 0.9) * 1.7 * dt;
        const sp = (this.boyOn ? 1.45 : 1.9) * dt, f = fwd + jf;
        e.x += (-Math.sin(e.yaw) * f + Math.cos(e.yaw) * str) * sp; e.z += (-Math.cos(e.yaw) * f - Math.sin(e.yaw) * str) * sp;
      }
      if (this.walk) {
        const dx = this.walk.x - e.x, dz = this.walk.z - e.z, d = Math.hypot(dx, dz);
        if (d < 0.08) this.walk = null; else {
          const st = Math.min(d, 2.3 * dt); const bx = e.x, bz = e.z; e.x += (dx / d) * st; e.z += (dz / d) * st; this.pushOut(e);
          if (Math.hypot(e.x - bx, e.z - bz) < st * 0.25) this.walk = null;
        }
      }
      if (this.walkPath) {   // المشي إلى الموضع المختار بالضغط مرتين (مسار يتفادى الطاولات)
        let st = 1.45 * dt;
        while (this.walkPath && st > 1e-5) { const wp = this.walkPath[0], dx = wp.x - e.x, dz = wp.z - e.z, d = Math.hypot(dx, dz), mv = Math.min(d, st); if (d > 1e-5) { e.x += (dx / d) * mv; e.z += (dz / d) * mv; } st -= mv; if (d - mv < 0.02) { this.walkPath.shift(); if (!this.walkPath.length) this.walkPath = null; } }
      }
      this.pushOut(e);
      const p = this.pose('explore'); this.cam.position.copy(p.pos); this.cam.quaternion.copy(p.quat);
    } else if (this.mode === 'bench') {
      const o = this.orb;
      if (!block && !this.focusNav) {
        const s = dt * 1.25;
        if (K.has('ArrowLeft')) o.az -= s; if (K.has('ArrowRight')) o.az += s;
        if (K.has('ArrowUp')) o.pol -= s * 0.8; if (K.has('ArrowDown')) o.pol += s * 0.8;
        if (K.has('Equal') || K.has('NumpadAdd')) o.rad *= 1 - dt * 1.2; if (K.has('Minus') || K.has('NumpadSubtract')) o.rad *= 1 + dt * 1.2;
        if (K.has('KeyA')) o.px -= dt * 0.5; if (K.has('KeyD')) o.px += dt * 0.5; if (K.has('KeyW')) o.pz -= dt * 0.4; if (K.has('KeyS')) o.pz += dt * 0.4;
      }
      o.az = clamp(o.az, -1.45, 1.45); o.pol = clamp(o.pol, 0.1, 1.36); o.rad = clamp(o.rad, 0.36, 2.3); o.px = clamp(o.px, -0.7, 0.7); o.pz = clamp(o.pz, -0.3, 0.3);
      const p = this.pose('bench'); this.cam.position.copy(p.pos); this.cam.quaternion.copy(p.quat);
    } else if (this.mode === 'cabinet' || this.mode === 'board') {
      const p = this.pose(this.mode); this.cam.position.copy(p.pos); this.cam.quaternion.copy(p.quat);
    }
  }
  pushOut(e) {
    const r = 0.3;
    e.x = clamp(e.x, -ROOM.W / 2 + 0.4, ROOM.W / 2 - 0.4); e.z = clamp(e.z, -ROOM.D / 2 + 0.4, ROOM.D / 2 - 0.4);
    for (const c of this.app.room.colliders) {
      if (e.x > c.x0 - r && e.x < c.x1 + r && e.z > c.z0 - r && e.z < c.z1 + r) {
        const dl = e.x - (c.x0 - r), dr = c.x1 + r - e.x, db = e.z - (c.z0 - r), df = c.z1 + r - e.z, m = Math.min(dl, dr, db, df);
        if (m === dl) e.x = c.x0 - r; else if (m === dr) e.x = c.x1 + r; else if (m === db) e.z = c.z0 - r; else e.z = c.z1 + r;
      }
    }
  }

  // ————— الالتقاط —————
  ndc(x, y) { const r = this.dom.getBoundingClientRect(); return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); }
  pickBench(x, y) {
    this.ray.setFromCamera(this.ndc(x, y), this.cam);
    const hits = this.ray.intersectObject(this.app.bench.root, true).filter((h) => h.object.userData.pick);
    if (!hits.length) return null;
    const first = hits[0], rank = { end: 0, term: 1, wire: 2, comp: 2 };   // الأطراف والمنافذ أولًا؛ بين السلك والأداة يفوز الأقرب
    let best = first;
    for (const h of hits) { if (h.distance > first.distance + 0.07) break; if (rank[h.object.userData.pick.kind] < rank[best.object.userData.pick.kind]) best = h; }
    return Object.assign({ point: best.point }, best.object.userData.pick);
  }
  benchPoint(x, y, h = 0) {
    this.ray.setFromCamera(this.ndc(x, y), this.cam);
    const root = this.app.bench.root, py = root.position.y + h, o = this.ray.ray.origin, d = this.ray.ray.direction;
    if (Math.abs(d.y) < 1e-5) return null;
    const t = (py - o.y) / d.y; if (t <= 0) return null;
    return { x: o.x + d.x * t - root.position.x, z: o.z + d.z * t - root.position.z };
  }
  screenOf(world) { const v = world.clone().project(this.cam); const r = this.dom.getBoundingClientRect(); return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, behind: v.z > 1 }; }

  // ————— أحداث المؤشر —————
  onDown(e) {
    if (this.mode === 'moving' || this.mode === 'title') return;
    if (e.pointerType === 'mouse' && e.button > 2) return;
    try { this.dom.setPointerCapture(e.pointerId); } catch (_) {}
    this.dom.focus({ preventScroll: true });
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.app.audio && this.app.audio.unlock();
    if (this.pointers.size === 2) {
      this.cancelDrag();
      const [a, b] = [...this.pointers.values()];
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, rad: this.orb.rad };
      return;
    }
    if (this.pointers.size > 2) return;
    const dr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false, kind: 'look', touch: e.pointerType !== 'mouse', button: e.button };
    if (this.mode === 'bench') {
      dr.target = this.pickBench(e.clientX, e.clientY);
      dr.kind = !dr.target || e.button === 2 ? (e.button === 2 ? 'pan' : 'orbit') : dr.target.kind === 'end' ? 'end' : dr.target.kind === 'wire' ? 'orbit' : 'comp';
      if (this.armed && dr.kind === 'comp') dr.kind = 'armedTap';
    }
    this.drag = dr;
  }
  onMove(e) {
    const p = this.pointers.get(e.pointerId);
    if (!p) { if (e.pointerType === 'mouse' && this.mode === 'bench' && !this.drag) this.hover(e); return; }
    const dxp = e.clientX - p.x, dyp = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (this.pinch && this.pointers.size >= 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y), cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      if (this.mode === 'bench') { this.orb.rad = clamp(this.pinch.rad * (this.pinch.d / Math.max(20, d)), 0.36, 2.3); this.orb.az -= (cx - this.pinch.cx) * 0.004; this.orb.pol -= (cy - this.pinch.cy) * 0.004; }
      this.pinch.cx = cx; this.pinch.cy = cy; return;
    }
    const dr = this.drag; if (!dr || dr.id !== e.pointerId) return;
    dr.x = e.clientX; dr.y = e.clientY;
    if (!dr.moved) { if (Math.hypot(dr.x - dr.x0, dr.y - dr.y0) < (dr.touch ? TAP_PX + 4 : TAP_PX)) return; dr.moved = true; this.startDrag(dr); }
    this.doDrag(dr, dxp, dyp);
  }
  onUp(e, cancelled) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    try { this.dom.releasePointerCapture(e.pointerId); } catch (_) {}
    if (this.pinch) { if (this.pointers.size < 2) this.pinch = null; return; }
    const dr = this.drag; if (!dr || dr.id !== e.pointerId) return;
    this.drag = null;
    if (!dr.moved) { dr.upT = e.timeStamp; if (!cancelled) this.tap(dr); return; }
    this.endDrag(dr, cancelled);
  }
  cancelDrag() { const dr = this.drag; this.drag = null; if (dr && dr.moved) this.endDrag(dr, true); this.pinch = null; }

  startDrag(dr) {
    const b = this.app.bench;
    if (dr.kind === 'armedTap') dr.kind = 'comp';
    if (dr.kind === 'end') {
      const w = b.wire(dr.target.id); if (!w) { dr.kind = 'orbit'; return; }
      this.setArmed(null); b.select({ kind: 'wire', id: w.id });
      dr.wasAttached = !!w.ends[dr.target.end];
      if (dr.wasAttached) { const o = w.ends[dr.target.end]; const p = b.termPos(o.c, o.t); dr.orig = { c: o.c, t: o.t }; b.detach(w.id, dr.target.end, p.x, p.z, true); this.app.audio.play('unplug'); } else this.app.audio.play('pick');
      const fp = w.free[dr.target.end];
      b.held = { wire: w.id, end: dr.target.end, pos: new THREE.Vector3(fp.x, 0.045, fp.z), hover: null };
      this.app.emit('hold', { on: true });
    } else if (dr.kind === 'comp') {
      const c = b.comp(dr.target.id); if (!c) { dr.kind = 'orbit'; return; }
      const p = this.benchPoint(dr.x0, dr.y0, 0.02) || { x: c.x, z: c.z };
      dr.off = { x: c.x - p.x, z: c.z - p.z }; b.dragComp = c.id; b.select({ kind: 'comp', id: c.id }); this.app.audio.play('pick');
      this.app.emit('hold', { on: true });
    }
  }
  doDrag(dr, dx, dy) {
    const b = this.app.bench;
    if (this.mode === 'cabinet') { this.cabPan = (this.cabPan || 0) - dx * ((2 * (this.cabHalf || 0.92)) / this.dom.clientWidth); return; }
    if (this.mode === 'explore' || dr.kind === 'look') {
      if (this.mode !== 'explore') return;
      this.walk = null; this.ex.yaw += dx * 0.0042; this.ex.pitch = clamp(this.ex.pitch + dy * 0.0036, -1.0, 0.7);
    } else if (dr.kind === 'orbit') { this.orb.az -= dx * 0.0052; this.orb.pol -= dy * 0.0046; }
    else if (dr.kind === 'pan') { const s = this.orb.rad * 0.0012; this.orb.px -= (Math.cos(this.orb.az) * dx + Math.sin(this.orb.az) * dy) * s; this.orb.pz -= (-Math.sin(this.orb.az) * dx + Math.cos(this.orb.az) * dy) * s; }
    else if (dr.kind === 'end' && b.held) {
      const p = this.benchPoint(dr.x, dr.y, 0.03); if (!p) return;
      const f = b.clampFree(p.x, p.z); b.held.pos.set(f.x, 0.045, f.z);
      const cand = b.nearestTerminal(f, dr.touch ? 0.062 : 0.05, b.held.wire, b.held.end);
      if ((cand && (!b.held.hover || cand.c !== b.held.hover.c || cand.t !== b.held.hover.t))) this.app.audio.play('near');
      b.held.hover = cand; b.refreshWire(b.wire(b.held.wire));
      this.app.emit('near', cand);
    } else if (dr.kind === 'comp' && b.dragComp) {
      const c = b.comp(b.dragComp), p = this.benchPoint(dr.x, dr.y, 0.02); if (!p || !c) return;
      const q = b.clampPos(p.x + dr.off.x, p.z + dr.off.z, b.views.get(c.id).radius); c.x = q.x; c.z = q.z; b.place(c); b.refreshWiresOf(c.id);
    }
  }
  endDrag(dr, cancelled) {
    const b = this.app.bench;
    if (dr.kind === 'end' && b.held) {
      const h = b.held; b.held = null; this.app.emit('near', null); this.app.emit('hold', { on: false }); b.select(null);
      if (h.hover && !cancelled) { if (b.attach(h.wire, h.end, h.hover.c, h.hover.t)) this.app.audio.play('plug'); }
      else if (cancelled && dr.orig && b.comp(dr.orig.c)) { b.attach(h.wire, h.end, dr.orig.c, dr.orig.t); }
      else { const w = b.wire(h.wire); if (w) { w.free[h.end] = b.clampFree(h.pos.x, h.pos.z); b.refreshAllWires(); b.commit(dr.wasAttached ? { type: 'disconnect', wire: h.wire, comp: dr.orig.c, term: dr.orig.t } : { type: 'moveEnd', wire: h.wire }); this.app.audio.play('place'); } }
    } else if (dr.kind === 'comp' && b.dragComp) {
      const id = b.dragComp; b.dragComp = null; this.app.emit('hold', { on: false });
      if (b.comp(id)) { b.settle(id); b.commit({ type: 'move', id }); this.app.audio.play('place'); }
    }
  }

  // ————— النقر —————
  tap(dr) {
    if (this.mode === 'explore') return this.tapExplore(dr);
    if (this.mode === 'cabinet') return this.tapCabinet(dr);
    if (this.mode === 'bench') this.activate(dr.target, dr);
  }
  tapExplore(dr) {
    this.ray.setFromCamera(this.ndc(dr.x, dr.y), this.cam);
    const hits = this.ray.intersectObjects(this.hot, false);
    if (hits.length) { this.app.goStation(hits[0].object.userData.hot); return; }
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    if (d.y < -0.05) {
      const t = -o.y / d.y; const p = { x: o.x + d.x * t, z: o.z + d.z * t }; if (Math.hypot(p.x - o.x, p.z - o.z) >= 9) return;
      this.pushOut(p);
      if (!this.boyOn) { this.walk = p; return; }
      // مع الطالب: الضغط مرتين متتاليتين على المكان يجعله يمشي إليه
      const now = dr.upT || performance.now(), lt = this.lastTap, dbl = lt && now - lt.t < 500 && Math.hypot(dr.x - lt.x, dr.y - lt.y) < 36;   // زمن الحدث نفسه لا زمن معالجته، ليصمد على الأجهزة البطيئة
      this.lastTap = dbl ? null : { t: now, x: dr.x, y: dr.y };
      if (dbl) this.walkTo(p); else { this.app.emit('floorTap', { x: p.x, z: p.z, go: false }); if (!this._dblTold) { this._dblTold = true; this.app.toast('اضغط مرتين متتاليتين على المكان ليمشي الطالب إليه.', 'info'); } }
    }
  }
  walkTo(p) {
    const b = this.app.boy, path = b.nav.path({ x: this.ex.x, z: this.ex.z }, p), end = path[path.length - 1];
    this.walk = null; this.walkPath = path; this.app.emit('floorTap', { x: end.x, z: end.z, go: true });
  }
  tapCabinet(dr) {
    this.ray.setFromCamera(this.ndc(dr.x, dr.y), this.cam);
    const hits = this.ray.intersectObjects(this.cellPicks, false);
    if (hits.length) this.app.takeTool(hits[0].object.userData.tool);
  }
  // تفعيل هدف على الطاولة (نقر أو Enter)
  activate(t, dr) {
    const b = this.app.bench, app = this.app;
    if (!t) {
      // طرف «محمول» ثم نقرة على سطح الطاولة: ضع الطرف هناك (طريقة للفصل دون سحب)
      if (this.armed && dr) {
        const a = this.armed, w = b.wire(a.wire), p = this.benchPoint(dr.x, dr.y, 0);
        if (w && p && Math.abs(p.x) < 0.9 && Math.abs(p.z) < 0.42) {
          const was = w.ends[a.end];
          if (was) { b.detach(a.wire, a.end, p.x, p.z); app.audio.play('unplug'); }
          else { b.moveFree(a.wire, a.end, p.x, p.z); b.commit({ type: 'moveEnd', wire: a.wire }); app.audio.play('place'); }
        }
      }
      this.setArmed(null); b.select(null); return;
    }
    if (t.kind === 'end') {
      if (this.armed && this.armed.wire === t.id && this.armed.end === t.end) { this.setArmed(null); return; }
      b.select(null); this.setArmed({ wire: t.id, end: t.end }); app.audio.play('pick'); return;
    }
    if (t.kind === 'wire') { this.setArmed(null); b.select({ kind: 'wire', id: t.id }); return; }
    if (this.armed) {
      // طريقة «انقر الطرف ثم انقر المنفذ» — مناسبة للسبورة ولوحة المفاتيح
      let term = t.term;
      if (!term) {
        const c = b.comp(t.id); let bd = 1e9; const lp = t.point ? b.root.worldToLocal(t.point.clone()) : null; const tp = new THREE.Vector3();
        for (const nm of TERMS[c.type]) { b.termPos(c.id, nm, tp); const d = lp ? Math.hypot(tp.x - lp.x, tp.z - lp.z) : 0; if (d < bd) { bd = d; term = nm; } }
      }
      const a = this.armed, w = b.wire(a.wire);
      if (w) {
        const cur = w.ends[a.end];
        if (cur && cur.c === t.id && cur.t === term) { this.setArmed(null); return; }
        if (b.endsOn(t.id, term, a.wire, a.end).length >= 3) { app.toast('هذا المنفذ ممتلئ؛ اختر منفذًا آخر.', 'warn'); return; }
        if (cur) b.detach(a.wire, a.end, null, null, true);
        if (b.attach(a.wire, a.end, t.id, term)) app.audio.play('plug');
      }
      this.setArmed(null); return;
    }
    const c = b.comp(t.id); if (!c) return;
    b.select({ kind: 'comp', id: c.id });
    if (c.type === 'switch' && t.kind === 'comp') { const closed = b.toggleSwitch(c.id); app.audio.play(closed ? 'switchOn' : 'switchOff'); }
  }
  setArmed(a) { this.armed = a; this.app.emit('armed', a); }
  hover(e) {
    const now = performance.now(); if (now - (this._hv || 0) < 60) return; this._hv = now;
    const t = this.pickBench(e.clientX, e.clientY);
    this.dom.style.cursor = !t ? 'grab' : t.kind === 'end' ? 'pointer' : t.kind === 'comp' || t.kind === 'term' ? (this.armed ? 'crosshair' : 'move') : 'pointer';
  }

  // ————— لوحة المفاتيح —————
  focusables() {
    const b = this.app.bench, out = [], v = new THREE.Vector3();
    if (this.armed) {
      for (const c of b.state.comps) for (const t of TERMS[c.type]) { b.termPos(c.id, t, v); out.push({ kind: 'term', id: c.id, term: t, pos: v.clone() }); }
    } else {
      for (const c of b.state.comps) out.push({ kind: 'comp', id: c.id, pos: new THREE.Vector3(c.x, 0.01, c.z), s: b.views.get(c.id).radius * 60 });
      for (const w of b.state.wires) for (let i = 0; i < 2; i++) { const inf = b.endInfo(w, i); out.push({ kind: 'end', id: w.id, end: i, pos: inf.pos.clone() }); }
    }
    return out.sort((p, q) => p.pos.x - q.pos.x || p.pos.z - q.pos.z);
  }
  moveFocus(d) {
    const list = this.focusables(); if (!list.length) { this.focus = null; this.app.bench.setFocusRing(null); return; }
    let i = this.focus ? list.findIndex((f) => f.kind === this.focus.kind && f.id === this.focus.id && f.end === this.focus.end && f.term === this.focus.term) : -1;
    i = (i + d + list.length) % list.length; if (i < 0) i = 0;
    this.focus = list[i]; const p = this.focus.pos.clone(); p.y += 0.004; p.s = this.focus.s || 1.7; this.app.bench.setFocusRing(p);
    this.app.emit('focus', this.focus);
  }
  clearFocus() { this.focus = null; this.app.bench.setFocusRing(null); }
  onKey(e, down) {
    const tg = e.target, tag = tg && tg.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tg && tg.isContentEditable);
    const app = this.app, ui = app.ui;
    if (!down) { this.keys.delete(e.code); return; }
    if (typing) return;
    if (ui && ui.modalOpen) { if (e.code === 'Escape') ui.closeModal(); return; }
    if (this.mode === 'title' || this.mode === 'moving') return;
    const onButton = tag === 'BUTTON' || tag === 'A';
    if (onButton && e.code === 'Escape') { tg.blur(); this.dom.focus({ preventScroll: true }); return; }
    const nav = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'];
    if (nav.includes(e.code) && !e.ctrlKey && !e.metaKey) { this.keys.add(e.code); e.preventDefault(); if (onButton && tg.blur) { tg.blur(); this.dom.focus({ preventScroll: true }); } }
    const b = app.bench;
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? app.redo() : app.undo(); return; }
    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyY') { e.preventDefault(); app.redo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Digit1') app.goStation('board'); else if (e.code === 'Digit2') app.goStation('cabinet'); else if (e.code === 'Digit3') app.goStation('bench');
    else if (e.code === 'KeyF') app.toggleFlow(); else if (e.code === 'KeyN') ui && ui.togglePanel('notebook'); else if (e.code === 'KeyH') ui && ui.togglePanel('mission');
    if (this.mode === 'bench') {
      if (e.code === 'Tab') {
        // عناصر الطاولة محطات تنقّل داخل المشهد؛ بعد آخرها ينتقل Tab طبيعيًا إلى أزرار الواجهة
        if (document.activeElement !== this.dom) return;
        const list = this.focusables(), f = this.focus;
        const i = f ? list.findIndex((x) => x.kind === f.kind && x.id === f.id && x.end === f.end && x.term === f.term) : -1;
        const nx = i + (e.shiftKey ? -1 : 1);
        if (!list.length || ((nx < 0 || nx >= list.length) && !this.armed)) { this.clearFocus(); return; }   // أثناء حمل طرف سلك يدور التنقل بين المنافذ
        e.preventDefault(); this.moveFocus(e.shiftKey ? -1 : 1); return;
      }
      if ((e.code === 'Enter' || e.code === 'Space') && !onButton) {
        e.preventDefault();
        if (this.focus) { const f = this.focus; this.activate(f.kind === 'term' ? { kind: 'term', id: f.id, term: f.term } : f); if (!this.armed && f.kind === 'term') this.clearFocus(); else if (this.armed) this.moveFocus(1); }
        return;
      }
      const sel = b.selection;
      if (e.code === 'KeyR' && sel && sel.kind === 'comp') { b.rotate(sel.id, e.shiftKey ? -45 : 45); app.audio.play('place'); }
      else if ((e.code === 'Delete' || e.code === 'Backspace') && sel) { e.preventDefault(); app.returnSelected(); }
      else if (e.code === 'KeyM') app.recordMeasurement();
      else if (e.code === 'KeyT') this.topView(); else if (e.code === 'Digit0') Object.assign(this.orb, this.defaultOrbit());
      else if (e.code === 'Escape') { if (this.armed) this.setArmed(null); else if (sel) b.select(null); else if (this.focus) this.clearFocus(); else app.goStation('explore'); }
    } else if (this.mode === 'cabinet') {
      const n = this.cellPicks.length;
      const mv = e.code === 'Tab' ? (e.shiftKey ? -1 : 1) : e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : e.code === 'ArrowDown' ? 5 : e.code === 'ArrowUp' ? -5 : 0;
      if (mv) {
        const cur = this.cabKbOn ? this.cabFocus : -1, nx = cur + mv;
        if (e.code === 'Tab') { if (document.activeElement !== this.dom) return; if (nx < 0 || nx >= n) { this.cabKbOn = false; app.emit('cabFocus', -1); return; } }
        e.preventDefault(); this.cabKbOn = true; this.cabFocus = Math.max(0, Math.min(n - 1, cur < 0 ? 0 : nx)); app.emit('cabFocus', this.cabFocus);
        // حرّك الكاميرا أفقيًا نحو الخانة المحددة في الشاشات الطولية
        this.cabPan = this.cellPicks[this.cabFocus].position.z - CAB.z;
      }
      else if ((e.code === 'Enter' || e.code === 'Space') && !onButton) { e.preventDefault(); const c = this.cabKbOn ? this.cellPicks[this.cabFocus] : null; if (c) app.takeTool(c.userData.tool); }
      else if (e.code === 'Escape') app.goStation('explore');
    } else if (this.mode === 'board') { if (e.code === 'Escape') app.goStation('explore'); }
  }
}
