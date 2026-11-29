// الأسلاك المرنة: قابسان (موز 4 مم قابلان للتراكب) وكابل بسُمك وانحناء طبيعيين.
import * as THREE from 'three';
import { M, WIRE_COLORS } from './textures.js';

const R_CABLE = 0.0021;
const geo = {};
const G = (k, f) => geo[k] || (geo[k] = f());
const plugMats = {};
function plugMat(color) {
  return plugMats[color] || (plugMats[color] = new THREE.MeshStandardMaterial({ color: WIRE_COLORS[color], roughness: 0.42 }));
}

function buildPlug(color) {
  const g = new THREE.Group();
  const m = plugMat(color);
  const sleeve = new THREE.Mesh(G('sleeve', () => new THREE.CylinderGeometry(0.0052, 0.006, 0.024, 14)), m); sleeve.position.y = 0.012; sleeve.castShadow = true; g.add(sleeve);
  const top = new THREE.Mesh(G('ptop', () => new THREE.CylinderGeometry(0.004, 0.0046, 0.003, 12)), M.plasticBlack); top.position.y = 0.0255; g.add(top);
  const pin = new THREE.Mesh(G('pin', () => new THREE.CylinderGeometry(0.002, 0.0017, 0.013, 10)), M.steel); pin.position.y = -0.0065; pin.castShadow = true; g.add(pin);
  const boot = new THREE.Mesh(G('boot', () => new THREE.CylinderGeometry(0.0031, 0.0036, 0.012, 10)), m); boot.rotation.z = Math.PI / 2; boot.position.set(0.0095, 0.014, 0); boot.castShadow = true; g.add(boot);
  const pick = new THREE.Mesh(G('ppick', () => new THREE.SphereGeometry(0.021, 10, 8)), M.pick); pick.position.y = 0.012; g.add(pick);
  g.userData.pin = pin; g.userData.pickMesh = pick;
  return g;
}

const _v = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();

