// نماذج الأدوات الكهربائية — هندسة إجرائية بمقاييس حقيقية (بالمتر).
// كل نموذج يعيد: group، مواضع المنافذ terms، نصف قطر الأثر radius، ودالتي sync و tick.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, canvasTex, drawText, textTex, FONT } from './textures.js';
import { BULBS, MATERIALS, K, sourceEmf, fmtA, fmtV } from '../engine/circuit.js';

export const TOOL_INFO = {
  battery: { name: 'حامل بطاريات', plural: 'بطاريات' },
  supply: { name: 'مصدر تيار مستمر', plural: 'مصدر تيار مستمر' },
  bulb3: { name: 'مصباح 3 فولت', plural: 'مصابيح 3 فولت', type: 'bulb', props: { rated: 3 } },
  bulb6: { name: 'مصباح 6 فولت', plural: 'مصابيح 6 فولت', type: 'bulb', props: { rated: 6 } },
  switch: { name: 'مفتاح كهربائي', plural: 'مفاتيح' },
  resistor: { name: 'مقاومة', plural: 'مقاومات' },
  ammeter: { name: 'أميتر', plural: 'أميتر' },
  voltmeter: { name: 'فولتميتر', plural: 'فولتميتر' },
  sample: { name: 'حامل عينات المواد', plural: 'عينات المواد' },
  wire: { name: 'سلك توصيل', plural: 'أسلاك توصيل' },
};
export const TOOL_ORDER = ['battery', 'supply', 'bulb3', 'bulb6', 'switch', 'resistor', 'ammeter', 'voltmeter', 'sample', 'wire'];
export function toolOf(comp) { return comp.type === 'bulb' ? (comp.props.rated === 6 ? 'bulb6' : 'bulb3') : comp.type; }
export function defaultProps(tool) {
  switch (tool) {
    case 'battery': return { cells: 2 };
    case 'supply': return { volts: 3 };
    case 'bulb3': return { rated: 3 };
    case 'bulb6': return { rated: 6 };
    case 'resistor': return { ohms: 10 };
    case 'sample': return { material: 'copper' };
    default: return {};
  }
}
export function defaultState(type) {
  switch (type) {
    case 'switch': return { closed: false };
    case 'battery': case 'supply': return { tripped: false };
    case 'bulb': return { blown: false, removed: false };
    default: return {};
  }
}

const BH = 0.012;            // سُمك القاعدة
export const POST_H = 0.023; // ارتفاع المنفذ فوق سطحه
const geo = {};
function G(key, make) { return geo[key] || (geo[key] = make()); }

