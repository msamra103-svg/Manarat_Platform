// بناء معمل العلوم المدرسي: الغرفة، الأثاث، النوافذ، السبورة الذكية، خزانة الأدوات، الإضاءة.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { M, canvasTex, floorTex, floorRough, wallTex, ceilingTex, epoxyTex, matTex, skyTex, textTex, drawText, roundRect, FONT, SCHOOL } from './textures.js';

export const ROOM = { W: 9, D: 7, H: 3.1 };
export const BENCH = { x: 0, z: -0.4, top: 0.9, w: 1.9, d: 0.9 };
export const MAT = { w: 1.4, d: 0.7 };
export const CAB = { x: 4.5 - 0.25, z: -0.6, w: 1.75, shelfY: [1.27, 0.8], cols: 5, cell: 0.335 };
export const EYE = 1.55;

const S = (o) => new THREE.MeshStandardMaterial(o);

function mesh(geo, mat, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = o.cast !== false; m.receiveShadow = o.receive !== false;
  if (o.ry) m.rotation.y = o.ry;
  if (o.rx) m.rotation.x = o.rx;
  if (o.rz) m.rotation.z = o.rz;
  return m;
}
const box = (w, h, d, mat, x, y, z, o) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z, o);
const rbox = (w, h, d, mat, x, y, z, r = 0.01, o) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat, x, y, z, o);
const cyl = (r1, r2, h, mat, x, y, z, seg = 20, o) => mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat, x, y, z, o);

function buildBench(g, cx, cz, mats, withMat) {
  const { w, d, top } = BENCH;
  const b = new THREE.Group(); b.position.set(cx, 0, cz);
  b.add(rbox(w, 0.04, d, mats.epoxy, 0, top - 0.02, 0, 0.008));
  // هيكل معدني وأدراج خشبية
  b.add(box(w - 0.12, 0.14, d - 0.1, mats.wood, 0, top - 0.11, 0));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.add(box(0.05, top - 0.18, 0.05, mats.metal, sx * (w / 2 - 0.07), (top - 0.18) / 2, sz * (d / 2 - 0.07)));
  b.add(box(w - 0.2, 0.03, 0.03, mats.metal, 0, 0.18, d / 2 - 0.07));
  b.add(box(w - 0.2, 0.03, 0.03, mats.metal, 0, 0.18, -d / 2 + 0.07));
  // واجهات الأدراج (جهة الطالب)
  for (const sx of [-1, 1]) {
    b.add(box(0.5, 0.1, 0.012, mats.white, sx * 0.4, top - 0.11, d / 2 - 0.045));
    b.add(cyl(0.006, 0.006, 0.12, M.steel, sx * 0.4, top - 0.11, d / 2 - 0.03, 10, { rz: Math.PI / 2 }));
  }
  if (withMat) {
    const mat = mesh(new THREE.PlaneGeometry(MAT.w, MAT.d), mats.mat, 0, top + 0.0015, 0, { rx: -Math.PI / 2, cast: false });
    b.add(mat);
    b.add(box(MAT.w + 0.012, 0.002, MAT.d + 0.012, S({ color: 0x1f3835, roughness: 0.9 }), 0, top + 0.0001, 0, { cast: false }));
  }
  g.add(b);
  return b;
}

function buildStool(g, x, z, mats) {
  const s = new THREE.Group(); s.position.set(x, 0, z);
  s.add(cyl(0.17, 0.17, 0.035, mats.stoolSeat, 0, 0.62, 0, 28));
  s.add(cyl(0.02, 0.02, 0.6, M.steel, 0, 0.31, 0, 12));
  s.add(cyl(0.13, 0.13, 0.012, M.steel, 0, 0.26, 0, 24));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; s.add(box(0.26, 0.022, 0.03, M.steelDark, Math.cos(a) * 0.13, 0.03, Math.sin(a) * 0.13, { ry: -a })); }
  g.add(s);
}

