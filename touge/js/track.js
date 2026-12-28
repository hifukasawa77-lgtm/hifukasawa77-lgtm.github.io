// コース: 実在道路の中心線と標高グリッドから、走行面・路肩・地形の高さを決める
import { clamp, lerp, smooth, noise2 } from './core.js';
import { lookOf } from './look.js';

function decode(g) {
  const s = atob(g.h), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  const a = new Int16Array(b.buffer), f = new Float32Array(a.length); for (let i = 0; i < a.length; i++) f[i] = a[i] / g.scale;
  return { x0: g.x0, z0: g.z0, res: g.res, nx: g.nx, nz: g.nz, h: f };
}
function sampleGrid(g, x, z) {
  const u = clamp((x - g.x0) / g.res, 0, g.nx - 1.001), v = clamp((z - g.z0) / g.res, 0, g.nz - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * g.nx + i;
  return (g.h[k] * (1 - a) + g.h[k + 1] * a) * (1 - b) + (g.h[k + g.nx] * (1 - a) + g.h[k + g.nx + 1] * a) * b;
}
const blur = (a, r) => { const n = a.length, o = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let j = -r; j <= r; j++) { const q = 1 - Math.abs(j) / (r + 1), k = clamp(i + j, 0, n - 1); s += a[k] * q; w += q; } o[i] = s / w; } return o; };