function mk(geometry, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
}
const rbox = (w, h, d, mat, x, y, z, r = 0.003) => mk(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, h / 2 - 1e-4, w / 2 - 1e-4, d / 2 - 1e-4)), mat, x, y, z);
const box = (w, h, d, mat, x, y, z) => mk(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const cylY = (r1, r2, h, mat, x, y, z, seg = 20) => mk(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z);
const cylX = (r, L, mat, x, y, z, seg = 16) => { const m = mk(new THREE.CylinderGeometry(r, r, L, seg), mat, x, y, z); m.rotation.z = Math.PI / 2; return m; };
const cylZ = (r, L, mat, x, y, z, seg = 16) => { const m = mk(new THREE.CylinderGeometry(r, r, L, seg), mat, x, y, z); m.rotation.x = Math.PI / 2; return m; };

function post(g, x, y, z, capMat) {
  const p = new THREE.Group(); p.position.set(x, y, z);
  p.add(mk(G('postCollar', () => new THREE.CylinderGeometry(0.0062, 0.0068, 0.004, 16)), M.steel, 0, 0.002, 0));
  p.add(mk(G('postCap', () => new THREE.CylinderGeometry(0.0078, 0.0078, 0.0155, 14)), capMat, 0, 0.0118, 0));
  p.add(mk(G('postTop', () => new THREE.CylinderGeometry(0.0046, 0.0046, 0.0036, 14)), M.brass, 0, 0.0212, 0));
  const hole = new THREE.Mesh(G('postHole', () => new THREE.CircleGeometry(0.0022, 12)), M.plasticBlack); hole.rotation.x = -Math.PI / 2; hole.position.y = POST_H + 0.0002; p.add(hole);
  g.add(p);
  return new THREE.Vector3(x, y + POST_H, z);
}

function dynLabel(w, h, pxW, pxH) {
  const tex = canvasTex(pxW, pxH, () => {}, { aniso: 16 });
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.receiveShadow = true;
  let last = null;
  const set = (lines, o) => { const key = JSON.stringify([lines, o]); if (key === last) return; last = key; drawText(tex.userData.ctx, pxW, pxH, lines, o); tex.needsUpdate = true; };
  return { mesh: m, set, mat, tex };
}
function flatLabel(g, x, y, z, w, h, pxW = 256, pxH = 64) {
  const l = dynLabel(w, h, pxW, pxH); l.mesh.rotation.x = -Math.PI / 2; l.mesh.position.set(x, y, z); g.add(l.mesh); return l;
}
function strip(g, x0, x1, y, z = 0) { g.add(box(Math.abs(x1 - x0), 0.0008, 0.006, M.brass, (x0 + x1) / 2, y + 0.0004, z)); }

// ————————————————— البطاريات —————————————————
let cellTex = null;
function cellMaterial() {
  if (!cellTex) cellTex = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = '#1d3f6e'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#d7dadd'; c.fillRect(0, 0, w, 44);
    c.fillStyle = '#e2b21c'; c.fillRect(0, 44, w, 10);
    c.save(); c.translate(w / 2, h / 2 + 20); c.rotate(-Math.PI / 2);
    c.fillStyle = '#ffffff'; c.font = `700 50px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'ltr';
    c.fillText('1.5V  +', 0, -64); c.fillText('1.5V  +', 0, 64); c.restore();
  });
  return new THREE.MeshStandardMaterial({ map: cellTex, roughness: 0.32, metalness: 0.25 });
}
function buildBattery() {
  const g = new THREE.Group();
  const bw = 0.2, bd = 0.12;
  g.add(rbox(bw, BH, bd, M.plasticDark, 0, BH / 2, 0));
  const cm = cellMaterial(); const cells = [];
  const slots = [[-0.033, -0.03], [0.033, -0.03], [-0.033, 0.014], [0.033, 0.014]];
  g.add(rbox(0.142, 0.006, 0.094, M.plasticBlack, 0, BH + 0.003, -0.008, 0.002));
  slots.forEach(([x, z], i) => {
    const cg = new THREE.Group(); cg.position.set(x, BH + 0.0225, z);
    const body = mk(G('cell', () => new THREE.CylinderGeometry(0.0165, 0.0165, 0.056, 28)), cm); body.rotation.z = -Math.PI / 2; cg.add(body);
    cg.add(cylX(0.0055, 0.004, M.steel, 0.03, 0, 0, 14)); cg.add(cylX(0.012, 0.0012, M.steel, -0.0286, 0, 0, 20));
    g.add(cg); cells.push(cg);
    g.add(box(0.0015, 0.024, 0.02, M.steel, x + (i % 2 ? 0.034 : -0.034), BH + 0.018, z));
  });
  // مصهر الحماية ومؤشره
  const fuseGlass = cylX(0.0036, 0.02, M.glass, 0.018, BH + 0.0062, 0.046, 14); fuseGlass.castShadow = false; g.add(fuseGlass);
  g.add(cylX(0.0038, 0.004, M.steel, 0.006, BH + 0.0062, 0.046, 14)); g.add(cylX(0.0038, 0.004, M.steel, 0.03, BH + 0.0062, 0.046, 14));
  const fuseWireMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.3 });
  const fuseWire = cylX(0.0005, 0.02, fuseWireMat, 0.018, BH + 0.0062, 0.046, 6); g.add(fuseWire);
  const ledMat = new THREE.MeshStandardMaterial({ color: 0x3a1512, emissive: 0xff2a1a, emissiveIntensity: 0, roughness: 0.3 });
  g.add(mk(G('led', () => new THREE.SphereGeometry(0.0032, 12, 8)), ledMat, 0.046, BH + 0.003, 0.046));
  const label = flatLabel(g, -0.038, BH + 0.0006, 0.046, 0.066, 0.02, 256, 78);
  const terms = { pos: post(g, 0.087, BH, -0.008, M.plasticRed), neg: post(g, -0.087, BH, -0.008, M.plasticBlack) };
  let blink = 0;
  return {
    group: g, terms, radius: 0.115, size: [bw, 0.06, bd],
    sync(c) {
      const n = c.props.cells || 1;
      cells.forEach((cg, i) => (cg.visible = i < n));
      label.set([`${(n * 1.5).toFixed(1)} V`], { bg: '#e8c468', color: '#1b1b1b', size: 54, weight: 700, radius: 10, dir: 'ltr' });
      fuseWire.visible = !c.state.tripped;
      fuseGlass.material = c.state.tripped ? smokedGlass() : M.glass;
    },
    tick(c, r, dt) { blink += dt; ledMat.emissiveIntensity = c.state.tripped ? (Math.sin(blink * 9) > 0 ? 3.2 : 0.3) : 0; },
  };
}
let _smoked = null;
function smokedGlass() { if (!_smoked) { _smoked = M.glass.clone(); _smoked.color.set(0x3b3027); _smoked.opacity = 0.75; } return _smoked; }

// ————————————————— مصدر التيار المستمر —————————————————
function buildSupply() {
  const g = new THREE.Group();
  const caseMat = new THREE.MeshStandardMaterial({ color: 0x2f4858, roughness: 0.45, metalness: 0.35 });
  g.add(rbox(0.21, 0.1, 0.13, caseMat, 0, 0.05, -0.025, 0.006));
  g.add(rbox(0.21, 0.03, 0.055, M.plasticDark, 0, 0.015, 0.062, 0.004));
  g.add(rbox(0.19, 0.082, 0.004, M.plasticDark, 0, 0.052, 0.0405, 0.002));
  for (let i = 0; i < 7; i++) g.add(box(0.11, 0.001, 0.004, M.plasticBlack, 0, 0.1004, -0.07 + i * 0.012));
  const lcd = dynLabel(0.082, 0.04, 328, 160); lcd.mesh.position.set(-0.042, 0.056, 0.0428); lcd.mat.emissiveMap = lcd.tex; lcd.mat.emissive.set(0xffffff); lcd.mat.emissiveIntensity = 0.75; lcd.mat.color.set(0x111111); g.add(lcd.mesh);
  const name = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.014), new THREE.MeshStandardMaterial({ map: textTex([{ t: 'مصدر تيار مستمر', size: 46, weight: 600, color: '#dfe8ec' }], { w: 400, h: 56 }), transparent: true, roughness: 0.6 }));
  name.position.set(-0.04, 0.085, 0.0428); g.add(name);
  const knob = new THREE.Group(); knob.position.set(0.05, 0.055, 0.043); g.add(knob);
  knob.add(cylZ(0.017, 0.014, M.plasticBlack, 0, 0, 0.007, 28)); knob.add(box(0.0025, 0.012, 0.002, M.white, 0, 0.009, 0.0145));
  const ledOn = new THREE.MeshStandardMaterial({ color: 0x103a1c, emissive: 0x2cff6a, emissiveIntensity: 2.2 });
  const ledTrip = new THREE.MeshStandardMaterial({ color: 0x3a1512, emissive: 0xff2a1a, emissiveIntensity: 0 });
  g.add(mk(G('led', () => new THREE.SphereGeometry(0.0032, 12, 8)), ledOn, 0.085, 0.083, 0.0425)); g.add(mk(geo.led, ledTrip, 0.085, 0.07, 0.0425));
  const terms = { pos: post(g, 0.05, 0.03, 0.066, M.plasticRed), neg: post(g, -0.05, 0.03, 0.066, M.plasticBlack) };
  let blink = 0, shown = '';
  return {
    group: g, terms, radius: 0.13, size: [0.21, 0.1, 0.18],
    sync(c) { knob.rotation.z = -((c.props.volts || 0) / 12) * 4.6 + 2.3; shown = ''; },
    tick(c, r, dt) {
      blink += dt; ledTrip.emissiveIntensity = c.state.tripped ? (Math.sin(blink * 9) > 0 ? 3.2 : 0.3) : 0;
      const v = c.state.tripped ? 0 : (c.props.volts || 0), i = r ? Math.abs(r.iOut || 0) : 0;
      const key = c.state.tripped ? 'trip' : v.toFixed(1) + '|' + i.toFixed(2);
      if (key !== shown) {
        shown = key;
        const ctx = lcd.tex.userData.ctx; ctx.fillStyle = '#0c1a12'; ctx.fillRect(0, 0, 328, 160);
        ctx.direction = 'ltr'; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
        if (c.state.tripped) { ctx.fillStyle = '#ff5a48'; ctx.font = `700 54px ${FONT}`; ctx.textAlign = 'center'; ctx.direction = 'rtl'; ctx.fillText('حماية', 164, 80); } else {
          ctx.fillStyle = '#7dffa0'; ctx.font = `700 78px ${FONT}`; ctx.fillText(v.toFixed(1), 236, 58); ctx.font = `600 40px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText('V', 250, 66);
          ctx.fillStyle = '#58c97a'; ctx.font = `600 40px ${FONT}`; ctx.textAlign = 'right'; ctx.fillText(i.toFixed(2), 236, 126); ctx.textAlign = 'left'; ctx.fillText('A', 250, 126);
        }
        lcd.tex.needsUpdate = true;
      }
    },
  };
}