function flask(g, x, y, z, scale = 1, tint = 0x9fd3e6, fill = 0.4) {
  const pts = [[0.0, 0], [0.045, 0], [0.05, 0.01], [0.016, 0.085], [0.014, 0.13], [0.018, 0.135]].map((p) => new THREE.Vector2(p[0] * scale, p[1] * scale));
  const f = mesh(new THREE.LatheGeometry(pts, 20), M.glass, x, y, z, { cast: false });
  f.renderOrder = 3; g.add(f);
  if (fill > 0) {
    const lp = [[0.0, 0.003], [0.044, 0.003], [0.047, 0.012], [0.05 - 0.034 * fill, 0.085 * fill + 0.004], [0, 0.085 * fill + 0.004]].map((p) => new THREE.Vector2(p[0] * scale, p[1] * scale));
    g.add(mesh(new THREE.LatheGeometry(lp, 16), S({ color: tint, roughness: 0.1, transparent: true, opacity: 0.7 }), x, y, z, { cast: false }));
  }
}
function beaker(g, x, y, z, scale = 1) {
  const pts = [[0, 0], [0.036, 0], [0.038, 0.004], [0.038, 0.09], [0.041, 0.094]].map((p) => new THREE.Vector2(p[0] * scale, p[1] * scale));
  const f = mesh(new THREE.LatheGeometry(pts, 20), M.glass, x, y, z, { cast: false }); f.renderOrder = 3; g.add(f);
}