export class WireView {
  constructor(wire, parent, index) {
    this.id = wire.id; this.parent = parent; this.color = wire.color; this.bow = (index % 2 ? 1 : -1) * (0.012 + (index % 3) * 0.008);
    this.mat = new THREE.MeshStandardMaterial({ color: WIRE_COLORS[wire.color], roughness: 0.55, emissive: 0xff3a1a, emissiveIntensity: 0 });
    this.tube = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.tube.castShadow = true; this.tube.receiveShadow = true; parent.add(this.tube);
    this.pickTube = new THREE.Mesh(new THREE.BufferGeometry(), M.pick); this.pickTube.userData.pick = { kind: 'wire', id: wire.id }; parent.add(this.pickTube);
    this.plugs = [buildPlug(wire.color), buildPlug(wire.color)];
    this.plugs.forEach((p, i) => { p.userData.pickMesh.userData.pick = { kind: 'end', id: wire.id, end: i }; parent.add(p); });
    this.curve = null; this.arrows = []; this.phase = Math.random();
    this.cablePts = [new THREE.Vector3(), new THREE.Vector3()]; this.cableDirs = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0)];
    this.heat = 0; this.selected = false;
  }
  // ends: [{pos:Vector3 (قاعدة القابس), attached:boolean, lift:number}]
  update(ends, obstacles) {
    const a = ends[0].pos, b = ends[1].pos;
    const dir = _v.subVectors(b, a); dir.y = 0;
    const dist = dir.length();
    if (dist < 1e-4) dir.set(1, 0, 0); else dir.multiplyScalar(1 / dist);
    for (let i = 0; i < 2; i++) {
      const e = ends[i], p = this.plugs[i];
      const d = i === 0 ? dir.clone() : dir.clone().multiplyScalar(-1);
      // انحراف خفيف حسب ترتيب التراكب حتى لا تتطابق الكابلات
      // الكابل يخرج مبتعدًا عن جسم الأداة ثم ينعطف، فلا يخترق النموذج
      if (e.attached && e.out && d.dot(e.out) < 0.35) d.multiplyScalar(0.45).add(e.out).normalize();
      if (e.attached) { const ang = (e.stack || 0) * 0.5 * (i ? -1 : 1) + this.bow * 4; d.applyAxisAngle(_y.set(0, 1, 0), ang); }
      if (e.attached || e.held) {
        _x.copy(d); _y.set(0, 1, 0); _z.crossVectors(_x, _y);
        _m.makeBasis(_x, _y, _z); p.quaternion.setFromRotationMatrix(_m);
        p.position.copy(e.pos);
        p.userData.pin.visible = !e.attached || e.hover;
      } else {
        // طرف حر: القابس مُلقى على الطاولة
        _x.copy(d); _y.set(d.z, 0, -d.x); _z.set(0, 1, 0);
        _m.makeBasis(_x, _y, _z); p.quaternion.setFromRotationMatrix(_m);
        p.position.set(e.pos.x, e.pos.y + 0.0062, e.pos.z).addScaledVector(_y, -0.012);
        p.userData.pin.visible = true;
      }
      p.updateMatrix();
      this.cablePts[i].set(0.0155, 0.014, 0).applyMatrix4(p.matrix);
      this.cableDirs[i].copy(d);
    }
    const p0 = this.cablePts[0], p1 = this.cablePts[1];
    const span = p0.distanceTo(p1), k = Math.min(1, span / 0.16);
    const tableY = Math.min(ends[0].tableY, ends[1].tableY) + R_CABLE + 0.0006;
    const side = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(this.bow * k * (0.6 + span * 1.6));
    const pts = [p0.clone()];
    const q0 = p0.clone().addScaledVector(this.cableDirs[0], 0.028 * k + 0.004); q0.y = Math.max(tableY, p0.y - 0.004 * k); pts.push(q0);
    const r0 = p0.clone().addScaledVector(this.cableDirs[0], 0.075 * k).addScaledVector(side, 0.5); r0.y = tableY + (p0.y - tableY) * 0.22 * (1 - k * 0.6); pts.push(r0);
    const r1 = p1.clone().addScaledVector(this.cableDirs[1], 0.075 * k).addScaledVector(side, 0.5); r1.y = tableY + (p1.y - tableY) * 0.22 * (1 - k * 0.6);
    // نقاط التفاف حول الأدوات التي يعترض جسمها المسار المستقيم على الطاولة
    const way = [];
    if (obstacles && span > 0.1) {
      const sx = r1.x - r0.x, sz = r1.z - r0.z, L2 = sx * sx + sz * sz;
      if (L2 > 1e-5) for (const o of obstacles) {
        const t = ((o.x - r0.x) * sx + (o.z - r0.z) * sz) / L2; if (t < 0.03 || t > 0.97) continue;
        const cx = r0.x + sx * t, cz = r0.z + sz * t; let nx = cx - o.x, nz = cz - o.z; const dd = Math.hypot(nx, nz);
        if (dd > o.r) continue;
        if (dd < 1e-4) { nx = -sz; nz = sx; } const nl = Math.hypot(nx, nz) || 1;
        way.push({ t, v: new THREE.Vector3(o.x + (nx / nl) * (o.r + 0.014), tableY, o.z + (nz / nl) * (o.r + 0.014)) });
      }
      way.sort((a, b) => a.t - b.t);
    }
    if (way.length) for (const wp of way.slice(0, 3)) pts.push(wp.v);
    else { const mid = p0.clone().add(p1).multiplyScalar(0.5).add(side); mid.y = tableY + (1 - k) * Math.max(0, Math.min(p0.y, p1.y) - tableY) * 0.5; pts.push(mid); }
    pts.push(r1);
    const q1 = p1.clone().addScaledVector(this.cableDirs[1], 0.028 * k + 0.004); q1.y = Math.max(tableY, p1.y - 0.004 * k); pts.push(q1);
    pts.push(p1.clone());
    // المنحنى الناعم قد يهبط تحت سطح الطاولة في المسافات الطويلة؛ نعيد أخذ عيناته ونثبّتها فوق السطح
    const dense = new THREE.CatmullRomCurve3(pts, false, 'centripetal').getPoints(Math.max(24, Math.min(72, Math.round(span * 90) + 20)));
    for (const q of dense) if (q.y < tableY) q.y = tableY;
    this.curve = new THREE.CatmullRomCurve3(dense, false, 'centripetal');
    this.tube.geometry.dispose(); this.pickTube.geometry.dispose();
    this.tube.geometry = new THREE.TubeGeometry(this.curve, Math.max(40, dense.length), R_CABLE, 8, false);
    this.pickTube.geometry = new THREE.TubeGeometry(this.curve, 16, 0.011, 5, false);
  }
  setSelected(s) { this.selected = s; }
  // طبقة مسار التيار (تمثيل توضيحي): أسهم تتحرك باتجاه التيار الاصطلاحي
  tickFlow(current, show, dt, reduced) {
    const active = show && Math.abs(current) > 0.002 && this.curve;
    if (!active) { for (const a of this.arrows) a.visible = false; return; }
    if (!this.arrows.length) {
      for (let i = 0; i < 5; i++) {
        const c = new THREE.Mesh(G('arrow', () => { const g = new THREE.ConeGeometry(0.0052, 0.014, 10); g.rotateX(Math.PI / 2); return g; }), flowMat());
        c.renderOrder = 8; this.parent.add(c); this.arrows.push(c);
      }
    }
    const sp = reduced ? 0 : Math.sign(current) * Math.min(0.9, 0.12 + Math.abs(current) * 0.9);
    this.phase = (this.phase + sp * dt + 1) % 1;
    const n = this.arrows.length;
    for (let i = 0; i < n; i++) {
      const t = (this.phase + i / n) % 1, a = this.arrows[i];
      this.curve.getPointAt(Math.min(0.999, Math.max(0.001, t)), a.position); a.position.y += 0.0052;
      this.curve.getTangentAt(Math.min(0.999, Math.max(0.001, t)), _v); if (current < 0) _v.multiplyScalar(-1);
      a.lookAt(_z.copy(a.position).add(_v)); a.visible = t > 0.04 && t < 0.96;
    }
  }
  tick(dt, inShort) {
    this.heat += ((inShort ? 1 : 0) - this.heat) * Math.min(1, dt * 6);
    this.mat.emissive.setHex(this.selected && this.heat < 0.05 ? 0xffffff : 0xff3a1a);
    this.mat.emissiveIntensity = this.heat > 0.05 ? this.heat * (1.6 + Math.sin(performance.now() / 60) * 0.5) : this.selected ? 0.1 : 0;
  }
  dispose() {
    this.parent.remove(this.tube, this.pickTube, ...this.plugs, ...this.arrows);
    this.tube.geometry.dispose(); this.pickTube.geometry.dispose(); this.mat.dispose();
  }
}
let _flowMat = null;
function flowMat() { return _flowMat || (_flowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.9, 2.4), transparent: true, opacity: 0.95, depthTest: false })); }