// ————————————————— المصباح وحامله —————————————————
function buildBulb(comp) {
  const g = new THREE.Group();
  const rated = comp.props.rated || 3;
  g.add(rbox(0.115, BH, 0.07, M.baseWhite, 0, BH / 2, 0));
  g.add(cylY(0.0135, 0.0155, 0.018, M.ceramic, 0, BH + 0.009, 0, 24));
  const ring = new THREE.MeshStandardMaterial({ color: rated === 6 ? 0xd9822b : 0x2b74c9, roughness: 0.4 });
  g.add(cylY(0.0158, 0.0158, 0.004, ring, 0, BH + 0.003, 0, 24));
  g.add(cylY(0.0105, 0.0105, 0.003, M.brass, 0, BH + 0.0185, 0, 20));
  strip(g, -0.045, -0.014, BH); strip(g, 0.014, 0.045, BH);
  const bulb = new THREE.Group(); g.add(bulb);
  const screw = cylY(0.0082, 0.0082, 0.013, M.brass, 0, BH + 0.0255, 0, 18); bulb.add(screw);
  for (let i = 0; i < 4; i++) { const th = mk(G('thread', () => new THREE.TorusGeometry(0.0084, 0.0007, 6, 18)), M.brass, 0, BH + 0.021 + i * 0.003, 0); th.rotation.x = Math.PI / 2; bulb.add(th); }
  const glassMat = M.glass.clone(); glassMat.emissive = new THREE.Color(0xffc56a); glassMat.emissiveIntensity = 0;
  const pts = [[0.0082, 0], [0.0095, 0.004], [0.0165, 0.016], [0.0185, 0.025], [0.0165, 0.035], [0.0105, 0.0425], [0.0, 0.0445]].map((p) => new THREE.Vector2(p[0], p[1]));
  const glass = mk(new THREE.LatheGeometry(pts, 28), glassMat, 0, BH + 0.031, 0); glass.castShadow = false; glass.renderOrder = 5; bulb.add(glass);
  const filMat = new THREE.MeshBasicMaterial({ color: 0x3a3a3c });
  const supMat = M.steelDark;
  bulb.add(cylY(0.0004, 0.0004, 0.022, supMat, -0.0042, BH + 0.043, 0, 6)); bulb.add(cylY(0.0004, 0.0004, 0.022, supMat, 0.0042, BH + 0.043, 0, 6));
  bulb.add(cylY(0.0022, 0.003, 0.008, M.glassTint, 0, BH + 0.035, 0, 10));
  const fil = mk(new THREE.TorusGeometry(0.0042, 0.00055, 6, 20, Math.PI), filMat, 0, BH + 0.054, 0); fil.castShadow = false; bulb.add(fil);
  const filBroken = mk(new THREE.TorusGeometry(0.0042, 0.00055, 6, 8, Math.PI * 0.32), filMat, 0, BH + 0.054, 0); filBroken.visible = false; bulb.add(filBroken);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: M.haloTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  halo.position.set(0, BH + 0.055, 0); halo.scale.setScalar(0.1); bulb.add(halo);
  const lbl = flatLabel(g, 0, BH + 0.0006, 0.0255, 0.04, 0.0155, 128, 50);
  lbl.set([`${rated}V`], { bg: rated === 6 ? '#8a4a12' : '#1d4f8f', color: '#ffffff', size: 38, weight: 700, radius: 8, dir: 'ltr' });
  const terms = { a: post(g, -0.045, BH, 0, M.plasticGrey), b: post(g, 0.045, BH, 0, M.plasticGrey) };
  let cur = 0, lift = 0;
  const api = {
    group: g, terms, radius: 0.07, size: [0.115, 0.09, 0.07], glow: 0, lightPos: new THREE.Vector3(0, BH + 0.055, 0),
    sync(c) { fil.visible = !c.state.blown; filBroken.visible = !!c.state.blown; glassMat.color.set(c.state.blown ? 0x9a8f86 : 0xffffff); glassMat.opacity = c.state.blown ? 0.42 : 0.2; },
    tick(c, r, dt) {
      const target = r && !c.state.blown && !c.state.removed ? (r.vis || 0) : 0;
      cur += (target - cur) * Math.min(1, dt * (target > cur ? 14 : 9));
      if (cur < 0.004) cur = 0;
      api.glow = cur;
      const b = Math.min(cur, 1.6);
      filMat.color.setRGB(0.22 + b * 9, 0.22 + b * 5.6, 0.23 + b * 1.9);
      glassMat.emissiveIntensity = b * 0.9; glassMat.opacity = c.state.blown ? 0.42 : 0.2 + Math.min(0.6, b * 0.6);
      halo.material.opacity = Math.min(0.6, b * 0.5); halo.scale.setScalar(0.05 + b * 0.06);
      const lt = c.state.removed ? 1 : 0; lift += (lt - lift) * Math.min(1, dt * 8);
      bulb.position.set(0, lift * 0.026, lift * 0.004); bulb.rotation.y = lift * 2.6; bulb.rotation.z = lift * 0.32;
    },
  };
  return api;
}