export function buildRoom(scene) {
  const g = new THREE.Group(); scene.add(g);
  const { W, D, H } = ROOM;
  const mats = {
    floor: S({ map: floorTex(), roughnessMap: floorRough(), roughness: 0.7, metalness: 0.0, envMapIntensity: 0.7 }),
    wall: S({ map: wallTex(), roughness: 0.92 }),
    ceiling: S({ map: ceilingTex(), roughness: 0.95 }),
    epoxy: S({ map: epoxyTex(), roughness: 0.62, envMapIntensity: 0.4 }),
    mat: S({ map: matTex(), roughness: 0.82 }),
    wood: M.woodLight, white: M.white, metal: M.metalPaint,
    stoolSeat: S({ color: 0x2b3940, roughness: 0.6 }),
    frame: S({ color: 0xd6dadc, roughness: 0.35, metalness: 0.7 }),
    trim: S({ color: 0x8a1538, roughness: 0.55 }),
    skirting: S({ color: 0x59636a, roughness: 0.6 }),
  };

  // ——— الأرضية والسقف ———
  g.add(mesh(new THREE.PlaneGeometry(W, D), mats.floor, 0, 0, 0, { rx: -Math.PI / 2, cast: false }));
  g.add(mesh(new THREE.PlaneGeometry(W, D), mats.ceiling, 0, H, 0, { rx: Math.PI / 2, cast: false, receive: false }));

  // ——— الجدران ———
  const wallT = 0.16;
  const wallSeg = (w, h, x, y, z, ry = 0) => g.add(box(w, h, wallT, mats.wall, x, y, z, { ry }));
  // الأمامي (z = -D/2) والخلفي مع فتحة الباب
  wallSeg(W + wallT * 2, H, 0, H / 2, -D / 2 - wallT / 2);
  const doorX = 2.6, doorW = 1.0, doorH = 2.12;
  wallSeg(doorX - doorW / 2 + W / 2, H, (-W / 2 + doorX - doorW / 2) / 2, H / 2, D / 2 + wallT / 2);
  wallSeg(W / 2 - doorX - doorW / 2 + wallT, H, (doorX + doorW / 2 + W / 2 + wallT) / 2, H / 2, D / 2 + wallT / 2);
  wallSeg(doorW, H - doorH, doorX, doorH + (H - doorH) / 2, D / 2 + wallT / 2);
  // الأيمن (x = +W/2)
  wallSeg(D, H, W / 2 + wallT / 2, H / 2, 0, Math.PI / 2);
  // الأيسر مع ثلاث نوافذ
  const winZ = [-2.1, 0, 2.1], winW = 1.55, sill = 0.95, winTop = 2.5;
  const lx = -W / 2 - wallT / 2;
  g.add(box(wallT, sill, D, mats.wall, lx, sill / 2, 0));
  g.add(box(wallT, H - winTop, D, mats.wall, lx, winTop + (H - winTop) / 2, 0));
  const edges = [-D / 2, ...winZ.flatMap((z) => [z - winW / 2, z + winW / 2]), D / 2];
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i], b = edges[i + 1];
    g.add(box(wallT, winTop - sill, b - a, mats.wall, lx, (sill + winTop) / 2, (a + b) / 2));
  }
  // السماء والفناء خلف النوافذ
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(D + 6, 5.2), new THREE.MeshBasicMaterial({ map: skyTex(), color: new THREE.Color(2.3, 2.3, 2.3), fog: false }));
  sky.position.set(-W / 2 - 2.4, 2.0, 0); sky.rotation.y = Math.PI / 2; g.add(sky);
  for (const z of winZ) {
    const wg = new THREE.Group(); wg.position.set(-W / 2, 0, z); g.add(wg);
    const fh = winTop - sill;
    wg.add(box(0.06, 0.05, winW, mats.frame, 0, sill + 0.025, 0)); wg.add(box(0.06, 0.05, winW, mats.frame, 0, winTop - 0.025, 0));
    wg.add(box(0.06, fh, 0.05, mats.frame, 0, sill + fh / 2, -winW / 2 + 0.025)); wg.add(box(0.06, fh, 0.05, mats.frame, 0, sill + fh / 2, winW / 2 - 0.025));
    wg.add(box(0.05, fh, 0.04, mats.frame, 0, sill + fh / 2, 0));
    wg.add(box(0.05, 0.04, winW, mats.frame, 0, sill + fh * 0.68, 0));
    const glass = mesh(new THREE.PlaneGeometry(winW, fh), M.glassTint, -0.01, sill + fh / 2, 0, { ry: Math.PI / 2, cast: false, receive: false }); glass.renderOrder = 2; wg.add(glass);
    wg.add(box(0.2, 0.035, winW + 0.1, mats.white, 0.07, sill - 0.01, 0));
  }
  // شريط الهوية العنّابي وإزار الأرضية
  const band = (w, x, z, ry) => { g.add(box(w, 0.07, 0.012, mats.trim, x, 1.02, z, { ry, cast: false })); g.add(box(w, 0.09, 0.014, mats.skirting, x, 0.045, z, { ry, cast: false })); };
  band(W, 0, -D / 2 + 0.007, 0); band(D, W / 2 - 0.007, 0, Math.PI / 2);
  band(doorX - doorW / 2 + W / 2, (-W / 2 + doorX - doorW / 2) / 2, D / 2 - 0.007, 0);

  // ——— الباب ———
  const door = new THREE.Group(); door.position.set(doorX, 0, D / 2 + 0.02); g.add(door);
  door.add(box(doorW - 0.04, doorH - 0.02, 0.05, S({ map: M.woodLight.map, color: 0xcfd6d8, roughness: 0.5 }), 0, doorH / 2, 0));
  door.add(box(0.16, 0.7, 0.056, M.glassTint, -0.25, 1.5, 0, { cast: false }));
  door.add(box(0.03, 0.14, 0.03, M.steel, 0.38, 1.02, -0.045)); door.add(box(0.12, 0.022, 0.022, M.steel, 0.33, 1.05, -0.07));
  for (const sx of [-1, 1]) door.add(box(0.06, doorH, 0.2, mats.frame, sx * (doorW / 2 + 0.01), doorH / 2, -0.02));
  door.add(box(doorW + 0.14, 0.06, 0.2, mats.frame, 0, doorH + 0.03, -0.02));

  // ——— الإضاءة السقفية ———
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6e6, emissiveIntensity: 2.6, roughness: 0.6 });
  for (const px of [-2.7, 0, 2.7]) for (const pz of [-1.9, 0.3, 2.3]) {
    g.add(box(1.2, 0.02, 0.32, panelMat, px, H - 0.012, pz, { cast: false, receive: false }));
    g.add(box(1.26, 0.03, 0.38, mats.frame, px, H - 0.004, pz, { cast: false, receive: false }));
  }

  // ——— السبورة الذكية (تعرض المهمة) ———
  const board = new THREE.Group(); board.position.set(0.2, 1.6, -D / 2 + 0.05); g.add(board);
  const bw = 2.3, bh = bw * 9 / 16;
  board.add(rbox(bw + 0.1, bh + 0.1, 0.05, M.plasticDark, 0, 0, 0, 0.012));
  const boardTex = canvasTex(1280, 720, (c, w, h) => { c.fillStyle = '#0f2a33'; c.fillRect(0, 0, w, h); }, { aniso: 16 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshStandardMaterial({ map: boardTex, emissiveMap: boardTex, emissive: 0xffffff, emissiveIntensity: 0.85, roughness: 0.3, color: 0x111111 }));
  screen.position.z = 0.027; board.add(screen);
  board.add(box(bw * 0.5, 0.03, 0.08, M.plasticGrey, 0, -bh / 2 - 0.07, 0.03));

  // ساعة الجدار (تعمل بالوقت الحقيقي)
  const clock = new THREE.Group(); clock.position.set(2.15, 2.35, -D / 2 + 0.03); g.add(clock);
  clock.add(cyl(0.17, 0.17, 0.03, M.plasticDark, 0, 0, 0, 40, { rx: Math.PI / 2 }));
  const face = canvasTex(256, 256, (c, w) => {
    c.fillStyle = '#fbfbf8'; c.beginPath(); c.arc(w / 2, w / 2, w / 2, 0, 6.283); c.fill();
    c.strokeStyle = '#1c2529';
    for (let i = 0; i < 60; i++) { const a = (i / 60) * 6.283, r1 = i % 5 ? 114 : 100; c.lineWidth = i % 5 ? 2 : 6; c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * r1, w / 2 + Math.sin(a) * r1); c.lineTo(w / 2 + Math.cos(a) * 120, w / 2 + Math.sin(a) * 120); c.stroke(); }
  });
  const cf = new THREE.Mesh(new THREE.CircleGeometry(0.155, 40), new THREE.MeshStandardMaterial({ map: face, roughness: 0.5 })); cf.position.z = 0.016; clock.add(cf);
  const hand = (len, wid, col) => { const p = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(wid, len, 0.004), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })); m.position.y = len / 2 - 0.015; p.add(m); p.position.z = 0.02; clock.add(p); return p; };
  const hH = hand(0.085, 0.012, 0x1c2529), hM = hand(0.125, 0.008, 0x1c2529), hS = hand(0.135, 0.003, 0x8a1538);

  // لوحة اسم المعمل
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.3), new THREE.MeshStandardMaterial({ map: textTex([{ t: 'معمل العلوم', size: 84, weight: 700, color: '#ffffff' }, { t: 'مدرسة أبو عبيدة الإعدادية للبنين', size: 50, weight: 500, color: '#f3d9e0' }], { w: 1024, h: 205, bg: SCHOOL.maroon, radius: 18, ys: [0.36, 0.76] }), roughness: 0.5 }));
  sign.position.set(-2.45, 2.42, -D / 2 + 0.012); g.add(sign);

  // ملصق قواعد السلامة
  const safety = canvasTex(512, 720, (c, w, h) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#12303A'; c.fillRect(0, 0, w, 110);
    c.direction = 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `700 54px ${FONT}`; c.fillStyle = '#fff'; c.fillText('قواعد السلامة في المعمل', w / 2, 58);
    const rules = ['صِل الدائرة ثم راجعها قبل إغلاق المفتاح.', 'لا توصّل قطبي البطارية بسلك مباشرة.', 'افصل المصدر قبل تعديل التوصيلات.', 'أعد الأدوات إلى أماكنها بعد الانتهاء.'];
    rules.forEach((r, i) => {
      const y = 190 + i * 132;
      c.fillStyle = i === 1 ? '#D23B2E' : '#1F9D6B'; c.beginPath(); c.arc(w - 62, y, 30, 0, 6.283); c.fill();
      c.fillStyle = '#fff'; c.font = `700 36px ${FONT}`; c.fillText(String(i + 1), w - 62, y + 2);
      c.fillStyle = '#12303A'; c.font = `500 30px ${FONT}`; c.textAlign = 'right';
      wrapText(c, r, w - 110, y, w - 140, 40); c.textAlign = 'center';
    });
  });
  const sp = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.87), new THREE.MeshStandardMaterial({ map: safety, roughness: 0.6 }));
  sp.position.set(W / 2 - 0.012, 1.72, 1.02); sp.rotation.y = -Math.PI / 2; g.add(sp);
  g.add(box(0.012, 0.91, 0.66, M.plasticDark, W / 2 - 0.004, 1.72, 1.02, { cast: false }));

  // ملصق الدائرة الكهربائية بالرموز (مرجع بصري)
  const symb = canvasTex(720, 512, (c, w, h) => {
    c.fillStyle = '#fbfbf6'; c.fillRect(0, 0, w, h);
    c.fillStyle = SCHOOL.maroon; c.fillRect(0, 0, w, 86);
    c.direction = 'rtl'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = `700 46px ${FONT}`; c.fillText('رموز الدائرة الكهربائية', w / 2, 46);
    c.strokeStyle = '#12303A'; c.lineWidth = 5; c.fillStyle = '#12303A'; c.font = `500 30px ${FONT}`;
    const cell = (x, y, label, draw) => { c.save(); c.translate(x, y); c.beginPath(); c.moveTo(-70, 0); c.lineTo(-24, 0); c.moveTo(24, 0); c.lineTo(70, 0); c.stroke(); draw(); c.restore(); c.fillText(label, x, y + 66); };
    cell(150, 190, 'بطارية', () => { c.beginPath(); c.moveTo(-24, -30); c.lineTo(-24, 30); c.stroke(); c.lineWidth = 9; c.beginPath(); c.moveTo(-8, -16); c.lineTo(-8, 16); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(8, -30); c.lineTo(8, 30); c.stroke(); c.lineWidth = 9; c.beginPath(); c.moveTo(24, -16); c.lineTo(24, 16); c.stroke(); c.lineWidth = 5; });
    cell(360, 190, 'مصباح', () => { c.beginPath(); c.arc(0, 0, 24, 0, 6.283); c.stroke(); c.beginPath(); c.moveTo(-17, -17); c.lineTo(17, 17); c.moveTo(17, -17); c.lineTo(-17, 17); c.stroke(); });
    cell(570, 190, 'مفتاح', () => { c.beginPath(); c.arc(-24, 0, 5, 0, 6.283); c.arc(24, 0, 5, 0, 6.283); c.fill(); c.beginPath(); c.moveTo(-24, 0); c.lineTo(20, -24); c.stroke(); });
    cell(150, 380, 'مقاومة', () => { c.strokeRect(-24, -12, 48, 24); });
    cell(360, 380, 'أميتر', () => { c.beginPath(); c.arc(0, 0, 24, 0, 6.283); c.stroke(); c.font = `700 30px ${FONT}`; c.fillText('A', 0, 2); c.font = `500 30px ${FONT}`; });
    cell(570, 380, 'فولتميتر', () => { c.beginPath(); c.arc(0, 0, 24, 0, 6.283); c.stroke(); c.font = `700 30px ${FONT}`; c.fillText('V', 0, 2); c.font = `500 30px ${FONT}`; });
  });
  const sy = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.7), new THREE.MeshStandardMaterial({ map: symb, roughness: 0.6 }));
  sy.position.set(-2.45, 1.72, -D / 2 + 0.012); g.add(sy);
  g.add(box(1.02, 0.74, 0.012, M.plasticDark, -2.45, 1.72, -D / 2 + 0.004, { cast: false }));

  // ——— الطاولات والمقاعد ———
  const mainBench = buildBench(g, BENCH.x, BENCH.z, mats, true);
  const others = [[-2.75, -0.4], [-2.75, 1.95], [0, 1.95]];
  for (const [x, z] of others) {
    const ob = buildBench(g, x, z, mats, false);
    buildStool(g, x - 0.45, z + 0.72, mats); buildStool(g, x + 0.45, z + 0.72, mats);
    // صندوق عدة مغلق وكأس زجاجي للحياة في المشهد
    ob.add(rbox(0.32, 0.09, 0.22, M.plasticBlue, -0.5, BENCH.top + 0.045, -0.1, 0.012));
    ob.add(box(0.1, 0.012, 0.03, M.plasticDark, -0.5, BENCH.top + 0.094, -0.1));
    beaker(ob, 0.55, BENCH.top, 0.1, 1.1); flask(ob, 0.35, BENCH.top, -0.15, 1, 0x9fd3e6, 0.45);
  }
  buildStool(g, BENCH.x + 1.15, BENCH.z + 0.75, mats);

  // ——— مكتب المعلم ———
  const desk = new THREE.Group(); desk.position.set(-2.9, 0, -2.55); g.add(desk);
  desk.add(rbox(1.5, 0.035, 0.7, mats.wood, 0, 0.75, 0, 0.008));
  desk.add(box(1.4, 0.6, 0.03, mats.white, 0, 0.42, -0.3)); desk.add(box(0.03, 0.73, 0.64, mats.white, -0.7, 0.365, 0)); desk.add(box(0.03, 0.73, 0.64, mats.white, 0.7, 0.365, 0));
  desk.add(rbox(0.34, 0.016, 0.24, M.metalPaint, 0.2, 0.776, 0.05, 0.006));
  const lap = rbox(0.34, 0.22, 0.012, M.metalPaint, 0.2, 0.88, -0.075, 0.006); lap.rotation.x = -0.25; desk.add(lap);
  desk.add(rbox(0.22, 0.03, 0.3, M.maroon, -0.4, 0.785, 0, 0.004)); desk.add(rbox(0.21, 0.025, 0.29, M.plasticBlue, -0.39, 0.812, 0.01, 0.004));

  // ——— حوض وخزائن سفلية (الجدار الخلفي يسارًا) ———
  const sinkG = new THREE.Group(); sinkG.position.set(-2.6, 0, D / 2 - 0.33); g.add(sinkG);
  sinkG.add(box(3.4, 0.86, 0.6, mats.white, 0, 0.43, 0)); sinkG.add(rbox(3.46, 0.04, 0.66, mats.epoxy, 0, 0.88, 0, 0.006));
  for (let i = 0; i < 6; i++) { sinkG.add(box(0.5, 0.7, 0.012, S({ color: 0xdfe5e6, roughness: 0.5 }), -1.4 + i * 0.56, 0.44, -0.305)); sinkG.add(box(0.012, 0.14, 0.02, M.steel, -1.2 + i * 0.56, 0.62, -0.318)); }
  sinkG.add(box(0.5, 0.012, 0.36, M.steel, 0.9, 0.901, 0)); sinkG.add(box(0.44, 0.02, 0.3, M.steelDark, 0.9, 0.895, 0, { cast: false }));
  sinkG.add(cyl(0.012, 0.012, 0.26, M.chrome, 0.9, 1.03, 0.22, 12));
  const spout = mesh(new THREE.TorusGeometry(0.07, 0.011, 10, 20, Math.PI), M.chrome, 0.9, 1.16, 0.15, { ry: Math.PI / 2 }); sinkG.add(spout);
  beaker(sinkG, -0.2, 0.9, 0.05, 1.3); flask(sinkG, -0.5, 0.9, 0.1, 1.2, 0xe6c35a, 0.5); flask(sinkG, -0.75, 0.9, -0.05, 0.9, 0x9fd3e6, 0.3);

  // ——— خزانة زجاجية للأدوات الزجاجية (الجدار الأيمن) ———
  const gc = new THREE.Group(); gc.position.set(W / 2 - 0.22, 0, 2.25); g.add(gc);
  gc.add(box(0.42, 2.0, 1.3, mats.white, 0, 1.0, 0));
  gc.add(box(0.02, 1.1, 1.22, S({ color: 0x9aa7ad, roughness: 0.8 }), -0.2, 1.4, 0, { cast: false }));
  for (const y of [0.9, 1.27, 1.63]) { gc.add(box(0.36, 0.018, 1.22, mats.white, -0.03, y, 0)); for (let i = 0; i < 5; i++) { const zz = -0.48 + i * 0.24; if ((i + Math.round(y * 10)) % 2) flask(gc, -0.08, y + 0.009, zz, 1.05, [0x9fd3e6, 0xe6c35a, 0xa6d9a0][i % 3], 0.3 + (i % 3) * 0.15); else beaker(gc, -0.08, y + 0.009, zz, 1.1); } }
  const gd = mesh(new THREE.PlaneGeometry(1.24, 1.14), M.glassTint, -0.215, 1.4, 0, { ry: -Math.PI / 2, cast: false, receive: false }); gd.renderOrder = 4; gc.add(gd);
  gc.add(box(0.02, 1.16, 0.03, mats.frame, -0.215, 1.4, 0)); gc.add(box(0.014, 0.16, 0.014, M.steel, -0.232, 1.3, 0.05)); gc.add(box(0.014, 0.16, 0.014, M.steel, -0.232, 1.3, -0.05));
  // طفاية حريق قرب الباب
  const ex = new THREE.Group(); ex.position.set(W / 2 - 0.14, 0, 3.05); g.add(ex);
  ex.add(cyl(0.065, 0.065, 0.4, S({ color: 0xc1201c, roughness: 0.3 }), 0, 1.0, 0, 20)); ex.add(mesh(new THREE.SphereGeometry(0.065, 20, 12, 0, 6.283, 0, Math.PI / 2), S({ color: 0xc1201c, roughness: 0.3 }), 0, 1.2, 0));
  ex.add(cyl(0.02, 0.025, 0.06, M.plasticBlack, 0, 1.28, 0, 12)); ex.add(box(0.03, 0.02, 0.1, M.plasticBlack, 0, 1.32, -0.03));

  // ——— خزانة الأدوات (مفتوحة الأرفف) ———
  const cab = new THREE.Group(); cab.position.set(CAB.x, 0, CAB.z); g.add(cab);
  const cw = CAB.w, cd = 0.46;
  cab.add(box(cd, 0.66, cw, mats.white, 0, 0.33, 0));
  for (const s of [-1, 1]) { cab.add(box(0.012, 0.56, cw / 2 - 0.03, S({ color: 0xdfe5e6, roughness: 0.5 }), -cd / 2 - 0.004, 0.34, s * cw / 4)); cab.add(box(0.014, 0.16, 0.016, M.steel, -cd / 2 - 0.016, 0.5, s * 0.06)); }
  for (const s of [-1, 1]) cab.add(box(cd, 1.5, 0.03, mats.wood, 0, 0.66 + 0.75, s * (cw / 2 - 0.015)));
  cab.add(box(0.02, 1.5, cw, S({ color: 0xf1efe8, roughness: 0.9 }), cd / 2 - 0.01, 1.41, 0, { cast: false }));
  cab.add(box(cd, 0.03, cw, mats.wood, 0, 2.16, 0));
  for (const y of [0.675, CAB.shelfY[1] - 0.012, CAB.shelfY[0] - 0.012, 1.74]) cab.add(box(cd - 0.02, 0.024, cw - 0.06, mats.wood, 0, y, 0));
  // صناديق تخزين علوية
  for (let i = 0; i < 4; i++) cab.add(rbox(0.3, 0.2, 0.34, [M.plasticBlue, M.plasticGrey, M.maroon, M.plasticGrey][i], 0.02, 1.86, -0.6 + i * 0.4, 0.012));
  const cabSign = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.15), new THREE.MeshStandardMaterial({ map: textTex([{ t: 'خزانة أدوات الكهرباء', size: 64, weight: 700, color: '#ffffff' }], { w: 768, h: 128, bg: SCHOOL.ink, radius: 16 }), roughness: 0.5 }));
  cabSign.position.set(-cd / 2 - 0.002, 2.165 + 0.11, 0); cabSign.rotation.y = -Math.PI / 2; cab.add(cabSign);
  cab.add(box(0.02, 0.19, 0.94, M.plasticDark, -cd / 2 + 0.01, 2.275, 0));

  // ——— الإضاءة ———
  const hemi = new THREE.HemisphereLight(0xe6f1ff, 0xa89c8a, 0.66); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.4);
  sun.position.set(-9, 6.2, -2.4); sun.target.position.set(0, 0, 0.3); scene.add(sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -5.5, right: 5.5, top: 5, bottom: -5, near: 2, far: 20 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  const benchLight = new THREE.SpotLight(0xfff7ea, 10, 6, 0.62, 0.75, 1.6);
  benchLight.position.set(BENCH.x - 0.25, H - 0.05, BENCH.z + 0.25); benchLight.target.position.set(BENCH.x, BENCH.top, BENCH.z); scene.add(benchLight, benchLight.target);
  benchLight.castShadow = true; benchLight.shadow.mapSize.set(2048, 2048); benchLight.shadow.camera.near = 1.2; benchLight.shadow.camera.far = 3.4; benchLight.shadow.bias = -0.0002; benchLight.shadow.normalBias = 0.004;
  const cabLight = new THREE.PointLight(0xfff3e0, 0.75, 3.2, 2); cabLight.position.set(CAB.x - 0.75, 1.75, CAB.z); scene.add(cabLight);

  // ——— خلايا الخزانة: مواضع الأدوات المعروضة ———
  const cells = [];
  for (let r = 0; r < 2; r++) for (let c = 0; c < CAB.cols; c++) {
    cells.push({ row: r, col: c, pos: new THREE.Vector3(CAB.x - 0.03, CAB.shelfY[r], CAB.z + (c - (CAB.cols - 1) / 2) * CAB.cell), labelPos: new THREE.Vector3(CAB.x - cd / 2 - 0.004, CAB.shelfY[r] - 0.045, CAB.z + (c - (CAB.cols - 1) / 2) * CAB.cell) });
  }

  // ——— حواجز الحركة ———
  const colliders = [];
  const addCol = (x, z, w, d) => colliders.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2 });
  addCol(BENCH.x, BENCH.z, BENCH.w, BENCH.d); for (const [x, z] of others) addCol(x, z, BENCH.w, BENCH.d);
  addCol(-2.9, -2.55, 1.5, 0.7); addCol(-2.6, D / 2 - 0.33, 3.5, 0.66); addCol(CAB.x, CAB.z, 0.5, CAB.w); addCol(W / 2 - 0.22, 2.25, 0.44, 1.3);

  const stations = {
    door: { pos: new THREE.Vector3(2.55, EYE, 2.75), look: new THREE.Vector3(0.3, 1.15, -1.4) },
    board: { pos: new THREE.Vector3(0.2, EYE, -1.55), look: new THREE.Vector3(0.2, 1.6, -3.5), label: 'لوحة المهمة', anchor: new THREE.Vector3(0.2, 2.45, -3.4) },
    cabinet: { pos: new THREE.Vector3(CAB.x - 1.42, 1.34, CAB.z), look: new THREE.Vector3(CAB.x, 1.1, CAB.z), label: 'خزانة الأدوات', anchor: new THREE.Vector3(CAB.x - 0.25, 2.5, CAB.z) },
    bench: { pos: new THREE.Vector3(BENCH.x, EYE, BENCH.z + 1.0), look: new THREE.Vector3(BENCH.x, BENCH.top, BENCH.z), label: 'طاولة العمل', anchor: new THREE.Vector3(BENCH.x, 1.45, BENCH.z) },
  };

  function setBoard(info) {
    const c = boardTex.userData.ctx, w = 1280, h = 720;
    c.fillStyle = '#0f2a33'; c.fillRect(0, 0, w, h);
    c.fillStyle = SCHOOL.maroon; c.fillRect(0, 0, w, 96);
    c.direction = 'rtl'; c.textBaseline = 'middle'; c.textAlign = 'right';
    c.fillStyle = '#fff'; c.font = `600 40px ${FONT}`; c.fillText('المعمل الافتراضي — الكهرباء', w - 40, 50);
    c.textAlign = 'left'; c.font = `500 30px ${FONT}`; c.fillStyle = '#f3d9e0'; c.fillText(info.tag || '', 40, 50);
    c.textAlign = 'right'; c.fillStyle = '#ffffff'; c.font = `700 68px ${FONT}`; c.fillText(info.title || '', w - 60, 188, w - 120);
    c.fillStyle = '#cfe3e8'; c.font = `400 38px ${FONT}`;
    let y = wrapText(c, info.brief || '', w - 60, 280, w - 130, 56);
    y += 34;
    (info.goals || []).slice(0, 4).forEach((gl) => {
      c.fillStyle = gl.done ? '#3fd39a' : '#E8A21C'; roundRect(c, w - 96, y - 18, 36, 36, 8); c.fill();
      if (gl.done) { c.strokeStyle = '#0f2a33'; c.lineWidth = 6; c.beginPath(); c.moveTo(w - 88, y); c.lineTo(w - 80, y + 9); c.lineTo(w - 67, y - 9); c.stroke(); }
      c.fillStyle = '#ffffff'; c.font = `500 36px ${FONT}`; y = wrapText(c, gl.text, w - 116, y, w - 190, 50) + 16;
    });
    boardTex.needsUpdate = true;
  }

  function update() {
    const d = new Date();
    const s = d.getSeconds(), m = d.getMinutes() + s / 60, hh = (d.getHours() % 12) + m / 60;
    hS.rotation.z = -(s / 60) * 6.283; hM.rotation.z = -(m / 60) * 6.283; hH.rotation.z = -(hh / 12) * 6.283;
  }

  return { group: g, mats, mainBench, colliders, stations, cells, setBoard, update, sun, benchLight, hemi, cabLight, panelMat };
}

export function wrapText(c, text, x, y, maxW, lh) {
  const words = String(text).split(' ');
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (c.measureText(t).width > maxW && line) { c.fillText(line, x, y); line = w; y += lh; } else line = t;
  }
  if (line) { c.fillText(line, x, y); y += lh; }
  return y;
}
