// تخطيط مسار المشي داخل المعمل: شبكة خلايا + A* + تبسيط المسار بخطوط مستقيمة خالية من العوائق.
import { ROOM } from '../gfx/room.js';

const CELL = 0.14, R = 0.31, EDGE = 0.4;

export class Nav {
  constructor(colliders) {
    this.cols = colliders;
    this.x0 = -ROOM.W / 2 + EDGE; this.z0 = -ROOM.D / 2 + EDGE;
    this.nx = Math.floor((ROOM.W - 2 * EDGE) / CELL) + 1; this.nz = Math.floor((ROOM.D - 2 * EDGE) / CELL) + 1;
  }
  free(x, z, extra) {
    if (x < this.x0 - 1e-3 || x > -this.x0 + 1e-3 || z < this.z0 - 1e-3 || z > -this.z0 + 1e-3) return false;
    for (const c of this.cols) if (x > c.x0 - R && x < c.x1 + R && z > c.z0 - R && z < c.z1 + R) return false;
    if (extra) for (const e of extra) if (Math.hypot(x - e.x, z - e.z) < e.r) return false;
    return true;
  }
  clear(a, b, extra) {
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 0.06));
    for (let i = 1; i <= n; i++) { const t = i / n; if (!this.free(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t, extra)) return false; }
    return true;
  }
  cellOf(p) { return [Math.max(0, Math.min(this.nx - 1, Math.round((p.x - this.x0) / CELL))), Math.max(0, Math.min(this.nz - 1, Math.round((p.z - this.z0) / CELL)))]; }
  center(i, j) { return { x: this.x0 + i * CELL, z: this.z0 + j * CELL }; }
  // أقرب خلية حرة إلى نقطة (بحث حلقي)
  nearest(p, extra) {
    const [ci, cj] = this.cellOf(p); let best = null, bd = 1e9;
    for (let r = 0; r < 14 && !best; r++) for (let i = ci - r; i <= ci + r; i++) for (let j = cj - r; j <= cj + r; j++) {
      if (i < 0 || j < 0 || i >= this.nx || j >= this.nz || Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
      const c = this.center(i, j); if (!this.free(c.x, c.z, extra)) continue;
      const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = [i, j]; }
    }
    return best;
  }
  // مسار من a إلى b كنقاط متتالية (دون نقطة البداية). إذا كان الهدف داخل عائق يُقرَّب إلى أقرب موضع حر.
  path(a, b, extra) {
    const goalFree = this.free(b.x, b.z, extra);
    if (goalFree && this.clear(a, b, extra)) return [{ x: b.x, z: b.z }];
    const s = this.nearest(a, extra), g = this.nearest(b, extra); if (!s || !g) return [{ x: b.x, z: b.z }];
    const N = this.nx * this.nz, id = (i, j) => j * this.nx + i, gs = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), state = new Uint8Array(N), blocked = new Int8Array(N).fill(-1);
    const isFree = (i, j) => { if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return false; const k = id(i, j); if (blocked[k] < 0) { const c = this.center(i, j); blocked[k] = this.free(c.x, c.z, extra) ? 0 : 1; } return blocked[k] === 0; };
    const open = [id(s[0], s[1])]; gs[open[0]] = 0; const gk = id(g[0], g[1]);
    const h = (k) => { const i = k % this.nx, j = (k - i) / this.nx; return Math.hypot(i - g[0], j - g[1]); };
    let found = false;
    while (open.length) {
      let bi = 0, bf = 1e9; for (let n = 0; n < open.length; n++) { const f = gs[open[n]] + h(open[n]); if (f < bf) { bf = f; bi = n; } }
      const k = open[bi]; open[bi] = open[open.length - 1]; open.pop(); if (state[k] === 2) continue; state[k] = 2;
      if (k === gk) { found = true; break; }
      const i = k % this.nx, j = (k - i) / this.nx;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (!isFree(ni, nj)) continue;
        if (di && dj && (!isFree(i + di, j) || !isFree(i, j + dj))) continue;   // لا قطع لزوايا العوائق
        const nk = id(ni, nj); if (state[nk] === 2) continue; const ng = gs[k] + (di && dj ? 1.4142 : 1);
        if (ng < gs[nk]) { gs[nk] = ng; from[nk] = k; open.push(nk); }
      }
    }
    if (!found) return [{ x: b.x, z: b.z }];
    const pts = []; for (let k = gk; k >= 0; k = from[k]) { const i = k % this.nx, j = (k - i) / this.nx; pts.push(this.center(i, j)); }
    pts.reverse(); if (goalFree) pts.push({ x: b.x, z: b.z });
    // تبسيط: من كل نقطة نقفز إلى أبعد نقطة يصلها خط مستقيم خالٍ
    const out = []; let cur = { x: a.x, z: a.z }, i = 0;
    while (i < pts.length) { let j = pts.length - 1; while (j > i && !this.clear(cur, pts[j], extra)) j--; out.push(pts[j]); cur = pts[j]; i = j + 1; }
    return out;
  }
}
