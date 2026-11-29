// الطالب الظاهر في المعمل: تحميل النموذج، المشي الطبيعي بين المحطات، والعمل بيديه على الطاولة.
// النموذج: Microsoft Rocketbox (رخصة MIT) — الجسم العلوي واليدان والوجه من النموذج الأصلي بأوزانه، وأضيف إليه الثوب والغترة والعقال
// وذيل البالطو وتفاصيله (انظر docs/ATTRIBUTION.md و tools/boy/).
// الحركة: المشي والوقوف و«العمل على طاولة» مأخوذة من تسجيل حركة حقيقي؛ فوقها تصحيح حسابي يضع اليدين في مواضعهما الدقيقة.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BENCH, CAB } from '../gfx/room.js';
import { Nav } from './nav.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const angDiff = (a, b) => { let d = (b - a) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; return d; };
const UP = new THREE.Vector3(0, 1, 0);
const VMAX = 1.45, TURN = 5.5;
const STAND_Z = BENCH.z - BENCH.d / 2 - 0.215, NAV_Z = BENCH.z - BENCH.d / 2 - 0.33;   // يقف خلف الطاولة مواجهًا الكاميرا
const DOOR = { x: 2.2, z: 3.0 };
const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), q1 = Q(), q2 = Q(), q3 = Q(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();

export class Boy {
  constructor(app) {
    this.app = app; this.ready = false; this.failed = false; this.want = false;
    this.root = new THREE.Group(); this.root.visible = false; app.scene.add(this.root);
    this.pos = V().set(DOOR.x, 0, DOOR.z); this.yaw = Math.PI; this.speed = 0; this.path = null; this.pathEnd = null; this.arrivedAt = null; this.station = 'title';
    this.walkW = 0; this.workW = 0; this.midW = 0; this.reachW = 0; this.benchW = 0; this.hand = 'R'; this.handPos = V(); this.grip = 0; this.touch = null; this.carry = null; this.lean = 0; this.twist = 0; this.benchX = 0;
    this.hs = { L: { p: V(), v: V(), init: false, lp: V() }, R: { p: V(), v: V(), init: false, lp: V() } };   // حالة نابض كل يد
    this.blink = 0; this.blinkIn = 2 + Math.random() * 2; this.gaze = { x: 0, y: 0, tx: 0, ty: 0, t: 1 };
    this.nav = new Nav(app.room.colliders);
    app.on('mode', (m) => this.onMode(m)); app.on('session', () => this.enter()); app.on('action', (a) => this.onAction(a));
    app.on('tray', (t) => { if (t && t.added) this.onTake(t.added); });
    // علامة الوجهة على الأرض عند الضغط
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.17, 40), new THREE.MeshBasicMaterial({ color: 0x8a1538, transparent: true, opacity: 0, depthWrite: false })); this.mark.rotation.x = -Math.PI / 2; this.mark.position.y = 0.012; this.mark.visible = false; app.scene.add(this.mark);
    app.on('floorTap', (p) => { this.mark.position.x = p.x; this.mark.position.z = p.z; this.markT = p.go ? 2.2 : 0.7; this.markGo = p.go; });
  }
  get active() { return this.ready && this.root.visible; }
  get arrived() { return this.arrivedAt === this.station; }

  // ————— التحميل (ملف بيانات يُحمَّل عند الطلب؛ يعمل أيضًا من file://) —————
  setShown(on) {
    this.want = !!on;
    if (!on) { this.root.visible = false; this.cancelCarry(); this.app.emit('boy'); return; }
    if (this.ready) { this.root.visible = this.station !== 'title'; if (this.root.visible) this.enter(); this.app.emit('boy'); return; }
    this.load().then(() => { if (this.want && this.station !== 'title') { this.enter(); } this.app.emit('boy'); },
      () => { this.failed = true; this.want = false; this.app.toast('تعذّر تحميل نموذج الطالب؛ يستمر المعمل بدونه.', 'warn'); this.app.emit('boy'); });
  }
  load() {
    if (this.loading) return this.loading;
    this.loading = new Promise((res, rej) => {
      const go = () => this.build(window.__LAB_BOY).then(res, rej);
      if (window.__LAB_BOY) return go();
      const s = document.createElement('script'); s.src = window.LAB_BOY_URL || 'assets/boy-data.js'; s.onload = () => (window.__LAB_BOY ? go() : rej(new Error('boy data'))); s.onerror = () => rej(new Error('boy data')); document.head.appendChild(s);
    });
    return this.loading;
  }
  async build(d) {
    const bin = Uint8Array.from(atob(d.glb), (c) => c.charCodeAt(0)).buffer;
    const gltf = await new Promise((res, rej) => new GLTFLoader().parse(bin, '', res, rej));
    const tex = (uri, srgb) => new Promise((res, rej) => { const img = new Image(); img.onload = () => { const t = new THREE.Texture(img); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; res(t); }; img.onerror = rej; img.src = uri; });
    const [head, headN, headR, body, bodyN, coat] = await Promise.all([tex(d.tex.head, true), tex(d.tex.headN, false), tex(d.tex.headR, false), tex(d.tex.body, true), tex(d.tex.bodyN, false), tex(d.tex.coat, true)]);
    const fabricN = this.fabricNormal();
    const cloth = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.88, side: THREE.DoubleSide, normalMap: fabricN, normalScale: new THREE.Vector2(0.55, 0.55) }, o));
    const mats = {
      // بشرة: خشونة من خريطة اللمعان الأصلية + لمعة ناعمة عند الحواف (زغب البشرة) بدل مظهر البلاستيك
      head: new THREE.MeshPhysicalMaterial({ map: head, normalMap: headN, roughnessMap: headR, roughness: 1, color: 0xf9e8da, specularIntensity: 0.55, sheen: 0.35, sheenRoughness: 0.55, sheenColor: new THREE.Color(0.9, 0.55, 0.45) }),
      eyes: new THREE.MeshPhysicalMaterial({ map: head, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6, color: 0xffffff }),
      body: new THREE.MeshStandardMaterial({ map: body, normalMap: bodyN, roughness: 0.82 }),
      thobe: cloth({ color: 0xedeae1 }),
      coat_tail: cloth({ map: coat, color: 0xffffff, roughness: 0.84 }),
      coat_trim: new THREE.MeshStandardMaterial({ color: 0xf6f6f4, roughness: 0.82, vertexColors: true, side: THREE.DoubleSide }),
      thobe_front: new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.9, vertexColors: true, side: THREE.DoubleSide }),
      ghutra: cloth({ color: 0xf3f3f0, roughness: 0.95 }),
      agal: new THREE.MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.82 }),
    };
    fabricN.repeat.set(1, 1);
    const model = gltf.scene; model.scale.setScalar(d.scale || 0.0105);
    this.b = {}; this.rest = [];
    model.traverse((o) => {
      if (o.isMesh) { o.material = mats[o.name] || o.material; o.frustumCulled = false; o.castShadow = o.name !== 'eyes' && o.name !== 'coat_trim' && o.name !== 'thobe_front'; o.receiveShadow = true; }
      if (o.isBone) { this.b[o.name.replace('Bip02_', '')] = o; this.rest.push([o, o.quaternion.clone(), o.position.clone()]); }
    });
    this.root.add(model); this.model = model; this.meshCount = 0; model.traverse((o) => { if (o.isMesh) this.meshCount++; });
    this.mixer = new THREE.AnimationMixer(model); this.act = {};
    for (const c of gltf.animations) { const a = this.mixer.clipAction(c); if (c.name === 'work' || c.name === 'workmid') a.setLoop(THREE.LoopPingPong, Infinity); a.play(); a.setEffectiveWeight(c.name === 'idle' ? 1 : 0); this.act[c.name] = a; }
    this.walkSpeed = ((d.speeds && d.speeds.walk) || 110.8) * (d.scale || 0.0105);
    this.ready = true;
  }
  // خريطة نسيج قماش دقيقة (طيّات رأسية ناعمة + حبيبات) تُولَّد مرة واحدة
  fabricNormal() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), h = new Float32Array(S * S);
    const waves = Array.from({ length: 7 }, () => [1 + Math.floor(Math.random() * 6), Math.random() * 6.28, 0.5 + Math.random()]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (const [f, ph, a] of waves) v += a * Math.sin((x / S) * 6.283 * f + ph + Math.sin((y / S) * 6.283) * 0.6); h[y * S + x] = v * 0.55 + (Math.random() - 0.5) * 0.5; }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)], dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x], i = (y * S + x) * 4; const n = new THREE.Vector3(-dx * 0.5, -dy * 0.5, 1).normalize(); im.data[i] = (n.x * 0.5 + 0.5) * 255; im.data[i + 1] = (n.y * 0.5 + 0.5) * 255; im.data[i + 2] = (n.z * 0.5 + 0.5) * 255; im.data[i + 3] = 255; }
    g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }

  // ————— أحداث المعمل —————
  onMode(m) {
    const st = m.mode === 'moving' ? m.to : m.mode;
    if (st !== this.station) { this.station = st; this.path = null; this.touch = null; this.cancelCarry(); }
    if (st === 'title') this.root.visible = false; else if (this.want && this.ready) this.root.visible = true;
  }
  enter() {   // يدخل من الباب ثم يمشي إلى المحطة الحالية
    if (!this.ready || !this.want) return;
    this.pos.set(DOOR.x, 0, DOOR.z); this.yaw = Math.PI; this.speed = 0; this.path = null; this.arrivedAt = null; this.benchX = 0; this.reachW = 0; this.benchW = 0; this.workW = 0; this.lean = 0; this.twist = 0; this.touch = null; this.cancelCarry();
    this.hs.L.init = this.hs.R.init = false; this.root.visible = true;
  }
  cancelCarry() { if (this.carry) { const b = this.app.bench, c = b.comp(this.carry.id), v = b.views.get(this.carry.id); if (c && v) b.place(c); this.carry = null; } }
  atBench() { return this.active && this.station === 'bench' && this.arrived && this.app.controls.mode === 'bench'; }
  compTop(id, out) { const b = this.app.bench, v = b.views.get(id); b.compWorld(id, out); out.y = BENCH.top + Math.min(v.size[1] * 0.8, 0.062) + 0.022 + v.group.position.y; return out; }
  onAction(a) {
    if (!this.atBench() || !a) return;
    const b = this.app.bench, p = V();
    if (a.type === 'add' && a.tool !== 'wire') {
      const c = b.comp(a.id), v = b.views.get(a.id); if (!c || !v) return;
      if (b.dragComp === a.id || this.app.settings.reduceMotion) { this.touch = { p: this.compTop(a.id, p), t: 0.6, grip: 1 }; return; }
      this.cancelCarry();
      const start = V().set(this.pos.x + (this.hand === 'R' ? -0.14 : 0.14), BENCH.top + 0.16, this.pos.z + 0.34);
      this.carry = { id: a.id, t: 0, dur: 0.75, from: b.root.worldToLocal(start), p: start.clone() };
    } else if (a.type === 'add') { this.touch = { p: b.endWorld(a.id, 0, p).setY(BENCH.top + 0.05), t: 0.6, grip: 0.8 }; }
    else if ((a.type === 'connect' || a.type === 'disconnect') && b.comp(a.comp)) { b.termWorld(a.comp, a.term, p); p.y += 0.04; this.touch = { p, t: 0.6, grip: 0.9 }; }
    else if (['rotate', 'prop', 'state', 'switch', 'replace', 'resetFuse'].includes(a.type) && b.comp(a.id)) this.touch = { p: this.compTop(a.id, p), t: 0.6, grip: a.type === 'rotate' ? 1 : 0.5 };
  }
  onTake(tool) {   // في الخزانة: تمتد اليد نحو الأداة المختارة (تُحاذى على خط نظر الكاميرا)
    if (!this.active || this.station !== 'cabinet' || !this.arrived) return;
    const cell = this.app.controls.cellPicks.find((c) => c.userData.tool === tool); if (!cell) return;
    const cam = this.app.camera.position, sh = this.b[this.hand + '_UpperArm'].getWorldPosition(V()), tp = cell.getWorldPosition(V());
    const dir = tp.clone().sub(cam).normalize(); let best = tp, bd = 1e9;
    for (let s = 0.3; s <= cam.distanceTo(tp); s += 0.03) { const p = cam.clone().addScaledVector(dir, s), d = Math.abs(p.distanceTo(sh) - 0.42); if (d < bd) { bd = d; best = p; } }
    this.touch = { p: best, t: 0.75, grip: 1 };
  }

  // ————— أين يقف في كل محطة —————
  targetFor(st) {
    const c = this.app.controls;
    if (st === 'explore') return { x: c.ex.x, z: c.ex.z, yaw: null, follow: true };
    if (st === 'bench') return { x: BENCH.x + this.benchX, z: NAV_Z, yaw: 0, stand: { x: BENCH.x + this.benchX, z: STAND_Z } };
    if (st === 'cabinet') {
      const p = c.pose('cabinet'), depth = 0.8, lat = Math.max(0.42, Math.tan(c.hfov() / 2) * depth - 0.1);
      const x = Math.min(p.pos.x + depth, CAB.x - 0.59), z = Math.min(p.pos.z + lat, CAB.z + CAB.w / 2 + 0.3);
      return { x, z, yaw: Math.atan2(CAB.x - x, p.pos.z - 0.25 - z), stand: { x, z }, avoid: [{ x: p.pos.x, z: p.pos.z, r: 0.45 }] };
    }
    if (st === 'board') {   // يقف أمام اللوحة إلى يسار الكاميرا يقرأ المهمة (يظهر كتفه ورأسه في طرف المشهد)
      const p = c.pose('board'), lat = Math.max(0.28, Math.min(0.5, Math.tan(c.hfov() / 2) * 1.1 - 0.1)), x = p.pos.x - lat, z = p.pos.z - 1.1;
      return { x, z, yaw: Math.atan2(p.look.x + 0.3 - x, p.look.z - z), avoid: [{ x: p.pos.x, z: p.pos.z, r: 0.5 }] };
    }
    return null;
  }
  turn(to, dt, rate = TURN) { const d = angDiff(this.yaw, to); this.yaw += clamp(d, -rate * dt, rate * dt); return d; }
  move(dt) {
    const g = this.targetFor(this.station); if (!g) return;
    const dx = g.x - this.pos.x, dz = g.z - this.pos.z, d = Math.hypot(dx, dz);
    if (this.app.settings.reduceMotion) {   // بلا تحريك: ينتقل فورًا
      const s = g.stand || g; if (g.follow && d > 1e-3) this.yaw = Math.atan2(dx, dz);
      this.pos.x = s.x; this.pos.z = s.z; if (g.yaw != null) this.yaw = g.yaw; this.speed = 0; this.path = null; this.arrivedAt = this.station; return;
    }
    if (g.follow && !this.path && d < 0.22) {   // الاستكشاف: يتبع موضع التحكم مباشرة
      this.pos.x = g.x; this.pos.z = g.z; this.arrivedAt = this.station;
      const v = d / Math.max(dt, 1e-3); this.speed += (Math.min(v, 2.2) - this.speed) * Math.min(1, dt * 12);
      if (d > 1e-4 && v > 0.15) this.turn(Math.atan2(dx, dz), dt, 9);
      return;
    }
    if (this.arrived && g.stand) {   // واقف في محطته: ينزلق جانبيًا ليحاذي موضع العمل
      const s = g.stand, mx = clamp(s.x - this.pos.x, -0.7 * dt, 0.7 * dt), mz = clamp(s.z - this.pos.z, -0.7 * dt, 0.7 * dt);
      this.pos.x += mx; this.pos.z += mz; this.turn(g.yaw, dt, 4); this.speed += (0 - this.speed) * Math.min(1, dt * 10); return;
    }
    if (this.arrived && !this.path && d < 0.06) { if (g.yaw != null) this.turn(g.yaw, dt, 4); this.speed += (0 - this.speed) * Math.min(1, dt * 10); return; }
    if (!this.path || Math.hypot(this.pathEnd.x - g.x, this.pathEnd.z - g.z) > 0.25) { this.path = this.nav.path({ x: this.pos.x, z: this.pos.z }, g, g.avoid); this.pathEnd = { x: g.x, z: g.z }; this.arrivedAt = null; }
    const wp = this.path[0], wx = wp.x - this.pos.x, wz = wp.z - this.pos.z, dw = Math.hypot(wx, wz), last = this.path.length === 1;
    const diff = dw > 0.02 ? this.turn(Math.atan2(wx, wz), dt) : 0;
    const align = clamp(1.3 - Math.abs(diff) / 0.9, 0.1, 1), vmax = last ? Math.min(VMAX, Math.sqrt(2 * 2.4 * dw) + 0.18) : VMAX;
    this.speed += clamp(vmax * align - this.speed, -7 * dt, 3.2 * dt);
    const step = Math.min(dw, this.speed * dt); if (dw > 1e-4) { this.pos.x += (wx / dw) * step; this.pos.z += (wz / dw) * step; }
    if (dw - step < 0.045) { this.path.shift(); if (!this.path.length) { this.path = null; this.arrivedAt = this.station; } }
  }

  // ————— هدف اليد العاملة —————
  target() {
    const app = this.app, b = app.bench, c = app.controls;
    if (this.atBench()) {
      if (this.carry) return { p: this.carry.p, grip: 1 };
      if (b.dragComp && b.views.get(b.dragComp)) return { p: this.compTop(b.dragComp, t5), grip: 1 };
      const h = b.held || c.armed;
      if (h && b.wire(h.wire)) { b.endWorld(h.wire, h.end, t5); t5.y += 0.035; return { p: t5, grip: 1 }; }
    }
    if (this.touch) return { p: this.touch.p, grip: this.touch.grip };
    return null;
  }
  // تطبيق دوران في إحداثيات العالم على عظمة (مع وزن)
  applyWorld(bone, q, w = 1) {
    bone.parent.getWorldQuaternion(q2); q3.copy(q2).invert().multiply(q).multiply(q2).multiply(bone.quaternion);
    if (w >= 0.999) bone.quaternion.copy(q3); else bone.quaternion.slerp(q3, w);
    bone.updateWorldMatrix(false, true);
  }
  handFrame(S, f, nb) {
    const c = this.b[S + '_Hand'].getWorldPosition(t1);
    this.b[S + '_Finger2'].getWorldPosition(f).sub(c).normalize(); this.b[S + '_Finger0'].getWorldPosition(t2).sub(c).normalize();
    nb.crossVectors(f, t2).multiplyScalar(S === 'R' ? 1 : -1).normalize(); return c;
  }
  // نابض مخمَّد: اليد تلحق هدفها بتسارع وتباطؤ طبيعيين وترتفع قليلًا في منتصف الانتقال
  spring(S, target, dt, w0, snap) {
    const h = this.hs[S]; if (!h.init || snap) { h.p.copy(target); h.v.set(0, 0, 0); h.init = true; return h.p; }
    const sub = Math.max(1, Math.ceil(dt / 0.012)), sdt = dt / sub, dist = h.p.distanceTo(target), arc = Math.min(0.07, dist * 0.3);
    t1.copy(target); t1.y += arc;
    for (let i = 0; i < sub; i++) { t2.copy(t1).sub(h.p).multiplyScalar(w0 * w0).addScaledVector(h.v, -2 * w0); h.v.addScaledVector(t2, sdt); h.p.addScaledVector(h.v, sdt); }
    return h.p;
  }
  // حلّ الذراع (عضد وساعد) نحو موضع الرسغ مع الحفاظ على اتجاه انثناء المرفق كما في الحركة المسجّلة
  solveArm(S, wrist, w, fwd, outL) {
    const A = this.b[S + '_UpperArm'], B = this.b[S + '_Forearm'], C = this.b[S + '_Hand'];
    const a = A.getWorldPosition(V()), b0 = B.getWorldPosition(V()), c0 = C.getWorldPosition(V());
    const lab = a.distanceTo(b0), lcb = b0.distanceTo(c0), dv = V().copy(wrist).sub(a), dist = clamp(dv.length(), 0.08, (lab + lcb) * 0.985), dn = dv.normalize();
    const x = (lab * lab - lcb * lcb + dist * dist) / (2 * dist), r = Math.sqrt(Math.max(0, lab * lab - x * x));
    // اتجاه المرفق: من الوضعية المسجّلة، ممزوجًا بميل طبيعي للأسفل والخارج
    const mid = V().copy(a).add(c0).multiplyScalar(0.5), cur = V().copy(b0).sub(mid);
    const nat = V().copy(UP).multiplyScalar(-0.8).addScaledVector(outL, S === 'L' ? 0.6 : -0.6).addScaledVector(fwd, -0.25).normalize();
    const hint = cur.lengthSq() > 1e-5 ? cur.normalize().multiplyScalar(0.45).add(nat) : nat; hint.addScaledVector(dn, -hint.dot(dn)); if (hint.lengthSq() < 1e-6) hint.copy(nat).addScaledVector(dn, -nat.dot(dn)); hint.normalize();
    const e = V().copy(a).addScaledVector(dn, x).addScaledVector(hint, r), tw = V().copy(a).addScaledVector(dn, dist);
    this.applyWorld(A, q1.setFromUnitVectors(t1.copy(b0).sub(a).normalize(), t2.copy(e).sub(a).normalize()), w);
    B.getWorldPosition(b0); C.getWorldPosition(c0);
    this.applyWorld(B, q1.setFromUnitVectors(t1.copy(c0).sub(b0).normalize(), t2.copy(tw).sub(b0).normalize()), w);
    return a;
  }
  // اتجاه الكف وانثناء الأصابع: pitch ميل الأصابع لأسفل، flat=1 كف مبسوط على السطح
  poseHand(S, hdir, w, pitch, roll, curl) {
    const C = this.b[S + '_Hand'], f = V(), nb = V(); this.handFrame(S, f, nb);
    const fd = V().copy(hdir).multiplyScalar(Math.cos(pitch)).addScaledVector(UP, -Math.sin(pitch)), nd = V().copy(UP).addScaledVector(fd, -UP.dot(fd)).normalize();
    nd.applyAxisAngle(fd, S === 'R' ? -roll : roll);
    m1.makeBasis(f, nb, t1.crossVectors(f, nb)); m2.makeBasis(fd, nd, t2.crossVectors(fd, nd));
    q1.setFromRotationMatrix(m2).multiply(q3.setFromRotationMatrix(m1).invert()); this.applyWorld(C, q1.clone(), w);
    if (curl > 0.02) {
      this.handFrame(S, f, nb); const k = V().crossVectors(nb, f).normalize();
      for (let i = 1; i <= 4; i++) [0.4, 0.5, 0.36].forEach((phi, j) => { const bn = this.b[S + '_Finger' + i + (j ? j : '')]; if (bn) this.applyWorld(bn, q1.setFromAxisAngle(k, phi * curl * (1 + (i - 2.5) * 0.08))); });
      const th = this.b[S + '_Finger0']; if (th) this.applyWorld(th, q1.setFromAxisAngle(f, (S === 'R' ? -1 : 1) * 0.3 * curl));
    }
  }
  layers(dt) {
    const snap = this.app.settings.reduceMotion, tg = this.target(), w0 = tg ? 1 : 0;
    const fwd = t3.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), outL = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const onBench = this.station === 'bench' && this.arrived;
    this.benchW = snap ? (onBench ? 1 : 0) : this.benchW + ((onBench ? 1 : 0) - this.benchW) * Math.min(1, dt * 3.5);
    if (tg) { if (this.reachW < 0.04 || snap) this.handPos.copy(tg.p); else this.handPos.lerp(tg.p, Math.min(1, dt * 18)); this.gripT = tg.grip; }
    this.reachW = snap ? w0 : this.reachW + (w0 - this.reachW) * Math.min(1, dt * (w0 ? 6 : 4));
    this.grip += (((tg && this.gripT) || 0) - this.grip) * Math.min(1, dt * 9);
    const rel = V().copy(this.handPos).sub(this.pos), lx = rel.dot(outL), fz = rel.dot(fwd);
    if (tg) {
      if (this.reachW < 0.12) this.hand = lx > 0.1 ? 'L' : 'R'; else if ((this.hand === 'R' && lx > 0.26) || (this.hand === 'L' && lx < -0.26)) { this.hand = this.hand === 'R' ? 'L' : 'R'; }
      if (this.station === 'bench') { const want = clamp(tg.p.x - BENCH.x + (this.hand === 'R' ? 0.13 : -0.13), -0.78, 0.78); if (Math.abs(want - this.benchX) > 0.2) this.benchX = want; }
    }
    const w = this.reachW, bw = this.benchW; if (w < 0.003 && bw < 0.003 && Math.abs(this.lean) < 0.003) return;
    this.model.updateWorldMatrix(true, true);
    const S = this.hand, O = S === 'R' ? 'L' : 'R';
    // 1) الجذع: يميل بقدر ما يلزم لتبقى الذراع منثنية قليلًا لا مشدودة، ويلتف ليقدّم كتف اليد العاملة
    let leanT = 0, twistT = 0;
    if (w > 0.003) {
      const A = this.b[S + '_UpperArm'], a = A.getWorldPosition(V()), hip = this.b.Spine.getWorldPosition(V()), ax0 = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const L = A.getWorldPosition(t1).distanceTo(this.b[S + '_Forearm'].getWorldPosition(t2)) + t2.distanceTo(this.b[S + '_Hand'].getWorldPosition(t4));
      const wr = V().copy(this.handPos).addScaledVector(UP, 0.035), off = V().copy(a).sub(hip);
      // الوضعية المسجّلة مائلة أصلًا؛ نبحث عن أصغر ميل إضافي يجعل المسافة ≤ 88% من طول الذراع (فتبقى منثنية لا مشدودة)
      let best = 0.62; for (let th = 0; th <= 0.63; th += 0.03) { t4.copy(off).applyAxisAngle(ax0, th).add(hip); if (t4.distanceTo(wr) <= L * 0.9) { best = th; break; } }
      leanT = best * w; twistT = (S === 'R' ? 1 : -1) * 0.24 * clamp((fz - 0.28) / 0.3, 0, 1) * w;
    }
    this.lean += (leanT - this.lean) * (snap ? 1 : Math.min(1, dt * 6)); this.twist += (twistT - this.twist) * (snap ? 1 : Math.min(1, dt * 6));
    const ax = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    if (Math.abs(this.lean) > 0.003) for (const [n, k] of [['Spine', 0.4], ['Spine1', 0.35], ['Spine2', 0.25]]) this.applyWorld(this.b[n], q1.setFromAxisAngle(ax, this.lean * k));
    if (Math.abs(this.twist) > 0.003) for (const [n, k] of [['Spine1', 0.45], ['Spine2', 0.55]]) this.applyWorld(this.b[n], q1.setFromAxisAngle(UP, this.twist * k));
    // 2) الرأس يتابع موضع العمل
    if (w > 0.003) {
      const hp = this.b.Head.getWorldPosition(t1), cf = t2.set(0, 0, 1).applyQuaternion(this.b.Head.getWorldQuaternion(q3)).normalize();
      // اتجاه وجه العظمة غير معروف مسبقًا؛ نقدّره من اتجاه الجسم بعد الميل
      cf.copy(fwd).multiplyScalar(Math.cos(this.lean + 0.25 * this.workW)).addScaledVector(UP, -Math.sin(this.lean + 0.25 * this.workW));
      const dir = t4.copy(this.handPos).sub(hp).normalize();
      q1.setFromUnitVectors(cf, dir); const ang = 2 * Math.acos(Math.min(1, Math.abs(q1.w))); if (ang > 0.6) q1.slerp(Q(), 1 - 0.6 / ang);
      this.applyWorld(this.b.Head, q1, w * 0.45);
    }
    // 3) اليدان: العاملة إلى الأداة، والأخرى تستند إلى حافة الطاولة (في محطة الطاولة)
    const restOf = (side) => V().copy(this.pos).addScaledVector(outL, side === 'L' ? 0.2 : -0.2).addScaledVector(fwd, 0.3).setY(BENCH.top + 0.038);
    for (const side of [S, O]) {
      const active = side === S && w > 0.003, wt = side === S ? Math.max(w, bw) : bw; if (wt < 0.003) { this.hs[side].init = false; continue; }
      const A = this.b[side + '_UpperArm'], sh = A.getWorldPosition(V());
      // حركة اليد الدقيقة من التسجيل تبقى كارتعاشة حياة خفيفة فوق موضع الاستناد
      const C = this.b[side + '_Hand'], mc = C.getWorldPosition(V()), h = this.hs[side]; if (!h.init) h.lp.copy(mc); h.lp.lerp(mc, Math.min(1, dt * 0.7));
      let goal;
      if (active) { const hd = V().copy(this.handPos).sub(sh).setY(0).normalize(); goal = V().copy(this.handPos).addScaledVector(hd, -0.07).addScaledVector(UP, 0.03); if (bw > 0.5 && w < 1) goal.lerp(restOf(side), 1 - ease(w)); }
      else goal = restOf(side).add(t5.copy(mc).sub(h.lp).multiplyScalar(0.3).setY(0));
      const p = this.spring(side, goal, dt, active ? 11 : 8, snap);
      const hdir = V().copy(p).sub(sh).setY(0).normalize();
      this.solveArm(side, p, wt, fwd, outL);
      const k = active ? w : 0;   // 0 = مبسوطة على السطح، 1 = قابضة على الأداة
      this.poseHand(side, hdir.lerp(fwd, 0.35).normalize(), wt * 0.9, lerp(0.1, 0.5, k), lerp(0.08, 0.28, k), lerp(0.22, this.grip, k) * wt);
    }
  }
  // رمش وحركات عين صغيرة
  face(dt) {
    this.blinkIn -= dt; if (this.blinkIn <= 0) { this.blink = 0.001; this.blinkIn = 2.2 + Math.random() * 3.6; }
    let k = 0; if (this.blink > 0) { this.blink += dt; const t = this.blink / 0.16; k = t < 0.5 ? t * 2 : Math.max(0, 2 - t * 2); if (t >= 1) this.blink = 0; }
    for (const [o, , p] of this.restLids || (this.restLids = this.rest.filter(([o]) => /EyeBlink/.test(o.name)))) { const top = /Top/.test(o.name); o.position.x = p.x + (top ? -0.8 : 0.14) * k; }
    const g = this.gaze; g.t -= dt; if (g.t <= 0) { g.t = 0.6 + Math.random() * 2.2; g.tx = (Math.random() - 0.5) * 0.16; g.ty = (Math.random() - 0.5) * 0.08; }
    g.x += (g.tx - g.x) * Math.min(1, dt * 18); g.y += (g.ty - g.y) * Math.min(1, dt * 18);
    for (const n of ['LEye', 'REye']) { const e = this.b[n]; if (e) { e.rotateX(g.x); e.rotateZ(g.y); } }
  }

  update(dt) {
    if (!this.ready || !this.root.visible) return;
    this.move(dt);
    this.root.position.set(this.pos.x, 0, this.pos.z); this.root.rotation.y = this.yaw;
    const moving = this.speed > 0.1, rm = this.app.settings.reduceMotion, k = (v, tgt, r) => (rm ? tgt : v + (tgt - v) * Math.min(1, dt * r));
    this.walkW = k(this.walkW, moving ? 1 : 0, 8);
    // وضعية «العمل على الطاولة» المسجّلة: خفيفة عند الوقوف أمام الطاولة وكاملة عند مدّ اليد؛ ووضعية العمل بمستوى الصدر عند الخزانة
    const onBench = this.station === 'bench' && this.arrived, atCab = this.station === 'cabinet' && this.arrived;
    this.workW = k(this.workW, onBench ? 0.3 + 0.15 * this.reachW : 0, 3.5);   // الطاولة المسجّلة أخفض من طاولتنا، فلا تؤخذ الانحناءة كاملة this.midW = k(this.midW, atCab && this.touch ? 1 : 0, 6);
    const still = 1 - this.walkW, wk = this.workW * still, md = this.midW * still * (1 - this.workW);
    if (this.act.work) this.act.work.setEffectiveWeight(wk); if (this.act.workmid) this.act.workmid.setEffectiveWeight(md);
    this.act.walk.setEffectiveWeight(this.walkW); this.act.idle.setEffectiveWeight(Math.max(0, still - wk - md));
    this.act.walk.timeScale = clamp(this.speed / this.walkSpeed, 0.55, 1.7);
    for (const [o, q, p] of this.rest) { o.quaternion.copy(q); o.position.copy(p); }
    this.mixer.update(dt);
    // حمل الأداة الجديدة من يده إلى موضعها على الطاولة
    if (this.touch) { this.touch.t -= dt; if (this.touch.t <= 0) this.touch = null; }
    if (this.carry) {
      const kc = this.carry, b = this.app.bench, c = b.comp(kc.id), v = b.views.get(kc.id);
      if (!c || !v || b.dragComp === kc.id || !this.atBench()) { this.cancelCarry(); }
      else {
        kc.t += dt / kc.dur; const e = ease(Math.min(1, kc.t));
        v.group.position.set(lerp(kc.from.x, c.x, e), kc.from.y * (1 - e) + Math.sin(e * Math.PI) * 0.03, lerp(kc.from.z, c.z, e));
        v.group.getWorldPosition(kc.p); kc.p.y += Math.min(v.size[1] * 0.8, 0.062) + 0.022;
        if (kc.t >= 1) { b.place(c); this.touch = { p: kc.p.clone(), t: 0.3, grip: 1 }; this.carry = null; }
      }
    }
    this.layers(dt); this.face(dt);
    if (this.markT > 0) { this.markT -= dt; const c = this.app.controls, near = this.markGo && Math.hypot(c.ex.x - this.mark.position.x, c.ex.z - this.mark.position.z) < 0.25; if (near) this.markT = Math.min(this.markT, 0.25); this.mark.visible = this.markT > 0; this.mark.material.opacity = Math.min(1, this.markT * 4) * (this.markGo ? 0.9 : 0.5); const s = 1 + (this.markGo ? Math.sin(this.markT * 9) * 0.08 : 0); this.mark.scale.set(s, s, s); }
  }
}
