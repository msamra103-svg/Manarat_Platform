// خامات وملامس إجرائية — تُولَّد كلها داخل المشروع (لا أصول خارجية).
import * as THREE from 'three';

export const FONT = '"IBM Plex Sans Arabic", "Segoe UI", Tahoma, sans-serif';
export const SCHOOL = { maroon: '#8A1538', ink: '#12303A', paper: '#F3F6F7', amber: '#E8A21C', green: '#1F9D6B', red: '#D23B2E' };

let _seed = 1337;
export function rnd() { _seed = (_seed * 1664525 + 1013904223) >>> 0; return _seed / 4294967296; }
export function reseed(s) { _seed = s >>> 0; }

export function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(opts.repeat[0], opts.repeat[1]); }
  t.anisotropy = opts.aniso || 8;
  t.userData.canvas = c; t.userData.ctx = g;
  return t;
}

function speckle(g, w, h, n, colors, minR = 0.4, maxR = 1.4, alpha = 0.5) {
  for (let i = 0; i < n; i++) {
    g.globalAlpha = alpha * (0.4 + rnd() * 0.6);
    g.fillStyle = colors[(rnd() * colors.length) | 0];
    const r = minR + rnd() * (maxR - minR);
    g.beginPath(); g.arc(rnd() * w, rnd() * h, r, 0, 6.283); g.fill();
  }
  g.globalAlpha = 1;
}

export function floorTex() {
  reseed(11);
  return canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#8f9a9e'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 9000, ['#7f8b90', '#a3adb0', '#75828a', '#b3bbbd', '#8d877f'], 0.5, 2.2, 0.55);
    // فواصل بلاطات الفينيل
    g.strokeStyle = 'rgba(70,82,88,0.35)'; g.lineWidth = 2;
    for (let i = 0; i <= 2; i++) { const p = (i * w) / 2; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, h); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
  }, { repeat: [7.5, 5.8] });
}
export function floorRough() {
  reseed(12);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      g.globalAlpha = 0.12; g.fillStyle = rnd() > 0.5 ? '#8c8c8c' : '#505050';
      const x = rnd() * w, y = rnd() * h; g.beginPath(); g.ellipse(x, y, 20 + rnd() * 70, 8 + rnd() * 30, rnd() * 3, 0, 6.283); g.fill();
    }
    g.globalAlpha = 1;
  }, { repeat: [3, 2.4], srgb: false });
}

export function wallTex() {
  reseed(21);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#eef0ee'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 5000, ['#e4e7e4', '#f6f7f5', '#dfe3e0'], 0.6, 2.5, 0.35);
  }, { repeat: [4, 2] });
}

export function ceilingTex() {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#f2f3f1'; g.fillRect(0, 0, w, h);
    reseed(31); speckle(g, w, h, 2600, ['#d9dbd8', '#e6e8e5'], 0.5, 1.3, 0.5);
    g.strokeStyle = '#c9cdca'; g.lineWidth = 5; g.strokeRect(0, 0, w, h);
  }, { repeat: [15, 11.6] });
}

export function woodTex(base = '#d8b88a', dark = '#b08a55', seed = 41) {
  reseed(seed);
  return canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) {
      const y = rnd() * h; g.strokeStyle = dark; g.globalAlpha = 0.06 + rnd() * 0.16; g.lineWidth = 0.6 + rnd() * 2.4;
      g.beginPath(); g.moveTo(0, y);
      let yy = y; for (let x = 0; x <= w; x += 64) { yy += (rnd() - 0.5) * 9; g.lineTo(x, yy); }
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}

export function epoxyTex() {
  reseed(51);
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#2c3237'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 5200, ['#3a4147', '#23282c', '#454d53', '#50585e'], 0.4, 1.5, 0.6);
  }, { repeat: [3, 1.5] });
}

// سجادة العمل: شبكة سنتيمترية تساعد على ترتيب الأدوات
export function matTex() {
  return canvasTex(2048, 1024, (g, w, h) => {
    g.fillStyle = '#2e5a55'; g.fillRect(0, 0, w, h);
    reseed(61); speckle(g, w, h, 9000, ['#2a534e', '#32625c'], 0.5, 1.6, 0.5);
    const cm = w / 140; // السجادة 140 سم × 70 سم
    for (let i = 0; i <= 140; i++) {
      const major = i % 10 === 0, mid = i % 5 === 0;
      g.strokeStyle = major ? 'rgba(214,236,228,0.42)' : mid ? 'rgba(214,236,228,0.2)' : 'rgba(214,236,228,0.09)';
      g.lineWidth = major ? 2.6 : 1.4;
      g.beginPath(); g.moveTo(i * cm, 0); g.lineTo(i * cm, h); g.stroke();
      if (i <= 70) { g.beginPath(); g.moveTo(0, i * cm); g.lineTo(w, i * cm); g.stroke(); }
    }
    g.strokeStyle = 'rgba(214,236,228,0.5)'; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20);
  }, { aniso: 16 });
}