// ————————————————— المفتاح السكّيني —————————————————
function buildSwitch() {
  const g = new THREE.Group();
  g.add(rbox(0.135, BH, 0.066, M.baseWhite, 0, BH / 2, 0));
  for (const z of [-0.0058, 0.0058]) { g.add(box(0.012, 0.018, 0.0012, M.brass, -0.03, BH + 0.009, z)); g.add(box(0.014, 0.015, 0.0012, M.brass, 0.032, BH + 0.0075, z * 0.62)); }
  g.add(box(0.016, 0.0015, 0.016, M.brass, -0.03, BH + 0.0008, 0)); g.add(box(0.016, 0.0015, 0.016, M.brass, 0.032, BH + 0.0008, 0));
  strip(g, -0.053, -0.036, BH); strip(g, 0.038, 0.053, BH);
  const blade = new THREE.Group(); blade.position.set(-0.03, BH + 0.0115, 0); g.add(blade);
  blade.add(box(0.074, 0.0024, 0.0085, M.copper, 0.035, 0, 0));
  blade.add(cylZ(0.0022, 0.016, M.steel, 0, 0, 0, 10));
  blade.add(cylY(0.0062, 0.0072, 0.03, M.plasticRed, 0.07, 0.016, 0, 16)); blade.add(mk(new THREE.SphereGeometry(0.0066, 14, 10), M.plasticRed, 0.07, 0.031, 0));
  const terms = { a: post(g, -0.054, BH, 0, M.plasticGrey), b: post(g, 0.054, BH, 0, M.plasticGrey) };
  let ang = 0.95;
  return {
    group: g, terms, radius: 0.078, size: [0.135, 0.07, 0.066],
    sync() {},
    tick(c, r, dt) { const t = c.state.closed ? 0 : 0.95; ang += (t - ang) * Math.min(1, dt * 16); blade.rotation.z = ang; },
    snap(c) { ang = c.state.closed ? 0 : 0.95; blade.rotation.z = ang; },
  };
}