export class Track {
  constructor(c) {
    this.info = c; this.near = decode(c.near); this.far = decode(c.far);
    this.step = c.step; const n = this.n = c.x.length; this.len = (n - 1) * c.step;
    this.x = Float32Array.from(c.x); this.y = Float32Array.from(c.y); this.z = Float32Array.from(c.z);
    this.tx = new Float32Array(n); this.tz = new Float32Array(n); let k = new Float32Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz); this.tx[i] = dx / l; this.tz[i] = dz / l; }
    for (let i = 1; i < n - 1; i++) k[i] = (this.tx[i - 1] * this.tz[i + 1] - this.tz[i - 1] * this.tx[i + 1]) / (2 * c.step);
    this.k = blur(k, 2);                                    // 曲率 (+ = 右)
    // 実際の道幅(半幅)と中央線の種別: 0=なし 1=対面通行 2=一方通行の車線境界
    const W = c.w || [[0, 3.4, 1]]; this.cen = new Uint8Array(n); const bw = new Float32Array(n);
    for (let i = 0; i < n; i++) { let q = W[0]; for (const w of W) if (i >= w[0]) q = w; bw[i] = q[1]; this.cen[i] = q[2]; }
    const b2 = blur(bw, 8); this.hw = blur(this.k.map((v, i) => { const a = Math.abs(v), q = b2[i] + clamp((a - .015) * 20, 0, 1.25); return Math.min(q, Math.max(b2[i] * .92, .74 / Math.max(a, .01))); }), 4);
    // 橋とトンネル
    this.br = new Uint8Array(n); this.tn = new Uint8Array(n); this.bridges = c.bridge || []; this.tunnels = c.tunnel || [];
    for (const [a, b] of this.bridges) this.br.fill(1, a, b); for (const [a, b] of this.tunnels) this.tn.fill(1, a, b);
    const cg = (g, q) => { if (!q) return null; const t = atob(q.c), a = new Uint8Array(t.length); for (let i = 0; i < a.length; i++) a[i] = t.charCodeAt(i); return { x0: g.x0, z0: g.z0, res: q.res, nx: q.nx, nz: q.nz, a }; };
    this.cn = cg(this.near, c.cn); this.cf = cg(this.far, c.cf); this.look = lookOf(c.key); this._w = new Float32Array(7);
    this.bank = blur(this.k.map(v => clamp(v * 1.6, -.075, .075)), 7);
    this.grade = blur(this.y.map((v, i) => (this.y[Math.min(n - 1, i + 1)] - this.y[Math.max(0, i - 1)]) / (2 * c.step)), 2);
    this.pad = 2.1; this.buildHash(); this.classify();
  }
  buildHash() {
    this.cell = 24; this.hash = new Map();
    for (let i = 0; i < this.n; i++) { const key = this.hk(Math.floor(this.x[i] / 24), Math.floor(this.z[i] / 24)); let a = this.hash.get(key); if (!a) this.hash.set(key, a = []); a.push(i); }
  }
  hk(i, j) { return (i + 4096) * 8192 + j + 4096; }
  natural(x, z) {
    const g = this.near, m = 40, ex = Math.min(x - g.x0, g.x0 + (g.nx - 1) * g.res - x), ez = Math.min(z - g.z0, g.z0 + (g.nz - 1) * g.res - z), e = Math.min(ex, ez);
    if (e <= 0) return sampleGrid(this.far, x, z); const a = sampleGrid(g, x, z); if (e >= m * 3) return a;
    return lerp(sampleGrid(this.far, x, z), a, e / (m * 3));
  }
  /** 土地被覆の重み [森,草,岩,水,街,農地,低木・笹] */
  cover(x, z) {
    const w = this._w; w.fill(0); const jx = x + (noise2(x / 19, z / 19) - .5) * 26, jz = z + (noise2(x / 19 + 40, z / 19) - .5) * 26; let g = this.cn, u = (jx - g.x0) / g.res, v = (jz - g.z0) / g.res; if (u < 0 || v < 0 || u >= g.nx - 1 || v >= g.nz - 1) { g = this.cf; u = clamp((jx - g.x0) / g.res, 0, g.nx - 1.01); v = clamp((jz - g.z0) / g.res, 0, g.nz - 1.01); }
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * g.nx + i; w[g.a[k]] += (1 - a) * (1 - b); w[g.a[k + 1]] += a * (1 - b); w[g.a[k + g.nx]] += (1 - a) * b; w[g.a[k + g.nx + 1]] += a * b;
    const L = this.look.alpine; if (L && w[0] > 0) { const h = this.natural(x, z) + this.info.base, t = smooth(L.alt - 50, L.alt + 50, h + (noise2(x / 90, z / 90) - .5) * 130) * (L.k ?? 1) * smooth(.12, .3, noise2(x / 60 + 7, z / 60)); w[L.to] += w[0] * t; w[0] *= 1 - t; }
    return w;
  }
  /** 近傍の道路リム一覧 [{i,d,ad,s}] (近い順) */
  limbs(x, z, R = 48) {
    const ci = Math.floor(x / 24), cj = Math.floor(z / 24), q = Math.ceil(R / 24), hits = [];
    for (let a = -q; a <= q; a++) for (let b = -q; b <= q; b++) {
      const l = this.hash.get(this.hk(ci + a, cj + b)); if (l) for (const i of l) { const dx = x - this.x[i], dz = z - this.z[i], d2 = dx * dx + dz * dz; if (d2 < R * R) hits.push([d2, i]); }
    }
    hits.sort((p, r) => p[0] - r[0]); const out = [];
    for (const [d2, i] of hits) { let ok = true; for (const o of out) if (Math.abs(o.i - i) < 14) { ok = false; break; } if (!ok) continue; const l = this.refine(x, z, i); out.push(l); if (out.length >= 4) break; }
    return out;
  }
  refine(x, z, i) {
    const dx = x - this.x[i], dz = z - this.z[i]; let t = (dx * this.tx[i] + dz * this.tz[i]) / this.step; t = clamp(t, -1, 1);
    const f = clamp(i + t, 0, this.n - 1.001), a = f | 0, u = f - a, px = lerp(this.x[a], this.x[a + 1], u), pz = lerp(this.z[a], this.z[a + 1], u), tx = lerp(this.tx[a], this.tx[a + 1], u), tz = lerp(this.tz[a], this.tz[a + 1], u);
    const ex = x - px, ez = z - pz, d = -ex * tz + ez * tx;  // + = 右側
    return { i, f, s: f * this.step, d, ad: Math.hypot(ex, ez) };
  }
  nearest(x, z, R = 48) { return this.limbs(x, z, R)[0] || null; }
  at(arr, f) { f = clamp(f, 0, this.n - 1.001); const a = f | 0; return lerp(arr[a], arr[a + 1], f - a); }
  /** 走行面の高さ: 片勾配つき */
  surfY(f, d) { const b = this.at(this.bank, f); return this.at(this.y, f) - d * b; }
  pos(s, d = 0, o = {}) {
    const f = clamp(s / this.step, 0, this.n - 1.001), a = f | 0, u = f - a, u2 = u * u, u3 = u2 * u;
    const h = (A, T) => A[a] * (2 * u3 - 3 * u2 + 1) + A[a + 1] * (3 * u2 - 2 * u3) + (T ? (T[a] * (u3 - 2 * u2 + u) + T[a + 1] * (u3 - u2)) * this.step : 0);
    let tx = lerp(this.tx[a], this.tx[a + 1], u), tz = lerp(this.tz[a], this.tz[a + 1], u); const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    o.tx = tx; o.tz = tz; o.x = h(this.x, this.tx) - tz * d; o.z = h(this.z, this.tz) + tx * d; o.y = this.surfY(f, d); o.f = f; return o;
  }
  /** 直前の位置からの逐次射影 (走行中に使う) */
  project(x, z, s) {
    let i = clamp(Math.round(s / this.step), 0, this.n - 1), best = 1e9, bi = i;
    for (let j = Math.max(0, i - 8); j <= Math.min(this.n - 1, i + 8); j++) { const dx = x - this.x[j], dz = z - this.z[j], q = dx * dx + dz * dz; if (q < best) { best = q; bi = j; } }
    return this.refine(x, z, bi);
  }
  // 路側の種別: 1=山側(擁壁), -1=谷側(ガードレール), 0=平地
  classify() {
    const n = this.n; this.sideL = new Int8Array(n); this.sideR = new Int8Array(n); this.wallL = new Float32Array(n); this.wallR = new Float32Array(n);
    for (const q of [-1, 1]) {
      const r = new Float32Array(n);
      for (let i = 0; i < n; i++) { let m = 0; for (const e of [8, 12, 16]) m += this.natural(this.x[i] - this.tz[i] * q * e, this.z[i] + this.tx[i] * q * e) - this.y[i]; r[i] = m / 3; }
      for (let i = 0; i < n; i++) if (this.tn[i]) r[i] = 0; else if (this.br[i]) r[i] = -6;
      const b = blur(r, 5), side = q < 0 ? this.sideL : this.sideR, wall = q < 0 ? this.wallL : this.wallR; let cur = 0, run = 0;
      for (let i = 0; i < n; i++) { const v = b[i]; let t = cur; if (cur !== 1 && v > 1.9) t = 1; else if (cur !== -1 && v < -1.3) t = -1; else if (cur === 1 && v < 1.1 || cur === -1 && v > -.6) t = 0; if (t !== cur && run > 9) { cur = t; run = 0; } run++; side[i] = this.tn[i] ? 0 : this.br[i] ? -1 : cur; }
      // 他のリムの路面に壁がかからないよう、近接時は低く
      for (let i = 0; i < n; i++) wall[i] = side[i] === 1 ? clamp(1.3 + (b[i] - 1.5) * .75 + (noise2(i * .03, q * 9) - .5) * 1.6, 1.1, 5.2) : 0;
      const w2 = blur(wall, 4); for (let i = 0; i < n; i++) wall[i] = side[i] === 1 ? Math.max(.7, w2[i]) : 0;
    }
  }
  /** 整地後の地形の高さ */
  height(x, z) {
    let h = this.natural(x, z); const L = this.limbs(x, z);
    for (let q = L.length - 1; q >= 0; q--) {
      const l = L[q], a = clamp(Math.round(l.f), 0, this.n - 1); if (this.br[a]) continue;
      if (this.tn[a]) { h = Math.max(h, this.y[a] + 7.6 * smooth(20, 7, l.ad)); continue; }
      const left = l.d < 0, inner = this.hw[a] + 1.25, side = left ? this.sideL[a] : this.sideR[a], w = left ? this.wallL[a] : this.wallR[a];
      const e = l.ad - inner, y = this.surfY(l.f, clamp(l.d, -this.hw[a], this.hw[a]));
      if (e < 0) { h = y - .22; continue; }
      const hi = y - .1 + (side === 1 ? (e > this.pad ? w + .1 + e * 1.0 : 0) : e * .42), lo = y - .22 - Math.max(0, e - .3) * (side === -1 ? 1.0 : .55);
      const fade = smooth(26, 46, l.ad);     // 遠ざかるほど自然地形へ
      h = lerp(clamp(h, lo, Math.max(lo, hi)), h, fade);
    }
    return h;
  }
}