export function skyTex() {
  return canvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#8fc2ea'); gr.addColorStop(0.55, '#cfe6f5'); gr.addColorStop(0.72, '#f1ead8'); gr.addColorStop(1, '#d9cdb2');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    // أفق مبانٍ بعيدة في الضباب
    reseed(71);
    for (let layer = 0; layer < 2; layer++) {
      g.fillStyle = layer ? 'rgba(170,176,178,0.85)' : 'rgba(198,205,208,0.8)';
      let x = 0;
      while (x < w) { const bw = 30 + rnd() * 70, bh = 30 + rnd() * (layer ? 70 : 120); g.fillRect(x, h * 0.72 - bh, bw, bh + 4); x += bw + rnd() * 26; }
    }
    g.fillStyle = '#c9bd9f'; g.fillRect(0, h * 0.72, w, h * 0.28);
    // فناء المدرسة: نخيل مبسّط
    for (let i = 0; i < 0; i++) {
      const x = 60 + i * 170 + rnd() * 40, y = h * 0.78;
      g.strokeStyle = '#7a6a4c'; g.lineWidth = 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6, y - 120); g.stroke();
      g.strokeStyle = '#5d7d4a'; g.lineWidth = 5;
      for (let k = 0; k < 9; k++) { const a = -Math.PI + (k / 8) * Math.PI; g.beginPath(); g.moveTo(x + 6, y - 120); g.quadraticCurveTo(x + 6 + Math.cos(a) * 40, y - 150 + Math.sin(a) * 26, x + 6 + Math.cos(a) * 66, y - 104 + Math.sin(a) * 10); g.stroke(); }
    }
  });
}

export function radialTex(inner = 'rgba(255,236,170,1)', outer = 'rgba(255,200,90,0)') {
  return canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, inner); gr.addColorStop(0.25, 'rgba(255,224,140,0.55)'); gr.addColorStop(1, outer);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
export function shadowBlobTex() {
  return canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, w * 0.18, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}

// لوحة نصية (ملصقات الأدوات، لوحات الأسماء)
export function textTex(lines, o = {}) {
  const w = o.w || 512, h = o.h || 128;
  return canvasTex(w, h, (g) => drawText(g, w, h, lines, o), { aniso: 16 });
}
export function drawText(g, w, h, lines, o = {}) {
  g.clearRect(0, 0, w, h);
  if (o.bg) { g.fillStyle = o.bg; if (o.radius) { roundRect(g, 0, 0, w, h, o.radius); g.fill(); } else g.fillRect(0, 0, w, h); }
  if (o.border) { g.strokeStyle = o.border; g.lineWidth = o.borderW || 6; roundRect(g, 3, 3, w - 6, h - 6, o.radius || 0); g.stroke(); }
  if (!Array.isArray(lines)) lines = [lines];
  const size = o.size || Math.floor(h / (lines.length + 0.6));
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = o.dir || 'rtl';
  lines.forEach((ln, i) => {
    const t = typeof ln === 'string' ? { t: ln } : ln;
    const s = t.size || size;
    g.font = `${t.weight || o.weight || 600} ${s}px ${FONT}`;
    g.fillStyle = t.color || o.color || '#12303A';
    const y = o.ys ? o.ys[i] * h : (h * (i + 0.5)) / lines.length;
    g.fillText(t.t, w / 2, y + (o.dy || 0), w * 0.94);
  });
}
export function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ——————————— مكتبة الخامات ———————————
export const M = {};
export function initMaterials() {
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const P = (o) => new THREE.MeshPhysicalMaterial(o);
  M.baseWhite = S({ color: 0xe9e7e1, roughness: 0.48, metalness: 0.0 });
  M.plasticDark = S({ color: 0x24282c, roughness: 0.42 });
  M.plasticGrey = S({ color: 0x8b9399, roughness: 0.5 });
  M.plasticRed = S({ color: 0xc22a22, roughness: 0.35 });
  M.plasticBlack = S({ color: 0x17191b, roughness: 0.38 });
  M.plasticBlue = S({ color: 0x1f5fae, roughness: 0.4 });
  M.plasticYellow = S({ color: 0xe0b020, roughness: 0.4 });
  M.plasticGreen = S({ color: 0x1f8f58, roughness: 0.4 });
  M.rubber = S({ color: 0x1a1a1c, roughness: 0.85 });
  M.brass = S({ color: 0xc9a24a, roughness: 0.28, metalness: 1.0 });
  M.steel = S({ color: 0xc8ccd0, roughness: 0.22, metalness: 1.0 });
  M.steelDark = S({ color: 0x6c7176, roughness: 0.4, metalness: 1.0 });
  M.copper = S({ color: 0xc97a4a, roughness: 0.3, metalness: 1.0 });
  M.aluminium = S({ color: 0xd9dcde, roughness: 0.45, metalness: 1.0 });
  M.ceramic = S({ color: 0xf2f0ea, roughness: 0.25 });
  M.graphite = S({ color: 0x2e2f33, roughness: 0.35, metalness: 0.35 });
  M.glass = P({ color: 0xffffff, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.2, envMapIntensity: 1.6, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, side: THREE.DoubleSide });
  M.glassTint = P({ color: 0xbfe0ea, roughness: 0.05, transparent: true, opacity: 0.26, envMapIntensity: 1.5, depthWrite: false });
  M.woodLight = S({ map: woodTex(), roughness: 0.55 });
  M.woodStick = S({ map: woodTex('#e3c79b', '#c09a62', 43), roughness: 0.7 });
  M.white = S({ color: 0xf4f4f1, roughness: 0.6 });
  M.metalPaint = S({ color: 0x9aa3a8, roughness: 0.42, metalness: 0.55 });
  M.maroon = S({ color: 0x8a1538, roughness: 0.5 });
  M.chrome = S({ color: 0xf0f2f4, roughness: 0.08, metalness: 1.0 });
  M.pick = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  M.shadowBlob = new THREE.MeshBasicMaterial({ map: shadowBlobTex(), transparent: true, depthWrite: false, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
  M.haloTex = radialTex();
  return M;
}

export const WIRE_COLORS = {
  red: 0xc62a22, black: 0x1b1c1e, blue: 0x1c5fb5, yellow: 0xe2b21c, green: 0x1c8f55,
};