// ————————————————— المقاومة —————————————————
const BAND = [0x111111, 0x7a4a21, 0xd0281f, 0xe07a1a, 0xe6d02a, 0x2e9a44, 0x2456c8, 0x8a3fb8, 0x888c90, 0xf4f4f4];
function bandColors(ohms) {
  // نطاقان للأرقام + نطاق المضاعف + ذهبي للتفاوت
  let mult = 0, v = ohms;
  if (v < 10) return [BAND[Math.round(v) % 10], BAND[0], 0xc9a24a, 0xc9a24a];
  while (v >= 100) { v /= 10; mult++; }
  v = Math.round(v);
  return [BAND[Math.floor(v / 10)], BAND[v % 10], BAND[mult], 0xc9a24a];
}
function buildResistor() {
  const g = new THREE.Group();
  g.add(rbox(0.115, BH, 0.066, M.baseWhite, 0, BH / 2, 0));
  for (const x of [-0.024, 0.024]) g.add(cylY(0.003, 0.0034, 0.017, M.brass, x, BH + 0.0085, 0, 12));
  g.add(cylX(0.0008, 0.048, M.steel, 0, BH + 0.017, 0, 8));
  g.add(cylX(0.0056, 0.027, new THREE.MeshStandardMaterial({ color: 0xd8c097, roughness: 0.5 }), 0, BH + 0.017, 0, 20));
  for (const x of [-0.0125, 0.0125]) { const cap = mk(new THREE.SphereGeometry(0.0062, 16, 10), new THREE.MeshStandardMaterial({ color: 0xd8c097, roughness: 0.5 }), x, BH + 0.017, 0); cap.scale.set(0.7, 1, 1); g.add(cap); }
  const bands = [-0.0085, -0.0045, -0.0005, 0.008].map((x) => { const m = new THREE.MeshStandardMaterial({ roughness: 0.45 }); g.add(cylX(0.00585, 0.0026, m, x, BH + 0.017, 0, 20)); return m; });
  strip(g, -0.045, -0.024, BH); strip(g, 0.024, 0.045, BH);
  const lbl = flatLabel(g, 0, BH + 0.0006, 0.0222, 0.062, 0.0195, 200, 64);
  const terms = { a: post(g, -0.045, BH, 0, M.plasticGrey), b: post(g, 0.045, BH, 0, M.plasticGrey) };
  return {
    group: g, terms, radius: 0.07, size: [0.115, 0.045, 0.066],
    sync(c) { const o = c.props.ohms || 10; bandColors(o).forEach((col, i) => bands[i].color.setHex(col)); bands[3].metalness = 0.9; lbl.set([`${o} Ω`], { bg: '#16313b', color: '#ffffff', size: 46, weight: 700, radius: 10, dir: 'ltr' }); },
    tick() {},
  };
}

