// أداة بناء شخصية الطالب (تُشغَّل مرة واحدة وقت التطوير داخل متصفح بلا واجهة — ليست جزءًا من المعمل نفسه).
// المدخل: نموذج الطفل «Male_Child_01» وحركاته من مكتبة Microsoft Rocketbox (ترخيص MIT).
// الناتج: ملف GLB فيه الرأس واليدان والحذاء من النموذج الأصلي + ثوب وغترة وعقال وبالطو مختبر مولَّدة إجرائيًّا ومربوطة بالهيكل نفسه.
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const mgr = new THREE.LoadingManager(); mgr.setURLModifier((u) => (/\.(tga|bmp)$/i.test(u) ? 'data:,' : u));
const loadFBX = (f) => new Promise((res, rej) => new FBXLoader(mgr).load(f, res, undefined, rej));
const loadTex = (f, srgb) => new Promise((res, rej) => new THREE.TextureLoader().load(f, (t) => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = true; t.userData.mimeType = 'image/jpeg'; t.anisotropy = 8; res(t); }, undefined, rej));
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

export async function buildBoy(opts = {}) {
  const fbx = await loadFBX('Male_Child_01.fbx');
  const src = fbx.children.find((c) => c.isSkinnedMesh), skeleton = src.skeleton;
  fbx.updateMatrixWorld(true);
  const boneIdx = {}; skeleton.bones.forEach((b, i) => (boneIdx[b.name.replace('Bip02_', '')] = i));
  const names = skeleton.bones.map((b) => b.name.replace('Bip02_', ''));
  // مواضع العظام في وضع الربط (سم، Y للأعلى، الوجه نحو +Z)
  const BP = {}; skeleton.bones.forEach((b, i) => { BP[names[i]] = new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().copy(skeleton.boneInverses[i]).invert()); });

  // ——— 1) هندسة النموذج الأصلي إلى إحداثيات العالم ———
  const g0 = src.geometry.clone(); g0.applyMatrix4(src.matrixWorld); g0.deleteAttribute('color');
  const P = g0.attributes.position, SI = g0.attributes.skinIndex, SW = g0.attributes.skinWeight;
  const wOf = (i, re) => { let s = 0; for (let k = 0; k < 4; k++) if (re.test(names[SI.getComponent(i, k)])) s += SW.getComponent(i, k); return s; };
  const armRe = /UpperArm|Forearm|Hand|Finger/, handRe = /Hand|Finger/, footRe = /Foot|Toe/;

  // قياسات الجسم: لكل ارتفاع نصف العرض وحدّا العمق (الجذع والساقان فقط)
  const body = {};
  for (let i = 0; i < P.count; i++) {
    if (wOf(i, armRe) > 0.35) continue;
    const y = Math.round(P.getY(i) / 2) * 2, e = body[y] || (body[y] = { rx: 0, zf: -1e9, zb: 1e9 });
    e.rx = Math.max(e.rx, Math.abs(P.getX(i))); e.zf = Math.max(e.zf, P.getZ(i)); e.zb = Math.min(e.zb, P.getZ(i));
  }
  const bodyAt = (y) => { // أقصى امتداد ضمن ±4 سم (الشبكة قليلة الرؤوس فالمتوسط يُنقص القياس)
    let rx = 0, zf = -1e9, zb = 1e9, n = 0;
    for (let d = -4; d <= 4; d += 2) { const e = body[Math.round(y / 2) * 2 + d]; if (e) { rx = Math.max(rx, e.rx); zf = Math.max(zf, e.zf); zb = Math.min(zb, e.zb); n++; } }
    return n ? { rx, zf, zb } : { rx: 6, zf: 6, zb: -6 };
  };

  // ——— 2) من النموذج الأصلي: الرأس، والعينان (خامة لامعة مستقلة)، والجسم العلوي كاملًا بأوزانه الأصلية ———
  // السترة الأصلية (جذع + كمّان بطيّاتهما وأساورهما) تصير الجزء العلوي من البالطو بعد تبييض خامتها، فتبقى اليد متصلة بالكم
  // والكتف يتشكل كما صمّمه فنانو النموذج. يُحذف البنطال (يغطيه الثوب) عدا ما تحت الكاحل.
  const UV = g0.attributes.uv;
  const isJeans = (i) => { const u = (UV.getX(i) + UV.getX(i + 1) + UV.getX(i + 2)) / 3, v = (UV.getY(i) + UV.getY(i + 1) + UV.getY(i + 2)) / 3; return (u < 0.31 || u > 0.7) && v > 0.565; };
  const isEye = (i) => { const u = (UV.getX(i) + UV.getX(i + 1) + UV.getX(i + 2)) / 3, v = (UV.getY(i) + UV.getY(i + 1) + UV.getY(i + 2)) / 3; return u > 0.19 && u < 0.37 && v < 0.17; };
  const keep = [], torsoTris = [];
  for (const grp of g0.groups) {
    const head = grp.materialIndex === 1;
    for (let i = grp.start; i < grp.start + grp.count; i += 3) {
      if (head) { keep.push([i, isEye(i) ? 2 : 1]); continue; }
      if (isJeans(i)) { if (Math.max(P.getY(i), P.getY(i + 1), P.getY(i + 2)) < 22) keep.push([i, 0]); continue; }
      keep.push([i, 0]);
      if (Math.max(wOf(i, armRe), wOf(i + 1, armRe), wOf(i + 2, armRe)) < 0.3 && Math.max(wOf(i, footRe), wOf(i + 1, footRe), wOf(i + 2, footRe)) < 0.3) torsoTris.push(i);
    }
  }
  const part = (mi) => {
    const tris = keep.filter((k) => k[1] === mi), g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv', 'skinIndex', 'skinWeight']) {
      const a = g0.attributes[name], n = a.itemSize, arr = new a.array.constructor(tris.length * 3 * n);
      tris.forEach(([i], t) => { for (let v = 0; v < 3; v++) for (let c = 0; c < n; c++) arr[(t * 3 + v) * n + c] = a.array[(i + v) * n + c]; });
      g.setAttribute(name, new THREE.BufferAttribute(arr, n));
    }
    return mergeVertices(g, 1e-4);
  };
  const [headColor, headNormal, bodyColor, bodyNormal] = await Promise.all([loadTex('tex/head_color.jpg', true), loadTex('tex/cm001_head_normal.jpg', false), loadTex('tex/body_color.jpg', true), loadTex('tex/cm001_body_normal.jpg', false)]);
  const skinMat = new THREE.MeshStandardMaterial({ name: 'boy_head', map: headColor, normalMap: headNormal, roughness: 0.58, metalness: 0 });
  const eyeMat = new THREE.MeshStandardMaterial({ name: 'boy_eyes', map: headColor, roughness: 0.08, metalness: 0 });
  const limbMat = new THREE.MeshStandardMaterial({ name: 'boy_body', map: bodyColor, normalMap: bodyNormal, roughness: 0.8, metalness: 0 });

  const root = new THREE.Group(); root.name = 'Boy';
  const rootBone = fbx.children.find((c) => c.isBone); root.add(rootBone);   // «Bip02»: جذر الهيكل (ليس ضمن عظام الجلد لكنه يحمل دوران ووضع الجسم كله)
  const I4 = new THREE.Matrix4();
  const addSkinned = (geo, mat, name) => { const m = new THREE.SkinnedMesh(geo, mat); m.name = name; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; root.add(m); m.bind(skeleton, I4); return m; };
  addSkinned(part(1), skinMat, 'head'); addSkinned(part(2), eyeMat, 'eyes'); addSkinned(part(0), limbMat, 'body');

  // إسقاط من الأمام على سطح الجذع: يعيد العمق والأوزان (لتلتصق تفاصيل البالطو بالقماش وتتحرك معه)
  const TT = torsoTris.map((i) => ({ i, a: new THREE.Vector3().fromBufferAttribute(P, i), b: new THREE.Vector3().fromBufferAttribute(P, i + 1), c: new THREE.Vector3().fromBufferAttribute(P, i + 2) }));
  const _ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3(0, 0, -1)), _hit = new THREE.Vector3();
  const vertW = (i) => { const o = {}; for (let k = 0; k < 4; k++) { const w = SW.getComponent(i, k); if (w > 1e-4) o[names[SI.getComponent(i, k)]] = (o[names[SI.getComponent(i, k)]] || 0) + w; } return o; };
  const front = (x, y) => {
    _ray.origin.set(x, y, 60); let best = null;
    for (const t of TT) {
      if (Math.min(t.a.x, t.b.x, t.c.x) > x + 0.01 || Math.max(t.a.x, t.b.x, t.c.x) < x - 0.01 || Math.min(t.a.y, t.b.y, t.c.y) > y + 0.01 || Math.max(t.a.y, t.b.y, t.c.y) < y - 0.01) continue;
      if (_ray.intersectTriangle(t.a, t.b, t.c, false, _hit) && (!best || _hit.z > best.z)) { const d = [t.a, t.b, t.c].map((p) => p.distanceTo(_hit)), k = d.indexOf(Math.min(...d)); best = { z: _hit.z, w: vertW(t.i + k) }; }
    }
    return best;
  };
  // حدّ السترة السفلي ومقطعها هناك (لوصل ذيل البالطو به)
  let HEM_Y = 1e9; for (const t of TT) for (const p of [t.a, t.b, t.c]) if (wOf(t.i, /Spine|Pelvis/) > 0.5) HEM_Y = Math.min(HEM_Y, p.y);
  const hemR = new Array(72).fill(0), ZC = 0;
  for (const t of TT) for (const p of [t.a, t.b, t.c]) if (p.y < HEM_Y + 7 && p.y >= HEM_Y - 0.01) { const k = Math.round(((Math.atan2(p.x, p.z - ZC) + Math.PI) / (2 * Math.PI)) * 72) % 72; hemR[k] = Math.max(hemR[k], Math.hypot(p.x, p.z - ZC)); }
  for (let pass = 0; pass < 3; pass++) { const c = hemR.slice(); for (let k = 0; k < 72; k++) { const a = c[(k + 71) % 72], b = c[k], d = c[(k + 1) % 72]; hemR[k] = Math.max(b, (a + b + d) / 3, b ? 0 : Math.max(a, d)); } }
  const hemAt = (phi) => { const f = ((phi + Math.PI) / (2 * Math.PI)) * 72, k0 = Math.floor(f) % 72, k1 = (k0 + 1) % 72, t = f - Math.floor(f); return lerp(hemR[(k0 + 72) % 72], hemR[k1], t); };
  console.log('hem', HEM_Y.toFixed(1), hemR.map((v) => v.toFixed(1)).join(' '));

  // ——— أدوات بناء الملابس ———
  const W = (obj) => { // أعلى أربعة أوزان مطبّعة
    const e = Object.entries(obj).filter((x) => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((t, x) => t + x[1], 0) || 1;
    const idx = [0, 0, 0, 0], w = [0, 0, 0, 0]; e.forEach(([k, v], i) => { idx[i] = boneIdx[k]; w[i] = v / s; }); return { idx, w };
  };
  class Cloth {
    constructor() { this.p = []; this.uv = []; this.si = []; this.sw = []; this.ix = []; this.col = []; this.hasCol = false; }
    v(x, y, z, u, vv, wt, col = 1) { this.p.push(x, y, z); this.uv.push(u, vv); const k = W(wt); this.si.push(...k.idx); this.sw.push(...k.w); this.col.push(col, col, col); if (col !== 1) this.hasCol = true; return this.p.length / 3 - 1; }
    quad(a, b, c, d) { this.ix.push(a, b, c, a, c, d); }
    tri(a, b, c) { this.ix.push(a, b, c); }
    geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4)); if (this.hasCol) g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setIndex(this.ix); g.computeVertexNormals(); return g; }
  }
  // مقطع الثوب/البالطو عند ارتفاع y بهامش m: شبه قطع ناقص حول الجذع، وخط مستقيم مع اتساع خفيف أسفل الورك
  const HIP = 74, hip0 = bodyAt(HIP), hip = { rx: hip0.rx * 0.88, zf: hip0.zf * 0.7, zb: hip0.zb * 0.88 };   // تنحيف: السترة الأصلية فضفاضة
  const SH = 110.5, NECK_Y = 118.6, sh0 = bodyAt(SH), sh = { rx: sh0.rx * 0.9, zf: Math.min(sh0.zf, 9.0), zb: Math.max(sh0.zb, -8.6) };
  const ring = (y, m) => {
    let b;
    if (y > SH) { // من خط الكتف صعودًا: ينغلق القماش نحو الرقبة
      const t = Math.pow(Math.min(1, (y - SH) / (NECK_Y - SH)), 0.8);
      return { rx: lerp(sh.rx + m, 5.7 + m * 0.25, t), zf: lerp(sh.zf + m, 5.6 + m * 0.25, t), zb: lerp(sh.zb - m, -6.0 - m * 0.25, t) };
    }
    if (y >= HIP) { const t = (y - HIP) / (SH - HIP), w = Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.7; b = { rx: lerp(hip.rx, sh.rx, t) - w, zf: lerp(hip.zf, sh.zf, t) - w * 0.4, zb: lerp(hip.zb, sh.zb, t) + w * 0.5 }; }
    else { const fl = (HIP - y) * 0.035; b = { rx: hip.rx + fl * 0.9, zf: hip.zf * 0.94 + fl * 0.5, zb: hip.zb * 0.96 - fl * 0.6 }; }
    return { rx: b.rx + m, zf: b.zf + m, zb: b.zb - m };
  };
  const ringPt = (r, th, n = 2.25) => { // th=0 أمام (+Z)، موجب نحو +X
    const s = Math.sin(th), c = Math.cos(th), e = 2 / n;
    return [r.rx * Math.sign(s) * Math.pow(Math.abs(s), e), (c >= 0 ? r.zf : -r.zb) * Math.sign(c) * Math.pow(Math.abs(c), e)];
  };
  // أوزان قماش الجذع والتنورة
  const bodyW = (x, y, rx) => {
    const o = {};
    if (y >= 104) { const t = sstep(104, 119, y); o.Spine2 = 1 - t * 0.75; o.Neck = t * 0.75; const cl = sstep(8.5, 15, Math.abs(x)) * sstep(103, 110, y) * 0.55; if (cl > 0) { o[x > 0 ? 'L_Clavicle' : 'R_Clavicle'] = cl; o.Spine2 *= 1 - cl; o.Neck *= 1 - cl; } }
    else if (y >= 92) { const t = (y - 92) / 12; o.Spine1 = 1 - t; o.Spine2 = t; }
    else if (y >= 80) { const t = (y - 80) / 12; o.Spine = 1 - t; o.Spine1 = t; }
    else if (y >= 70.7) { const t = (y - 70.7) / 9.3; o.Pelvis = 1 - t; o.Spine = t; }
    else {
      const t = (70.7 - y) / 63, leg = sstep(0.03, 0.4, t) * 0.95, k = sstep(48, 26, y) * 0.9, l = sstep(-0.38, 0.38, x / rx);
      o.Pelvis = 1 - leg; o.L_Thigh = leg * l * (1 - k); o.L_Calf = leg * l * k; o.R_Thigh = leg * (1 - l) * (1 - k); o.R_Calf = leg * (1 - l) * k;
    }
    return o;
  };
  // أسطوانة قماش من yTop إلى yBot؛ neck(th) يعطي ارتفاع فتحة الرقبة عند الزاوية th
  const tube = (c, { yTop, yBot, m, seg = 36, step = 2.6, neck, uv }) => {
    const rows = Math.max(2, Math.round((yTop - yBot) / step)), base = [];
    for (let j = 0; j <= rows; j++) {
      const y0 = lerp(yTop, yBot, j / rows), row = [];
      for (let i = 0; i <= seg; i++) {
        const th = -Math.PI + (i / seg) * 2 * Math.PI; let y = y0; if (neck) y = Math.min(y, neck(th));
        const r = ring(y, m), [x, z] = ringPt(r, th);
        row.push(c.v(x, y, z, ...(uv ? uv(th, y) : [i / seg, j / rows]), bodyW(x, y, r.rx)));
      }
      base.push(row);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) c.quad(base[j][i], base[j + 1][i], base[j + 1][i + 1], base[j][i + 1]);
  };

  // ——— 3) الثوب: الجزء السفلي حتى الكاحل (أعلاه يظهر من فتحة البالطو) ———
  const thobe = new Cloth();
  tube(thobe, { yTop: 53, yBot: 6.6, m: 1.7, uv: (th, y) => [0.5 + th / (2 * Math.PI), (y - 6.6) / 46.4] });
  addSkinned(thobe.geo(), new THREE.MeshStandardMaterial({ name: 'thobe', color: 0xf3f0e8, roughness: 0.9, side: THREE.DoubleSide }), 'thobe');

  // ——— 4) البالطو: ذيل يكمل السترة المبيَّضة حتى الركبة + تفاصيل ملتصقة بالقماش (طيّتا الصدر، المرد، الأزرار، الجيب) ———
  const COAT_BOT = 45, TAIL_TOP = HEM_Y + 6.4, COAT_M = 1.9;
  const coatTex = (() => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#f1f1ee'; g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 46; i++) { // ظلال طيّات رأسية ناعمة
      const x = Math.random() * 1024, w = 14 + Math.random() * 46, gr = g.createLinearGradient(x - w, 0, x + w, 0), dark = Math.random() > 0.45, a = 0.035 + Math.random() * 0.05;
      gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, dark ? `rgba(120,124,130,${a})` : `rgba(255,255,255,${a * 1.6})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - w, 40 + Math.random() * 60, 2 * w, 512);
    }
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '190,195,200'},0.1)`; g.fillRect(Math.random() * 1024, Math.random() * 512, 1.3, 1.3); }
    const X = (u) => u * 1024, Y = (y) => (1 - (y - COAT_BOT) / (TAIL_TOP - COAT_BOT)) * 512;
    const seam = (pts, w = 3, col = 'rgba(140,148,156,0.8)') => { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([u, y], i) => (i ? g.lineTo(X(u), Y(y)) : g.moveTo(X(u), Y(y)))); g.stroke(); };
    const top = g.createLinearGradient(0, 0, 0, 46); top.addColorStop(0, 'rgba(110,114,120,0.0)'); top.addColorStop(1, 'rgba(110,114,120,0)'); g.fillStyle = top; g.fillRect(0, 0, 1024, 46);   // ظل تحت حافة السترة
    seam([[0.489, TAIL_TOP], [0.489, COAT_BOT]], 2.2); seam([[0.513, TAIL_TOP], [0.513, COAT_BOT]], 3, 'rgba(112,120,128,0.8)');
    for (const y of [HEM_Y - 6.5, HEM_Y - 17]) { g.fillStyle = '#d3d6d8'; g.strokeStyle = 'rgba(95,104,112,0.95)'; g.lineWidth = 2; g.beginPath(); g.arc(X(0.5), Y(y), 5.6, 0, 6.283); g.fill(); g.stroke(); g.fillStyle = 'rgba(95,104,112,0.9)'; for (const d of [-1.8, 1.8]) { g.beginPath(); g.arc(X(0.5) + d, Y(y), 0.9, 0, 6.283); g.fill(); } }
    for (const sgn of [-1, 1]) { const a = 0.5 + sgn * 0.05, b = 0.5 + sgn * 0.14, t = HEM_Y - 3, bt = HEM_Y - 17; seam([[a, t], [b, t], [b, bt], [a, bt], [a, t]], 2.2); seam([[a, t - 1.5], [b, t - 1.5]], 1.5); }
    seam([[0.0, COAT_BOT + 1.5], [1, COAT_BOT + 1.5]], 1.8, 'rgba(160,166,172,0.7)');
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.userData.mimeType = 'image/jpeg'; t.anisotropy = 8; return t;
  })();
  const tail = new Cloth();
  {
    const seg = 56, rows = Math.round((TAIL_TOP - COAT_BOT) / 2.2), grid = [];
    for (let j = 0; j <= rows; j++) {
      const y = lerp(TAIL_TOP, COAT_BOT, j / rows), row = [];
      for (let i = 0; i <= seg; i++) {
        const th = -Math.PI + (i / seg) * 2 * Math.PI, r = ring(y, COAT_M), [lx, lz] = ringPt(r, th), phi = Math.atan2(lx, lz);
        const R = (hemAt(phi) + 0.3) * (1 + 0.0016 * Math.max(0, HEM_Y - y)) - 0.35 * sstep(HEM_Y, HEM_Y - 5, y);   // ينسدل من حافة السترة باتساع خفيف
        const x = R * Math.sin(phi), z = R * Math.cos(phi);
        row.push(tail.v(x, y, z, 0.5 + th / (2 * Math.PI), (y - COAT_BOT) / (TAIL_TOP - COAT_BOT), bodyW(x, y, r.rx)));
      }
      grid.push(row);
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) tail.quad(grid[j][i], grid[j + 1][i], grid[j + 1][i + 1], grid[j][i + 1]);
  }
  addSkinned(tail.geo(), new THREE.MeshStandardMaterial({ name: 'coat_tail', map: coatTex, roughness: 0.82, side: THREE.DoubleSide }), 'coat_tail');

  const trim = new Cloth(), inner = new Cloth();
  const P2 = (cl, x, y, lift, col = 1) => { const h = front(x, y) || front(x * 0.92, y) || front(x * 0.8, y - 0.6) || front(0, y); return cl.v(x, y, h.z + lift, 0.5, 0.5, h.w, col); };
  const patch = (cl, A, B, C, D, nu, nv, lift, edge = 0.92) => { // رقعة رباعية تلتصق بالسطح؛ lift ارتفاعها عنه
    const g = [];
    for (let j = 0; j <= nv; j++) { const row = []; for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, x = lerp(lerp(A[0], B[0], u), lerp(D[0], C[0], u), v), y = lerp(lerp(A[1], B[1], u), lerp(D[1], C[1], u), v), e = i === 0 || j === 0 || i === nu || j === nv; row.push(P2(cl, x, y, typeof lift === 'function' ? lift(u, v) : lift, e ? edge : 1)); } g.push(row); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) cl.quad(g[j][i], g[j + 1][i], g[j + 1][i + 1], g[j][i + 1]);
  };
  const strip = (cl, pts, w, lift, col = 0.88) => { // شريط رفيع على امتداد خط
    const rows = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l; return [P2(cl, p[0] + nx * w / 2, p[1] + ny * w / 2, lift, col), P2(cl, p[0] - nx * w / 2, p[1] - ny * w / 2, lift, col)]; });
    for (let i = 0; i < rows.length - 1; i++) cl.quad(rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1]);
  };
  const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]);
  const disc = (cl, x, y, r, lift, col) => { const c0 = P2(cl, x, y, lift * 1.3, Math.min(1, col + 0.12)), ringV = []; for (let i = 0; i < 14; i++) { const t = (i / 14) * 2 * Math.PI; ringV.push(P2(cl, x + Math.cos(t) * r, y + Math.sin(t) * r, lift * 0.5, col)); } for (let i = 0; i < 14; i++) cl.tri(c0, ringV[i], ringV[(i + 1) % 14]); };
  let NT = 126; while (NT > 100 && !front(0, NT)) NT -= 0.25; NT -= 0.9;   // أعلى القماش عند منتصف الصدر (تحت حافة الياقة)
  const VB = NT - 17.5;
  // ما يظهر من الثوب داخل فتحة البالطو: قماش كريمي بمرد وأزرار صغيرة
  patch(inner, [-4.3, NT], [4.3, NT], [0.25, VB], [-0.25, VB], 8, 10, 0.1, 0.96);
  strip(inner, line([0, NT], [0, VB + 1.2], 10), 1.5, 0.2, 0.93); for (const y of [NT - 4, NT - 9]) disc(inner, 0, y, 0.42, 0.34, 0.8);
  // طيّتا الصدر
  for (const sx of [-1, 1]) patch(trim, [sx * 3.9, NT + 0.4], [sx * 7.0, NT - 2.6], [sx * 8.3, NT - 9.4], [sx * 0.3, VB - 0.3], 6, 9, (u) => 0.26 + 0.42 * u, 0.9);
  // حافة الطرف الأمامي والأزرار والجيب العلوي
  strip(trim, line([1.25, VB - 0.3], [1.25, HEM_Y + 2.6], 12), 0.34, 0.16, 0.86);
  for (const y of [VB - 4, VB - 13.5, VB - 23]) if (y > HEM_Y + 3) disc(trim, 0, y, 0.8, 0.3, 0.84);
  { const x0 = 3.9, x1 = 9.3, y0 = NT - 21.5, y1 = NT - 14.8; for (const [a, b] of [[[x0, y1], [x1, y1]], [[x1, y1], [x1, y0]], [[x1, y0], [x0, y0]], [[x0, y0], [x0, y1]], [[x0, y1 - 1.1], [x1, y1 - 1.1]]]) strip(trim, line(a, b, 6), 0.26, 0.13, 0.86); }
  addSkinned(inner.geo(), new THREE.MeshStandardMaterial({ name: 'thobe_front', color: 0xf1ecdf, roughness: 0.9, vertexColors: true, side: THREE.DoubleSide }), 'thobe_front');
  addSkinned(trim.geo(), new THREE.MeshStandardMaterial({ name: 'coat_trim', color: 0xe6e7e5, roughness: 0.8, vertexColors: true, side: THREE.DoubleSide }), 'coat_trim');
  console.log('coat', JSON.stringify({ HEM_Y, NT, VB, TAIL_TOP }));

  // ——— 5) الغترة والعقال ———
  const HC = new THREE.Vector3(0, 134.4, 0.7), HR = { x: 8.75, y: 10.3, zf: 10.6, zb: 9.7 };
  const ghutra = new Cloth();
  const coatR = (th, y) => { const [x, z] = ringPt(ring(Math.max(y, 100), 0.7), th); return Math.hypot(x, z); };   // الكتفان الآن كتفا السترة الأصلية
  const edgeY = (th) => { const a = Math.abs(th); return a < 1.05 ? lerp(137.0, 133.6, sstep(0.2, 1.05, a)) : lerp(133.6, 128.5, sstep(1.05, 2.6, a)); }; // حدّ القبّة: الجبهة ← فوق الأذن ← القفا
  const OPEN = 0.86; // نصف زاوية فتحة الوجه
  const endY = (th) => { const a = Math.abs(th); return lerp(105.5, 100.5, sstep(OPEN, Math.PI, a)) + 1.6 * Math.sin(a * 5); };
  const headW = (y) => { const t = sstep(109, 127, y); return { Head: t, Neck: (1 - t) * 0.3 * sstep(104, 116, y) + t * 0, Spine2: (1 - t) * (1 - 0.3 * sstep(104, 116, y)) }; };
  {
    const seg = 56, capRows = 9, drapeRows = 12, grid = [];
    for (let i = 0; i <= seg; i++) {
      const th = -Math.PI + (i / seg) * 2 * Math.PI, col = [], s = Math.sin(th), c = Math.cos(th), a = Math.abs(th);
      const ye = edgeY(th), phiE = Math.acos(Math.max(-1, Math.min(1, (ye - HC.y) / HR.y)));
      for (let j = 0; j <= capRows; j++) { // القبّة فوق الجمجمة
        const phi = (j / capRows) * phiE, rr = Math.sin(phi), peak = j === capRows && a < 0.3 ? 0.35 * (1 - a / 0.3) : 0;
        col.push(ghutra.v(HC.x + HR.x * rr * s, HC.y + HR.y * Math.cos(phi) + peak * 0.3, HC.z + (c >= 0 ? HR.zf : HR.zb) * rr * c + peak, i / seg, j / (capRows + drapeRows), { Head: 1 }));
      }
      const rE = Math.sin(phiE), xe = HR.x * rE * s, ze = HC.z + (c >= 0 ? HR.zf : HR.zb) * rE * c, r0 = Math.hypot(xe, ze - 0), yb = endY(th);
      for (let j = 1; j <= drapeRows; j++) { // القماش المنسدل على الجانبين والخلف
        const t = j / drapeRows, y = lerp(ye, yb, t);
        const drop = r0 + 0.5 + 1.3 * sstep(ye, ye - 9, y);                       // ينسدل شبه عمودي من حافة القبة
        const sh = coatR(th, y) + 1.15;                                          // ثم يستقر فوق الكتفين والبالطو
        let r = lerp(drop, Math.max(drop, sh), sstep(124, 113, y));
        r += sstep(ye - 3, ye - 20, y) * (0.75 * Math.sin(th * 9 + 0.6) + 0.45 * Math.sin(th * 17));  // طيّات القماش
        const fr = a < OPEN + 0.22 ? 1 - (a - OPEN) / 0.22 : 0;                    // الحافتان الأماميتان تميلان قليلًا للداخل
        const thd = th - Math.sign(th) * fr * 0.1 * sstep(ye, yb, y) * 0;
        col.push(ghutra.v(r * Math.sin(thd), y, r * Math.cos(thd) + (c < 0 ? -0.3 : 0), i / seg, (capRows + j) / (capRows + drapeRows), headW(y)));
      }
      grid.push({ col, open: a < OPEN });
    }
    for (let i = 0; i < seg; i++) {
      const A = grid[i], B = grid[i + 1];
      for (let j = 0; j < capRows; j++) ghutra.quad(A.col[j], A.col[j + 1], B.col[j + 1], B.col[j]);
      if (!A.open && !B.open) for (let j = capRows; j < capRows + drapeRows; j++) ghutra.quad(A.col[j], A.col[j + 1], B.col[j + 1], B.col[j]);
    }
  }
  const ghutraMat = new THREE.MeshStandardMaterial({ name: 'ghutra', color: 0xfcfcfa, roughness: 0.95, side: THREE.DoubleSide });
  addSkinned(ghutra.geo(), ghutraMat, 'ghutra');
  const agal = new Cloth();
  { // عقال من حلقتين + خيطان متدليان من الخلف
    const torus = (cy, tilt, rr) => {
      const seg = 40, tub = 8, rows = [];
      for (let i = 0; i <= seg; i++) {
        const th = (i / seg) * 2 * Math.PI, s = Math.sin(th), c = Math.cos(th), row = [];
        const phi = Math.acos(Math.max(-1, Math.min(1, (cy - HC.y) / HR.y))), k = Math.sin(phi) * 1.035;
        const cx = HR.x * k * s, cz = HC.z + (c >= 0 ? HR.zf : HR.zb) * k * c, ccy = cy + (cz - HC.z) * tilt, n = new THREE.Vector3(cx, 0, cz - HC.z).normalize();
        for (let j = 0; j <= tub; j++) { const t = (j / tub) * 2 * Math.PI; row.push(agal.v(cx + n.x * Math.cos(t) * rr, ccy + Math.sin(t) * rr, cz + n.z * Math.cos(t) * rr, i / seg, j / tub, { Head: 1 })); }
        rows.push(row);
      }
      for (let i = 0; i < seg; i++) for (let j = 0; j < tub; j++) agal.quad(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
    };
    torus(140.3, 0.085, 0.72); torus(139.0, 0.085, 0.72);
    for (const sx of [-1.1, 1.1]) {
      const seg = 6, rows = [];
      for (let j = 0; j <= 9; j++) { const y = lerp(139.2, 111, j / 9), z = -9.4 - 2.6 * sstep(139, 120, y) - 0.6 * sstep(120, 111, y), rr = j === 9 ? 0.75 : 0.26, row = []; for (let i = 0; i <= seg; i++) { const t = (i / seg) * 2 * Math.PI; row.push(agal.v(sx + Math.cos(t) * rr, y, z + Math.sin(t) * rr, 0, 0, headW(y))); } rows.push(row); }
      for (let j = 0; j < 9; j++) for (let i = 0; i < seg; i++) agal.quad(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]);
    }
  }
  addSkinned(agal.geo(), new THREE.MeshStandardMaterial({ name: 'agal', color: 0x0e0e10, roughness: 0.82 }), 'agal');

  // ——— 6) الحركات: نقل الدوران من هيكل البالغ إلى الطفل + حركة الجذر مصغّرة وفي المكان ———
  const clips = [], speeds = {};
  const facial = /Eyebrow|Nose|Eye|Jaw|Tongue|Mouth|Lip|Masseter|Caninus|Cheek/;
  const resample = (tr, t0, t1, fps) => { const n = Math.round((t1 - t0) * fps) + 1, size = tr.getValueSize(), times = new Float32Array(n), vals = new Float32Array(n * size), it = tr.createInterpolant(); for (let i = 0; i < n; i++) { times[i] = i / fps; vals.set(it.evaluate(Math.min(t0 + i / fps, tr.times[tr.times.length - 1])), i * size); } return new tr.constructor(tr.name, times, vals); };
  for (const [file, name, t0, t1, fps] of opts.clips || []) {
    const a = await loadFBX(file), c = a.animations[0], tracks = [], helper = c.tracks.find((t) => t.name === 'MotionExtractionHelper.position');
    for (const t of c.tracks) {
      const [node, prop] = t.name.split('.'); if (!node.startsWith('Bip01')) continue;
      const bn = node.replace('Bip01', 'Bip02'), short = bn.replace('Bip02_', ''); if (!(short in boneIdx) && bn !== 'Bip02') continue;
      if (prop === 'quaternion' && !facial.test(short)) tracks.push(new THREE.QuaternionKeyframeTrack(bn + '.quaternion', Array.from(t.times), Array.from(t.values)));
      if (prop === 'position' && bn === 'Bip02') {
        const sc = 70.7 / 89.5, v = Array.from(t.values), y0 = 89.5;
        for (let i = 0; i < t.times.length; i++) { const hx = helper ? helper.values[i * 3] : 0, hz = helper ? helper.values[i * 3 + 2] : 0; v[i * 3] = (v[i * 3] - hx) * sc; v[i * 3 + 1] = 70.7 + (v[i * 3 + 1] - y0) * sc; v[i * 3 + 2] = (v[i * 3 + 2] - hz) * sc; }
        tracks.push(new THREE.VectorKeyframeTrack('Bip02.position', Array.from(t.times), v));
        if (helper) { const n = helper.times.length; speeds[name] = (Math.hypot(helper.values[(n - 1) * 3] - helper.values[0], helper.values[(n - 1) * 3 + 2] - helper.values[2]) * sc) / (helper.times[n - 1] - helper.times[0]); }
      }
    }
    const cut = fps ? tracks.map((t) => resample(t, +t0, +t1, +fps)) : tracks;   // مقطع مختصر بمعدل أقل لتصغير الملف
    const clip = new THREE.AnimationClip(name, fps ? +t1 - +t0 : c.duration, cut); clip.optimize(); clips.push(clip);
  }
  root.userData = { speeds, height: 143.4 }; root.coatURL = coatTex.image.toDataURL('image/jpeg', 0.9); console.log('measure', JSON.stringify({ hip0, hip, sh0, sh }));
  return { root, skeleton, clips, speeds, BP, names };
}

export function exportGLB(root, clips) {
  return new Promise((res, rej) => new GLTFExporter().parse(root, (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); res(btoa(s)); }, rej, { binary: true, animations: clips, onlyVisible: false }));
}