// ————————————————— أجهزة القياس —————————————————
function buildMeter(kind) {
  const isA = kind === 'ammeter';
  const g = new THREE.Group();
  const accent = isA ? 0x1f5fae : 0xd98a1c;
  const caseMat = new THREE.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.45 });
  const W = 0.15;
  const sh = new THREE.Shape();
  // المقطع الجانبي (sx = -z): ظهر قائم، وجه مائل، رف أمامي للمنافذ
  sh.moveTo(0.06, 0); sh.lineTo(0.06, 0.118); sh.lineTo(0.03, 0.124); sh.lineTo(-0.04, 0.05); sh.lineTo(-0.044, 0.026); sh.lineTo(-0.078, 0.026); sh.lineTo(-0.078, 0); sh.closePath();
  const eg = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 4 });
  eg.rotateY(Math.PI / 2); eg.translate(-W / 2, 0, 0);
  g.add(mk(eg, caseMat));
  // الوجه المائل: من (z=-0.03,y=0.124) إلى (z=0.04,y=0.05)
  const face = new THREE.Group();
  const dz = 0.07, dy = -0.074, L = Math.hypot(dz, dy), alpha = Math.atan2(-dy, dz); // زاوية الميل عن الأفقي
  face.position.set(0, 0.087, 0.005); face.rotation.x = -(Math.PI / 2 - alpha);
  const n = new THREE.Vector3(0, Math.cos(alpha), Math.sin(alpha)); face.position.addScaledVector(n, 0.0042);
  g.add(face);
  const fw = 0.132, fh = L - 0.012;
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(fw + 0.008, fh + 0.008), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.4 })); bezel.position.z = -0.0006; face.add(bezel);
  const dial = canvasTex(660, 470, (c, w, h) => {
    c.fillStyle = '#f7f6f0'; c.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h * 0.86, R = h * 0.66;
    c.strokeStyle = '#1b2428'; c.fillStyle = '#1b2428'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.direction = 'ltr';
    const max = isA ? 1 : 15, major = isA ? 0.2 : 5, minor = isA ? 0.05 : 1;
    const steps = Math.round(max / minor);
    for (let i = 0; i <= steps; i++) {
      const v = i * minor, a = Math.PI * (1.5 - 0.29) + (v / max) * Math.PI * 0.58;
      const isMaj = Math.abs(v / major - Math.round(v / major)) < 1e-6;
      const r0 = R - (isMaj ? 34 : 18);
      c.lineWidth = isMaj ? 5 : 2.5; c.beginPath(); c.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.stroke();
      if (isMaj) { c.font = `600 34px ${FONT}`; c.fillText(isA ? v.toFixed(1) : String(v), cx + Math.cos(a) * (R - 62), cy + Math.sin(a) * (R - 62)); }
    }
    c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, R, Math.PI * 1.21, Math.PI * 1.79); c.stroke();
    c.fillStyle = isA ? '#1f5fae' : '#b56a08'; c.font = `700 92px ${FONT}`; c.fillText(isA ? 'A' : 'V', cx, h * 0.56);
    c.fillStyle = '#566'; c.font = `500 26px ${FONT}`; c.direction = 'rtl'; c.fillText(isA ? 'أميتر — يوصَّل على التوالي' : 'فولتميتر — يوصَّل على التوازي', cx, h * 0.93);
  }, { aniso: 16 });
  const dialMesh = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), new THREE.MeshStandardMaterial({ map: dial, roughness: 0.6 })); face.add(dialMesh);
  // الإبرة
  const piv = new THREE.Group(); piv.position.set(0, -fh / 2 + fh * 0.14, 0.0016); face.add(piv);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.0011, fh * 0.6, 0.0005), new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: 0.4 })); needle.position.y = fh * 0.3; piv.add(needle);
  const hub = new THREE.Mesh(new THREE.CircleGeometry(0.0045, 16), M.plasticBlack); hub.position.set(0, -fh / 2 + fh * 0.14, 0.002); face.add(hub);
  // شاشة رقمية صغيرة
  const lcd = dynLabel(0.046, 0.016, 276, 96); lcd.mesh.position.set(0.038, fh / 2 - 0.013, 0.0012); lcd.mat.emissiveMap = lcd.tex; lcd.mat.emissive.set(0xffffff); lcd.mat.emissiveIntensity = 0.5; lcd.mat.color.set(0x222222); face.add(lcd.mesh);
  const cover = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), M.glass); cover.position.z = 0.0034; cover.renderOrder = 6; face.add(cover);
  const terms = { pos: post(g, 0.045, 0.026, 0.061, M.plasticRed), neg: post(g, -0.045, 0.026, 0.061, M.plasticBlack) };
  let ang = 0.911, shown = null;
  const toAng = (v) => { const max = isA ? 1 : 15; const f = Math.max(-0.04, Math.min(1.05, v / max)); return (0.29 - f * 0.58) * Math.PI; };
  ang = toAng(0); piv.rotation.z = ang;
  return {
    group: g, terms, radius: 0.105, size: [W, 0.125, 0.14], readoutPos: new THREE.Vector3(0, 0.15, -0.02),
    sync() { shown = null; },
    tick(c, r, dt) {
      const v = r ? (r.reading || 0) : 0;
      const t = toAng(v); ang += (t - ang) * Math.min(1, dt * 7); piv.rotation.z = ang;
      const txt = (isA ? fmtA(v) : fmtV(v)) + (isA ? ' A' : ' V');
      if (txt !== shown) { shown = txt; lcd.set([txt], { bg: '#c3cdb4', color: '#1a2318', size: 62, weight: 700, dir: 'ltr' }); }
    },
  };
}

// ————————————————— حامل عينات المواد —————————————————
function sampleMesh(material) {
  const y = BH + 0.0165, grp = new THREE.Group();
  const add = (m) => { grp.add(m); return m; };
  switch (material) {
    case 'copper': add(box(0.086, 0.0016, 0.012, M.copper, 0, y, 0)); break;
    case 'aluminium': add(box(0.086, 0.0013, 0.015, M.aluminium, 0, y, 0)); break;
    case 'iron': add(cylX(0.0021, 0.078, M.steelDark, -0.002, y, 0, 10)); add(cylX(0.0048, 0.0014, M.steelDark, -0.0415, y, 0, 14)); { const tip = mk(new THREE.ConeGeometry(0.0021, 0.007, 10), M.steelDark, 0.0405, y, 0); tip.rotation.z = -Math.PI / 2; add(tip); } break;
    case 'graphite': add(cylX(0.0024, 0.086, M.graphite, 0, y, 0, 12)); break;
    case 'plastic': add(box(0.086, 0.0026, 0.017, new THREE.MeshStandardMaterial({ color: 0x2f7fd6, roughness: 0.25, transparent: true, opacity: 0.82 }), 0, y, 0)); break;
    case 'wood': add(rbox(0.086, 0.0024, 0.011, M.woodStick, 0, y, 0, 0.001)); break;
    case 'glass': { const m = add(cylX(0.0032, 0.086, M.glass, 0, y, 0, 14)); m.castShadow = false; m.renderOrder = 5; break; }
    case 'rubber': add(rbox(0.078, 0.008, 0.013, new THREE.MeshStandardMaterial({ color: 0xd98f8f, roughness: 0.9 }), 0, y + 0.002, 0, 0.002)); break;
  }
  return grp;
}
function buildSample() {
  const g = new THREE.Group();
  g.add(rbox(0.15, BH, 0.066, M.baseWhite, 0, BH / 2, 0));
  for (const x of [-0.034, 0.034]) {
    g.add(box(0.012, 0.0015, 0.02, M.brass, x, BH + 0.0008, 0));
    for (const z of [-0.009, 0.009]) { const j = box(0.01, 0.022, 0.001, M.brass, x, BH + 0.011, z); j.rotation.x = z > 0 ? -0.22 : 0.22; g.add(j); }
  }
  strip(g, -0.06, -0.04, BH); strip(g, 0.04, 0.06, BH);
  const lbl = flatLabel(g, 0, BH + 0.0006, 0.0228, 0.07, 0.019, 256, 70);
  const terms = { a: post(g, -0.061, BH, 0, M.plasticGrey), b: post(g, 0.061, BH, 0, M.plasticGrey) };
  let cur = null, curMat = null;
  return {
    group: g, terms, radius: 0.085, size: [0.15, 0.04, 0.066],
    sync(c) {
      if (c.props.material !== curMat) { if (cur) g.remove(cur); cur = sampleMesh(c.props.material); g.add(cur); curMat = c.props.material; }
      lbl.set([MATERIALS[c.props.material].name], { bg: '#16313b', color: '#ffffff', size: 46, weight: 700, radius: 10 });
    },
    tick() {},
  };
}

const BUILDERS = { battery: buildBattery, supply: buildSupply, bulb: buildBulb, switch: buildSwitch, resistor: buildResistor, ammeter: () => buildMeter('ammeter'), voltmeter: () => buildMeter('voltmeter'), sample: buildSample };

export function buildComponent(comp) {
  const v = BUILDERS[comp.type](comp);
  // ظل تلامس ناعم يثبّت الأداة بصريًا على الطاولة
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(v.size[0] * 1.45, v.size[2] * 1.7), M.shadowBlob);
  blob.rotation.x = -Math.PI / 2; blob.position.y = 0.0012; blob.renderOrder = 1; v.group.add(blob); v.blob = blob;
  // حجم التقاط غير مرئي أكبر قليلًا من النموذج (ملائم للمس)
  const pick = new THREE.Mesh(new THREE.BoxGeometry(v.size[0] + 0.012, v.size[1], v.size[2] + 0.012), M.pick);
  pick.position.y = v.size[1] / 2; pick.userData.pick = { kind: 'comp', id: comp.id }; v.group.add(pick); v.pick = pick;
  v.termPicks = {};
  for (const t in v.terms) {
    const s = new THREE.Mesh(G('termPick', () => new THREE.SphereGeometry(0.02, 10, 8)), M.pick);
    s.position.copy(v.terms[t]); s.position.y -= 0.006; s.userData.pick = { kind: 'term', id: comp.id, term: t }; v.group.add(s); v.termPicks[t] = s;
  }
  v.sync(comp);
  if (v.snap) v.snap(comp);
  return v;
}

// نموذج عرض للخزانة والصور المصغّرة
export function buildDisplay(tool) {
  if (tool === 'wire') return null;
  const info = TOOL_INFO[tool];
  const comp = { id: 'display', type: info.type || tool, props: Object.assign(defaultProps(tool), info.props || {}), state: defaultState(info.type || tool) };
  if (comp.type === 'switch') comp.state.closed = false;
  const v = buildComponent(comp);
  v.pick.userData.pick = null; for (const t in v.termPicks) v.termPicks[t].userData.pick = null;
  return v;
}
