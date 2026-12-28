// 車両: プロファイル曲線からボディをロフトし、パネル・窓・塗り分けはシェーダ内のSDFで描く
import { THREE, U, Geo, patch, clamp, lerp, smooth, canvasTex, rng } from './core.js';
import { RoundedBoxGeometry } from '../lib/RoundedBoxGeometry.js';
import { mergeGeometries } from '../lib/BufferGeometryUtils.js';
import { REAL } from './cars.js';

/* 単調3次補間 */
function curve(pts) {
  const n = pts.length, x = pts.map(p => p[0]), y = pts.map(p => p[1]), d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i])); m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  return v => { if (v <= x[0]) return y[0]; if (v >= x[n - 1]) return y[n - 1]; let i = 0; while (v > x[i + 1]) i++; const h = x[i + 1] - x[i], t = (v - x[i]) / h, t2 = t * t, t3 = t2 * t; return y[i] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + y[i + 1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2); };
}

export const CARS = [
  { id: 'kaede', name: 'カエデ 1600GT', sub: '1986 / FR / 4A型ハッチ', note: '軽さが武器。踏み切っていける下りの名手。', ps: 150, kg: 940, drive: 'FR', col: ['#f4f4f0', '#e9e6d8', '#c9211e', '#1d3f8c'],
    ph: { mass: 940, pw: 118, grip: 1.05, bal: .53, wb: 2.4, rearDrive: 1, redline: 7800, gears: [3.59, 2.02, 1.38, 1, .86], fd: 4.5, cyl: 4 },
    b: { L: 4.18, W: 1.635, zf: 2.08, wbz: [1.27, -1.13], Rw: .295, Ra: .345, tw: .195, bottom: .215, two: 1,
      belt: [[-2.1, .87], [-1.95, .905], [-1.5, .92], [-.5, .895], [.55, .875], [.85, .865], [1.5, .775], [1.95, .70], [2.08, .655]], crown: .045, corner: .13,
      cab: { y0: .86, H: 1.325, wb: .735, wr: .545, top: [[-1.93, .90], [-1.80, .945], [-.95, 1.245], [-.62, 1.300], [-.2, 1.325], [.12, 1.312], [.30, 1.270], [.92, .865]], ws: [.34, .86], rw: [-1.74, -.98], side: [[.70, -.40], [-.47, -1.30]], r: .07 },
      doors: [.74, -.43], light: 'quad', tail: 'wide', spoiler: 'duck', rim: 'eight', rimc: '#22242a' } },
  { id: 'tsubame', name: 'ツバメ 2000T', sub: '1993 / FR / 直4ターボ', note: '素直な後輪駆動ターボ。流してつなぐ走りに。', ps: 250, kg: 1240, drive: 'FR', col: ['#274b9c', '#b9bdc4', '#7a0f1c', '#101216'],
    ph: { mass: 1240, pw: 190, grip: 1.12, bal: .55, wb: 2.52, rearDrive: 1, redline: 7400, gears: [3.32, 1.9, 1.31, 1, .76], fd: 4.08, cyl: 4, turbo: 1 },
    b: { L: 4.5, W: 1.73, zf: 2.25, wbz: [1.36, -1.17], Rw: .315, Ra: .365, tw: .225, bottom: .185, two: 0,
      belt: [[-2.25, .88], [-2.12, .925], [-1.6, .935], [-.6, .885], [.6, .85], [.98, .835], [1.6, .755], [2.02, .665], [2.25, .575]], crown: .065, corner: .24,
      cab: { y0: .84, H: 1.27, wb: .765, wr: .53, top: [[-1.62, .92], [-1.52, .95], [-.88, 1.185], [-.55, 1.245], [-.15, 1.27], [.15, 1.255], [.34, 1.205], [1.06, .835]], ws: [.40, 1.0], rw: [-1.46, -.86], side: [[.78, -.42], [-.50, -1.16]], r: .11 },
      doors: [.84, -.46], light: 'slim', tail: 'bar', spoiler: 'wing', rim: 'five', rimc: '#c9ccd0' } },
  { id: 'hayate', name: 'ハヤテ R4', sub: '1996 / 4WD / 直4ターボ', note: '四輪駆動の蹴り出し。濡れた路面と上りに強い。', ps: 280, kg: 1310, drive: '4WD', col: ['#d8dadc', '#c31a1f', '#111317', '#d9a400'],
    ph: { mass: 1310, pw: 208, grip: 1.17, bal: .59, wb: 2.51, rearDrive: .55, redline: 7300, gears: [2.93, 1.95, 1.41, 1.03, .76], fd: 4.53, cyl: 4, turbo: 1 },
    b: { L: 4.36, W: 1.72, zf: 2.18, wbz: [1.31, -1.20], Rw: .32, Ra: .37, tw: .225, bottom: .175, two: 0,
      belt: [[-2.18, .92], [-2.07, .965], [-1.5, .98], [-.6, .935], [.6, .90], [.94, .885], [1.5, .82], [1.98, .74], [2.18, .665]], crown: .055, corner: .20,
      cab: { y0: .89, H: 1.40, wb: .765, wr: .57, top: [[-1.50, .97], [-1.42, 1.0], [-.96, 1.29], [-.68, 1.365], [-.25, 1.40], [.10, 1.388], [.28, 1.340], [1.0, .885]], ws: [.34, .94], rw: [-1.36, -.93], side: [[.74, -.18], [-.25, -1.12]], r: .10 },
      doors: [.80, -.21], rdoor: -1.13, light: 'slim', tail: 'square', spoiler: 'bigwing', rim: 'ten', rimc: '#e6e7e6', vents: 1, scoop: 1 } },
  { id: 'concept', name: 'クロノス・コンセプト', sub: 'GTコンセプト / MR', note: '実写級ディテールの試作車。速いが、狭い峠では手強い。', ps: 420, kg: 1330, drive: 'MR', col: ['#8d0f16', '#17191d', '#b8bcc2', '#1c3f34'], glb: 1,
    ph: { mass: 1330, pw: 300, grip: 1.26, bal: .44, wb: 2.72, rearDrive: 1, redline: 8400, gears: [3.1, 2.05, 1.52, 1.18, .94], fd: 3.9, cyl: 8 } },
];
CARS.push(...REAL);

/* ---------- ボディのロフト ---------- */
function bodyGeo(S) {
  const top = curve(S.belt), hw = S.W / 2, zf = S.zf, zr = S.zf - S.L, R = S.corner, sh = S.sh, q0 = noseShift(S), hw0 = sh ? S.W / 2 - Math.max(...(sh.fl || [0])) : hw;
  const V = 34, cs = (t, w, yt, bz) => { // 断面: t 0..1
    const pts = [[.80, S.bottom - .015], [.945, S.bottom], [.975, S.bottom + .10], [.995, .47], [1, .60], [.988, yt - .085], [.968, yt - .035], [.925, yt - .006], [.80, yt + S.crown * .25], [.45, yt + S.crown * .82], [0, yt + S.crown]];
    const f = t * (pts.length - 1), i = Math.min(pts.length - 2, f | 0), u = f - i, g = k => pts[clamp(k, 0, pts.length - 1)], cr = q => { const a = g(i - 1)[q], b = g(i)[q], c = g(i + 1)[q], d = g(i + 2)[q]; return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u); }; return [cr(0) * w, cr(1)]; };
  const zs = []; for (let i = 0; i <= 7; i++) { const a = (1 - i / 7) * Math.PI / 2; zs.push([zf - R + R * Math.sin(a), R * (1 - Math.cos(a))]); } const n = 110; for (let i = 1; i < n; i++) zs.push([lerp(zf - R, zr + R * .7, i / n), 0]); for (let i = 0; i <= 7; i++) { const a = i / 7 * Math.PI / 2; zs.push([zr + R * .7 - R * .7 * Math.sin(a), R * .7 * (1 - Math.cos(a))]); }
  const P = [], ix = [], M = V + 1, rows = [];
  const taper = curve([[zr, .045], [zr + .5, .012], [zr + 1.2, 0], [0, 0], [zf - 1.1, .004], [zf - .45, .028], [zf, .075]]);
  zs.forEach(([z, ins]) => { const row = []; for (let j = 0; j <= V; j++) { const t = j / V, w = hw0 - taper(z) - ins - (sh?.waist || 0) * Math.exp(-(((z + .05) / .55) ** 2)), yt = top(z) - ins * .18; let [x, y] = cs(t, w, yt); if (y < S.bottom + .1) y += ins * .25;
      if (sh) S.wbz.forEach((wz, i) => { const d = Math.hypot(z - wz, (y - S.Rw) * .9), a = sh.fl[i]; if (x > hw * .6) x += a * smooth(S.Ra + .30, S.Ra + .03, d) * smooth(top(z) + .01, top(z) - .22, y) * smooth(.2, .32, y); }); else for (const wz of S.wbz) { const d = Math.hypot(z - wz, y - S.Rw - .01); if (x > hw * .7) x += .030 * Math.exp(-(((d - S.Ra - .015) / .085) ** 2)) * smooth(.95, .6, y); }
      if (S.scoop && z > zf - .95 && z < zf - .45 && x < .28 && t > .8) y += .018 * smooth(.28, .22, x) * smooth(zf - .95, zf - .88, z) * smooth(zf - .45, zf - .52, z);
      row.push([x, y, z + q0(y, z)]); } rows.push(row); });
  for (const s of [1, -1]) { const b0 = P.length / 3; rows.forEach(r => r.forEach(p => P.push(p[0] * s, p[1], p[2]))); for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < V; j++) { const a = b0 + i * M + j, c = a + M; s < 0 ? ix.push(a, a + 1, c, a + 1, c + 1, c) : ix.push(a, c, a + 1, a + 1, c, c + 1); } }
  // 前後端面
  for (const e of [0, 1]) { const r = rows[e ? rows.length - 1 : 0], b0 = P.length / 3, K = 20; for (let j = 0; j <= V; j++) for (let k = 0; k <= K; k++) { const q = 1 - 2 * k / K; P.push(r[j][0] * q, r[j][1], r[j][2] + (e ? -1 : 1) * (1 - q * q) * (e ? .03 : .06)); } for (let j = 0; j < V; j++) for (let k = 0; k < K; k++) { const a = b0 + j * (K + 1) + k, c = a + K + 1; e ? ix.push(a, a + 1, c, a + 1, c + 1, c) : ix.push(a, c, a + 1, a + 1, c, c + 1); } }
  return finish(P, ix);
}
/* ノーズとテールの面を側面から見て傾ける */
function noseShift(S) { const q = S.sh; if (!q) return () => 0; const zf = S.zf, zr = zf - S.L, yf = S.belt[S.belt.length - 1][1], yr = S.belt[0][1], up = (y, a, b) => clamp((y - a) / (b - a), 0, 1) ** 1.7; return (y, z) => z > 0 ? -smooth(zf - .75, zf, z) * ((q.nr || 0) * up(y, .42, yf + S.crown) + (q.nb || 0) * up(-y, -.40, -S.bottom)) : smooth(zr + .6, zr, z) * ((q.tr || 0) * up(-y, -.80, -.45) + (q.tb || 0) * up(-y, -.42, -S.bottom)); }
/* 前後とボンネットの図面を描く。色と、灯り(R前照 G制動)・艶(B)の2枚 */
const AW = 1.9, AH = 1.1, HZ = 1.4;
class Art {
  constructor(sy) { this.sy = sy; const f = () => { const c = document.createElement('canvas'); c.width = 1024; c.height = 592; const g = c.getContext('2d'); return g; }; this.g = f(); this.e = f(); this.k = 1024 / AW; this.ky = 592 / sy; }
  both(o, fn) { for (const s of [1, -1]) for (const g of [this.g, this.e]) { g.save(); g.translate(512, 592); g.scale(s * this.k, -this.ky); const e = g === this.e; g.fillStyle = g.strokeStyle = e ? `rgb(${o.e === 'head' ? 255 : 0},${o.e === 'brake' ? 255 : 0},${o.g ? 255 : 0})` : o.c; fn(g, e); g.restore(); } }
  path(g, p, r) { g.beginPath(); if (!r) { p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); return; } const n = p.length, m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], s = m(p[n - 1], p[0]); g.moveTo(...s); for (let i = 0; i < n; i++) { const c = p[i], d = p[(i + 1) % n], sq = c[0] < .001; sq ? g.lineTo(c[0], c[1]) : g.arcTo(c[0], c[1], d[0], d[1], r); } g.closePath(); }
  P(p, o) { this.both(o, g => { this.path(g, p, o.r); if (o.line) { g.lineWidth = o.line; g.stroke(); } else g.fill(); }); }
  C(x, y, a, b, o) { this.both(o, g => { g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fill(); }); }
  L(p, w, o) { this.both(o, g => { g.lineWidth = w; g.lineJoin = g.lineCap = 'round'; g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke(); }); }
  mesh(p, hex) { this.both({ c: '#2b2e31' }, (g, e) => { if (e) return; this.path(g, p, .02); g.clip(); g.lineWidth = .0028; g.beginPath(); const s = hex ? .034 : .022; for (let y = 0; y < .8; y += s) { g.moveTo(0, y); g.lineTo(1, y); } for (let x = 0; x < 1; x += s * 1.6) for (let y = 0, i = 0; y < .8; y += s, i++) { const u = x + (i % 2 ? s * .8 : 0); g.moveTo(u, y); g.lineTo(u, y + s); } g.stroke(); const h = g.createLinearGradient(0, .2, 0, .5); h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(1, 'rgba(0,0,0,.75)'); g.fillStyle = h; g.fillRect(0, 0, 1, 1); }); }
  lampBox(p, r, c = '#23272a') { this.both({ c: '#050506', g: 1 }, g => { this.path(g, p, r); g.lineWidth = .016; g.stroke(); }); this.both({ c, g: 1 }, (g, e) => { this.path(g, p, r); if (!e) { const ys = p.map(q => q[1]), h = g.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys)); if (c === '#23272a') { h.addColorStop(0, '#8d979c'); h.addColorStop(.35, '#3a4145'); h.addColorStop(1, '#14171a'); } else { h.addColorStop(0, '#7a0c0c'); h.addColorStop(1, c); } g.fillStyle = h; } g.fill(); }); }
  lamp(x, y, r, k) { const S = { refl: [[0, '#ffffff'], [.16, '#f4f8fa'], [.3, '#8f999e'], [.62, '#4a5256'], [.86, '#cfd6d9'], [.95, '#eef2f4'], [1, '#22262a']], proj: [[0, '#dfeaf0'], [.25, '#7f929c'], [.55, '#27323a'], [.68, '#10161a'], [.72, '#c5cdd1'], [.86, '#5b6468'], [1, '#1a1d20']], fog: [[0, '#fbfcf4'], [.3, '#cfd3cd'], [.7, '#8b918f'], [.9, '#d9dcd8'], [1, '#17191b']], red: [[0, '#ff5a45'], [.22, '#e0261b'], [.7, '#a80d0c'], [.88, '#d0201a'], [1, '#2a0203']], redA: [[0, '#ff8a3a'], [.42, '#c4350f'], [.46, '#3a0504'], [.52, '#c21712'], [.9, '#a80d0c'], [1, '#2a0203']], amber: [[0, '#ffc060'], [.5, '#dd7c10'], [1, '#5a2a02']], white: [[0, '#ffffff'], [.6, '#b9bfc2'], [1, '#4c5154']] }[k];
    const em = { refl: 'head', proj: 'head', red: 'brake', redA: 'brake' }[k]; this.both({ c: '#000', g: 1, e: em }, (g, e) => { g.beginPath(); g.ellipse(x, y, r, r, 0, 0, 7); if (!e) { const h = g.createRadialGradient(x, y, 0, x, y, r); S.forEach(q => h.addColorStop(...q)); g.fillStyle = h; } g.fill(); if (!e && (k === 'red' || k === 'redA' || k === 'fog')) { g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = .0016; g.beginPath(); for (let i = -r; i < r; i += .007) { const q = Math.sqrt(r * r - i * i); g.moveTo(x + i, y - q); g.lineTo(x + i, y + q); } g.stroke(); } }); }
  tex() { return [this.g, this.e].map((g, i) => { const t = new THREE.CanvasTexture(g.canvas); if (!i) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; }); }
}
const arts = new Map(); function art(S) { let a = arts.get(S); if (!a) { const mk = (fn, sy) => { const d = new Art(sy); fn && fn(d); return d.tex(); }; a = { f: mk(S.front, AH), r: mk(S.rear, AH), h: mk(S.hoodArt, HZ) }; arts.set(S, a); } return a; }
function finish(P, ix, G) { let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (G) g.setAttribute('aG', new THREE.Float32BufferAttribute(G, 2)); g.setIndex(ix); g.computeVertexNormals(); // 継ぎ目の法線を溶接
  const p = g.attributes.position, N = g.attributes.normal, m = new Map(); for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`; let a = m.get(k); if (!a) m.set(k, a = [0, 0, 0, []]); a[0] += N.getX(i); a[1] += N.getY(i); a[2] += N.getZ(i); a[3].push(i); } for (const a of m.values()) if (a[3].length > 1) { const l = Math.hypot(a[0], a[1], a[2]) || 1; for (const i of a[3]) N.setXYZ(i, a[0] / l, a[1] / l, a[2] / l); } return g; }
function cabinGeo(S, inset = 0) {
  const C = S.cab, top = curve(C.top), belt = curve(S.belt), z0 = C.top[0][0] + .005, z1 = C.top[C.top.length - 1][0] - .005, N = 90, V = 26, P = [], G = [], ix = [], M = V + 1;
  for (const s of [1, -1]) { const b0 = P.length / 3; for (let i = 0; i <= N; i++) { const z = lerp(z1, z0, i / N), yt = top(z) - inset, yb = Math.min(belt(z) - .03, yt), xs = y => lerp(C.wb, C.wr, clamp((y - C.y0) / (C.H - C.y0), 0, 1)) - inset - .02 * smooth(.2, z1, z) - .02 * smooth(-1, z0, z);
      const r = Math.min(C.r, Math.max(.004, (yt - yb) * .5)); for (let j = 0; j <= V; j++) { const t = j / V; let x, y, g; if (t < .45) { const u = t / .45; y = lerp(yb, yt - r, u); x = xs(y) + .012 * Math.sin(u * Math.PI); g = u; } else if (t < .7) { const a = (t - .45) / .25 * Math.PI / 2; y = yt - r + r * Math.sin(a); x = xs(yt - r) - r * 1.1 * (1 - Math.cos(a)); g = 1 + (t - .45) / .25 * .15; } else { const u = (t - .7) / .3, X = xs(yt - r) - r * 1.1; x = X * (1 - u); y = yt + .028 * (1 - (1 - u) ** 2) * smooth(yb, yb + .15, yt); g = 1.15 + u * .85; }
        P.push(x * s, y, z); G.push(g, x); } } for (let i = 0; i < N; i++) for (let j = 0; j < V; j++) { const a = b0 + i * M + j, c = a + M; s < 0 ? ix.push(a, a + 1, c, a + 1, c + 1, c) : ix.push(a, c, a + 1, a + 1, c, c + 1); } } return finish(P, ix, G);
}
/* 反射: 走行中に更新する実景キューブマップ */
const ENVCHUNK = THREE.ShaderChunk.envmap_physical_pars_fragment.replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', 'vec4 envMapColor=textureCubeUV(envMap,envMapRotation*reflectVec,roughness);if(uRefl>.5){vec3 rc=textureLod(tCar,vec3(-reflectVec.x,reflectVec.yz),roughness*6.5+.3).rgb;envMapColor.rgb=mix(rc,envMapColor.rgb,smoothstep(.35,.8,roughness));}');
export const CARU = { tCar: { value: null }, uRefl: { value: 0 } };
const CP = 'uniform samplerCube tCar;uniform float uRefl;';
const NOBLUR = 'gl_FragColor.a=0.;';
const cm = (m, key, o = {}) => patch(m, { ...o, key: 'c' + key, uniforms: { ...CARU, ...(o.uniforms || {}) }, fpars: CP + (o.fpars || ''), f: [['#include <envmap_physical_pars_fragment>', ENVCHUNK], ...(o.f || [])], end: NOBLUR });

function paint(S, col, cabin) {
  const m = new THREE.MeshPhysicalMaterial({ color: col, roughness: .42, metalness: S.two ? 0 : .25, clearcoat: 1, clearcoatRoughness: .035, envMapIntensity: 1 });
  const v4 = (a, b, c, d) => ({ value: new THREE.Vector4(a, b, c, d) }), C = S.cab, A = S.front && !cabin ? art(S) : null, em = A ? { uEm: S.em } : {};
  return cm(m, 'paint' + (cabin ? 1 : 0) + (A ? 'A' : '') + (S.open ? 'O' : ''), { uniforms: { ...em, ...(A ? { tFr: { value: A.f[0] }, tFe: { value: A.f[1] }, tRr: { value: A.r[0] }, tRe: { value: A.r[1] }, tHd: { value: A.h[0] } } : {}), uB: v4(...(S.bs || [.62, .60]), S.handle || .735, S.sidei ? S.sidei[0] : -9), uW: v4(S.wbz[0], S.wbz[1], S.Rw + .01, S.Ra), uD: v4(S.doors[0], S.doors[1], S.rdoor || -9, S.two), uZ: v4(S.zf, S.zf - S.L, S.W / 2, S.bottom), uWs: v4(C.ws[0], C.ws[1], C.rw[0], C.rw[1]), uSd: v4(...C.side[0], ...C.side[1]), uC: v4(C.top[C.top.length - 1][0], C.top[0][0], C.y0, C.H) },
    vpars: 'varying vec3 vL,vLN;' + (cabin ? 'attribute vec2 aG;varying vec2 vG;' : ''), v: [['#include <begin_vertex>', '#include <begin_vertex>\nvL=position;vLN=normal;' + (cabin ? 'vG=aG;' : '')]],
    fpars: 'varying vec3 vL,vLN;uniform vec4 uW,uD,uZ,uWs,uSd,uC;float gBl,gGr;' + 'uniform vec4 uB;' + (A ? 'uniform sampler2D tFr,tFe,tRr,tRe,tHd;uniform vec2 uEm;vec4 aC=vec4(0.);vec3 aE=vec3(0.);' : '') + (cabin ? 'varying vec2 vG;' : '') + `
float ln(float d,float w){float a=fwidth(d);return 1.-smoothstep(w,w+a+.0006,abs(d));}
float bx(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}`,
    f: [['#include <map_fragment>', (cabin ? `
      gBl=0.;gGr=0.;float g=vG.x,z=vL.z;float side=1e3;
      // 側面窓: 前後端は屋根の傾きに沿う
      float zf=mix(uSd.x,uSd.x-(uSd.x-uWs.x+.02)*1.02,g),zr=mix(uSd.w-.06,uSd.w+(uWs.w-uSd.w)*.75+.05,g);
      side=max(max(z-zf,zr-z),max(.10-g,g-.90)*.42);side=max(side,.018-abs(z-(uSd.y+uSd.z)*.5));
      float fr=max(max(z-uWs.y,uWs.x-z),(1.17-g)*.5);float re=max(max(z-uWs.w,uWs.z-z),(1.19-g)*.5);
      float w=min(side,min(fr,re));if(w<0.)discard;gBl=1.-smoothstep(.014,.017,w);
      ` : `
      gBl=0.;gGr=0.;float z=vL.z,y=vL.y,ax=abs(vL.x);bool sd=ax>uZ.z*.80;
      float d1=length(vec2(z-uW.x,y-uW.z)),d2=length(vec2(z-uW.y,y-uW.z)),dw=min(d1,d2);if(sd&&dw<uW.w)discard;
      if(sd){gGr=max(gGr,1.-smoothstep(.0,.012,dw-uW.w));}
      float sideF=smoothstep(.55,.75,abs(vLN.x));
      // ドア
      float zc=(uD.x+uD.y)*.5,hz=(uD.x-uD.y)*.5;float dr=bx(vec2(z-zc,y-.78),vec2(hz,.50),.05);float g2=ln(dr,.0022);if(uD.z>-5.){float d3=bx(vec2(z-(uD.y+uD.z)*.5,y-.78),vec2((uD.y-uD.z)*.5,.50),.05);g2=max(g2,ln(d3,.0022)*step(uW.w+.05,length(vec2(z-uW.y,y-uW.z))));}
      gGr=max(gGr,g2*sideF);
      // 取っ手・モール・サイドシル
      float hd=bx(vec2(z-uD.y-.13,y-uB.z),vec2(.075,.016),.014);gBl=max(gBl,(1.-smoothstep(0.,.002,hd))*sideF);
      if(uD.w>.5){float two=1.-smoothstep(.0,.002,y-.515);gBl=max(gBl,two);float ml=1.-smoothstep(.012,.014,abs(y-.527));gBl=max(gBl,ml*.999);}
      gGr=max(gGr,ln(y-(uZ.w+.075),.0018)*sideF*step(uW.w,dw));
      // ボンネットとトランク
      float up=smoothstep(.55,.8,vLN.y);float hx=uZ.z*.80-.07*smoothstep(uC.x,uZ.x,z);float hh=max(ax-hx,max(uC.x+.05-z,z-(uZ.x-.13)));gGr=max(gGr,ln(hh,.0024)*max(up,smoothstep(.2,.5,vLN.z)*step(1.,z)));
      float tk=max(ax-uZ.z*.80,max(z-(uC.y+.02),uZ.y+.02-z));gGr=max(gGr,ln(tk,.0022)*up*step(z,0.));
      // フェンダーの継ぎ目とバンパー分割
      gGr=max(gGr,ln(z-(uW.x+uW.w+.05),.0022)*sideF*step(y,.66)*step(.0,z));gGr=max(gGr,ln(z-(uW.y-uW.w-.06),.0022)*sideF*step(y,.62)*step(z,0.));gGr=max(gGr,ln(y-uB.x,.0022)*step(uW.x+uW.w+.05,z));gGr=max(gGr,ln(y-uB.y,.0022)*step(z,uW.y-uW.w-.06));
      ` + (A ? `
      if(z>uZ.x-.62&&vLN.z>-.05){vec2 uv=vec2(vL.x/${AW.toFixed(2)}+.5,y/${AH.toFixed(2)});aC=texture2D(tFr,uv);aE=texture2D(tFe,uv).rgb*vec3(1.,0.,1.);}
      if(z<uZ.y+.40&&vLN.z<.05){vec2 uv=vec2(vL.x/${AW.toFixed(2)}+.5,y/${AH.toFixed(2)});aC=texture2D(tRr,uv);aE=texture2D(tRe,uv).rgb*vec3(0.,1.,1.);}
      if(z>uZ.x-1.35&&vLN.y>.45){vec4 h=texture2D(tHd,vec2(vL.x/${AW.toFixed(2)}+.5,(uZ.x-z)/${HZ.toFixed(2)}));aC=mix(aC,h,h.a);}
      if(uB.w>-8.&&sd){float q=bx(vec2((z-uB.w)+(y-.70)*.35,y-.70),vec2(.085,.12),.03);float k=1.-smoothstep(0.,.004,q);gBl=max(gBl,k);}
      gGr*=1.-aC.a;` : '') + (S.open ? `
      if(vLN.y>.5&&ax<uZ.z-.24&&z<uD.x-.10&&z>uD.y-.12)discard;` : '')) + (cabin && S.open ? `
      if(vL.z<uWs.x-.09)discard;` : '') + `
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),gBl);diffuseColor.rgb*=1.-.93*gGr;` + (A ? 'diffuseColor.rgb=mix(diffuseColor.rgb,aC.rgb,aC.a);float aM=aC.a*(1.-aE.b);' : '')],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.55,gBl);' + (A ? 'roughnessFactor=mix(roughnessFactor,mix(.75,.22,aE.b),aC.a);' : '')], ['#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*(1.-gBl);' + (A ? 'metalnessFactor*=1.-aC.a;' : '')],
    ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat*=(1.-gGr)*(1.-gBl*.88)' + (A ? '*(1.-aM*.95)' : '') + ';{float gd=smoothstep(.55,.18,vL.y);diffuseColor.rgb*=1.-gd*.35;}'], ...(A ? [['#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=aC.a*(vec3(1.,.93,.80)*(aC.rgb*.8+.2)*aE.r*uEm.x+vec3(1.,.07,.03)*(aC.r*.8+.2)*aE.g*uEm.y);']] : [])] });
}
export const plateTex = (() => { let t; return () => t || (t = canvasTex(330, 165, (g, w, h) => { g.fillStyle = '#e9ebe6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#185c33'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#12502b'; g.textAlign = 'center'; g.font = '700 38px "Zen Kaku Gothic New","Noto Sans JP",sans-serif'; g.fillText('峠 500', w / 2, 48); g.font = '700 34px "Zen Kaku Gothic New","Noto Sans JP",sans-serif'; g.fillText('た', 34, 118); g.font = '700 88px Arial,sans-serif'; g.fillText('13-86', w / 2 + 20, 138); })); })();

/* ---------- ホイール ---------- */
function wheel(S) {
  const g = new THREE.Group(), R = S.Rw, W = S.tw, rr = R * (S.rr || .70), lathe = (p, n = 48) => { const x = new THREE.LatheGeometry(p.map(q => new THREE.Vector2(q[0], q[1])), n); x.rotateZ(-Math.PI / 2); return x; }, h = W / 2;
  const tire = cm(new THREE.MeshStandardMaterial({ color: 0x101011, roughness: .86 }), 'tire', { vpars: 'varying vec3 vL;', v: [['#include <begin_vertex>', '#include <begin_vertex>\nvL=position;']], fpars: 'varying vec3 vL;', f: [['#include <map_fragment>', `float ra=length(vL.yz),an=atan(vL.y,vL.z);if(ra>${(R - .012).toFixed(4)}){float gx=abs(vL.x);float gr=max(1.-smoothstep(.0035,.0055,abs(gx-.032)),1.-smoothstep(.003,.005,abs(gx)));float sp=fract(an*${(R * 14).toFixed(3)}+gx*9.);gr=max(gr,step(sp,.09)*step(.034,gx));diffuseColor.rgb*=1.-.75*gr;}else{float rg=.5+.5*sin(ra*900.);diffuseColor.rgb*=.85+.2*rg;}`]] });
  g.add(new THREE.Mesh(lathe([[rr - .004, -h * .82], [rr + .012, -h * .93], [R * .86, -h * 1.02], [R * .955, -h * .93], [R * .992, -h * .74], [R, -h * .4], [R, h * .4], [R * .992, h * .74], [R * .955, h * .93], [R * .86, h * 1.02], [rr + .012, h * .93], [rr - .004, h * .82]], 56), tire));
  const c = new THREE.Color(S.rimc), rim = cm(new THREE.MeshPhysicalMaterial({ color: c, metalness: .75, roughness: .32, clearcoat: .5, clearcoatRoughness: .1 }), 'rim'), lip = cm(new THREE.MeshStandardMaterial({ color: 0xd9dcdf, metalness: 1, roughness: .16, side: 2 }), 'std'), dark = cm(new THREE.MeshStandardMaterial({ color: 0x0a0a0b, roughness: .8, side: 2 }), 'std');
  g.add(new THREE.Mesh(lathe([[rr - .035, -h * .8], [rr - .03, h * .2], [rr - .026, h * .74], [rr + .010, h * .80], [rr + .012, h * .92], [rr - .002, h * .95], [rr - .012, h * .86]], 48), lip));
  const f = h * .52, parts = [], spokes = { eight: 8, ten: 10, six: 6, seven: 7, multi: 12, vee: 10 }[S.rim] || 5, wide = { five: .060, ten: .020, six: .040, seven: .032, multi: .017, vee: .022 }[S.rim] || .034;
  for (let i = 0; i < spokes; i++) { const a = i / spokes * Math.PI * 2, b = new RoundedBoxGeometry(.034, rr - .035, wide, 3, .009); const p = b.attributes.position; for (let k = 0; k < p.count; k++) { const u = (p.getY(k) + (rr - .035) / 2) / (rr - .035); p.setZ(k, p.getZ(k) * lerp(1.55, .92, Math.min(1, u * 1.5))); p.setX(k, p.getX(k) + (S.rim === 'eight' ? -.030 * Math.sin(u * Math.PI) * .6 : .018 * u) - .004); } b.computeVertexNormals(); b.translate(f, (rr - .035) / 2 + .018, 0); b.rotateX(a + (S.rim === 'vee' ? (i % 2 ? -1 : 1) * .17 : 0)); parts.push(b); }
  const hub = lathe([[0, f + .024], [.026, f + .022], [.030, f + .012], [.062, f + .008], [.068, f - .01], [.066, f - .05]], 28); parts.push(hub); const strip = x => { const y = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(y.attributes)) if (!['position', 'normal', 'uv'].includes(k)) y.deleteAttribute(k); return y; };
  g.add(new THREE.Mesh(mergeGeometries(parts.map(strip)), rim)); const nuts = []; for (let i = 0; i < 4; i++) { const n = new THREE.CylinderGeometry(.0085, .0085, .02, 6); n.rotateZ(Math.PI / 2); n.translate(f + .015, .050 * Math.cos(i * Math.PI / 2 + .4), .050 * Math.sin(i * Math.PI / 2 + .4)); nuts.push(strip(n)); } g.add(new THREE.Mesh(mergeGeometries(nuts), lip));
  const disc = new THREE.Mesh(lathe([[.06, -.012], [rr * .80, -.012], [rr * .80, .010], [.06, .010]], 40), cm(new THREE.MeshStandardMaterial({ color: 0x8d8a86, metalness: .9, roughness: .34 }), 'std')); disc.position.x = -.005; g.add(disc); g.add(new THREE.Mesh(lathe([[0, -h * .75], [rr, -h * .75]], 24), dark));
  g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g;
}

/* ---------- 組み立て ---------- */
const col = c => new THREE.Color(c);
export function buildCar(def, colorIx = 0) {
  const S = def.b, em = new THREE.Vector2(); if (S.front) S.em = { value: em }; const root = new THREE.Group(), body = new THREE.Group(); root.add(body); const c = col(def.col[colorIx]); const std = (o, k = 'std') => cm(new THREE.MeshStandardMaterial(o), k);
  const M = { black: std({ color: 0x0c0c0d, roughness: .62 }), blk2: std({ color: 0x050505, roughness: .9, side: 2 }), chrome: std({ color: 0xe4e7ea, metalness: 1, roughness: .10 }), plate: std({ map: plateTex(), roughness: .5 }, 'map'), seat: std({ color: 0x17181b, roughness: .95 }), silver: std({ color: 0x8f9296, metalness: .9, roughness: .3 }) };
  const lens = (color, k) => cm(new THREE.MeshPhysicalMaterial({ color, roughness: .10, metalness: .0, clearcoat: 1, clearcoatRoughness: .02, emissive: color, emissiveIntensity: 0 }), k || 'lens', { vpars: 'varying vec3 vL;', v: [['#include <begin_vertex>', '#include <begin_vertex>\nvL=position;']], fpars: 'varying vec3 vL;', f: [['#include <color_fragment>', 'diffuseColor.rgb*=.55+.45*step(.18,fract(vL.x*55.))*step(.18,fract(vL.y*55.));'], ['#include <emissivemap_fragment>', 'totalEmissiveRadiance*=.55+.45*step(.18,fract(vL.x*55.))*step(.18,fract(vL.y*55.));']] });
  const pt = paint(S, c, false), pc = paint(S, c, true), add = (g, m, p, r) => { const x = new THREE.Mesh(g, m); if (p) x.position.set(...p); if (r) x.rotation.set(...r); x.castShadow = true; body.add(x); return x; };
  const RB = (w, h, d, r = .02) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), PB = cm(new THREE.MeshPhysicalMaterial({ color: c, roughness: .42, metalness: S.two ? 0 : .25, clearcoat: 1, clearcoatRoughness: .035 }), 'pb');
  add(bodyGeo(S), pt); add(cabinGeo(S), pc);
  const glass = cm(new THREE.MeshPhysicalMaterial({ color: 0x0a0f0e, roughness: .02, metalness: 0, transparent: true, opacity: .62, clearcoat: 1, clearcoatRoughness: 0, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), 'glass', { f: [['#include <opaque_fragment>', '#include <opaque_fragment>\n{float fr=pow(1.-saturate(dot(normal,geometryViewDir)),4.);gl_FragColor.a=mix(.62,.97,fr);}']] }); glass.onBeforeCompile = (f => sh => { f(sh); sh.fragmentShader = sh.fragmentShader.replace(NOBLUR, ''); })(glass.onBeforeCompile);
  const gg = cabinGeo(S, .012); if (S.open) { const p = gg.attributes.position, I = gg.index.array, o = []; for (let i = 0; i < I.length; i += 3) if (p.getZ(I[i]) > S.cab.ws[0] - .08) o.push(I[i], I[i + 1], I[i + 2]); gg.setIndex(o); } const gl = add(gg, glass); gl.castShadow = false; gl.renderOrder = 8;
  const hw = S.W / 2, zf = S.zf, zr = S.zf - S.L, top = curve(S.belt);
  // 床・ホイールハウス
  add(RB(S.W * (S.front ? .72 : .80), .10, S.L * (S.front ? .74 : .90), .03), M.blk2, [0, S.bottom + .03, zf - S.L / 2]); for (const z of S.wbz) { const w = new THREE.CylinderGeometry(S.Ra + .012, S.Ra + .012, S.W * .975, 28, 1, true, 0, Math.PI); w.rotateZ(Math.PI / 2); w.rotateX(-Math.PI / 2 * 0); const m = add(w, M.blk2, [0, S.Rw + .01, z]); m.rotation.x = 0; m.scale.set(1, 1, 1); m.castShadow = false; } if (S.front) { add(RB(S.W * .60, .26, S.L * .70, .05), M.blk2, [0, .40, zf - S.L / 2]); add(RB(S.W * .74, .10, 1.7, .03), M.blk2, [0, .56, S.doors[1] + .3]); } else add(RB(S.W * .62, .40, S.L * .82, .05), M.blk2, [0, .48, zf - S.L / 2]);
  // 室内
  if (S.open) add(RB(.95, .05, .12, .02), M.black, [0, S.cab.y0 + .19, S.doors[1] - .12]); const zc = S.doors[1]; for (const x of [-.34, .34]) { add(RB(.46, .16, .5, .06), M.seat, [x, .56, zc + .32]); add(RB(.46, .62, .15, .06), M.seat, [x, .84, zc + .03], [-.22, 0, 0]); add(RB(.24, .17, .09, .04), M.seat, [x, 1.16 * S.cab.H / 1.325, zc - .06], [-.18, 0, 0]); } add(RB(S.W * (S.front ? .74 : .82), .24, .34, .06), M.seat, [0, S.front ? S.cab.y0 - .115 : .80, S.doors[0] + (S.front ? -.06 : .06)]); const sw = add(new THREE.TorusGeometry(.165, .014, 8, 28), M.black, [-.34, .90, S.doors[0] - .20], [-.42, 0, 0]);
  // ドライバー
  const dm = std({ color: 0x2a2d35, roughness: .9 }), sk = std({ color: 0xb98a6c, roughness: .7 }); add(RB(.40, .48, .22, .1), dm, [-.34, .84, zc + .17], [-.12, 0, 0]); const hd = new THREE.SphereGeometry(.098, 18, 14); hd.scale(.92, 1.14, 1.05); add(hd, sk, [-.34, 1.17 * S.cab.H / 1.33, zc + .15]); const hr = new THREE.SphereGeometry(.108, 18, 12, 0, 7, 0, 1.75); add(hr, M.black, [-.34, 1.185 * S.cab.H / 1.33, zc + .135], [-.28, 0, 0]); for (const s of [-1, 1]) { const a = new Geo(); a.tube([-.34 + s * .19, 1.0, zc + .2], [-.34 + s * .15, .92, S.doors[0] - .22], .045, .034, 8); const g2 = a.build({ noColor: 1 }); add(g2, dm); }
  const L = { head: [], brake: [], tail: [], turn: [], rev: [] }, bz = S.two ? M.black : PB;
  const hl = lens(0xffffff, 'lensH'); hl.color.set(0xdfe6ea); hl.emissive.set(0xfff0d2); const br = lens(0x8a0608); br.emissive.set(0xff1408); const am = lens(0xd2600a); am.emissive.set(0xff7a10); const wh = lens(0xc9c9c9); const F = zf;
  const q0 = noseShift(S), zF = (y, x = 0) => zf + q0(y, zf) + .06 * (1 - (x / (hw - S.corner)) ** 2), zR = (y, x = 0) => zr + q0(y, zr) - .03 * (1 - (x / hw) ** 2);
  /* 前 */
  if (S.light === 'art') {
    const nb = S.sh.nb || 0, R0 = S.corner, wx = hw - Math.max(...S.sh.fl) - .075; const lipG = (out, y, h) => { const sp = new THREE.Shape(), N = 40, X = wx + out; for (let i = 0; i <= N; i++) { const x = -X + 2 * X * i / N, e = Math.max(0, Math.abs(x) - (X - R0)), z = F - nb - R0 + Math.sqrt(Math.max(0, R0 * R0 - e * e)) + .06 * (1 - (Math.min(1, Math.abs(x) / (X - R0 * .5))) ** 2) + out; i ? sp.lineTo(x, z) : sp.moveTo(x, z); } sp.lineTo(X, F - R0 - .28); sp.lineTo(-X, F - R0 - .28); const g = new THREE.ExtrudeGeometry(sp, { depth: h, bevelEnabled: false }); g.rotateX(Math.PI / 2); g.translate(0, y + h, 0); return g; }; add(lipG(.012, S.bottom - .022, .014), M.black); if (S.lip) add(lipG(.022, S.bottom - .008, .030), PB);
    if (S.scoop2) { const y = top(F - .78) + S.crown; add(RB(.52, .085, .40, .035), PB, [0, y + .012, F - .80], [.09, 0, 0]); add(RB(.45, .050, .04, .015), M.blk2, [0, y + .018, F - .585], [.09, 0, 0]); }
  } else if (S.light === 'quad') {
    add(RB(S.W * .955, .235, .17, .04), M.black, [0, .405, F - .035]); add(RB(S.W * .90, .045, .10, .02), M.black, [0, .26, F - .04]); add(RB(S.W * .84, .118, .05, .012), M.black, [0, .598, F + .015]); for (let i = 0; i < 4; i++) add(RB(.60, .008, .03, .003), M.silver, [0, .558 + i * .026, F + .046]);
    for (const s of [-1, 1]) { add(RB(.375, .122, .06, .012), M.chrome, [s * .515, .598, F + .006]); for (const q of [0, 1]) { add(RB(.168, .098, .02, .012), hl, [s * (.430 + q * .178), .598, F + .038 - q * .012]); } add(RB(.055, .10, .12, .012), am, [s * .742, .598, F - .045]); add(RB(.20, .052, .02, .01), am, [s * .50, .430, F + .052]); } add(RB(.40, .06, .02, .01), M.blk2, [0, .325, F + .050]); add(RB(S.W * .90, .02, .16, .008), M.black, [0, .205, F - .06]);
  } else {
    const b = S.vents; add(RB(S.W * .56, .150, .10, .03), M.blk2, [0, .330, F + .012]); for (let i = 0; i < 4; i++) add(RB(S.W * .53, .006, .02, .002), M.black, [0, .285 + i * .03, F + .058]); for (const s of [-1, 1]) { add(RB(.21, .13, .08, .03), M.blk2, [s * .66, .345, F - .055], [0, s * .22, 0]); const fg = new THREE.CylinderGeometry(.048, .048, .03, 24); fg.rotateX(Math.PI / 2); add(fg, wh, [s * .655, .345, F - .015], [0, s * .2, 0]);
      add(RB(.40, .108, .10, .03), M.blk2, [s * .60, .572, F - .050], [-.18, s * .33, s * -.03]); const pj = new THREE.SphereGeometry(.046, 24, 16); pj.scale(1, 1, .6); add(pj, hl, [s * .665, .574, F - .040]); const p2 = pj.clone(); add(p2, hl, [s * .525, .570, F + .000]); const cv = add(RB(.392, .100, .10, .03), glass, [s * .60, .574, F - .038], [-.18, s * .33, s * -.03]); cv.castShadow = false; cv.renderOrder = 9; add(RB(.055, .075, .06, .015), am, [s * .795, .572, F - .155], [0, s * .75, 0]); }
    add(RB(.40, .040, .04, .015), M.blk2, [0, .560, F + .040]); add(RB(S.W * .96, .016, .24, .006), M.black, [0, S.bottom - .012, F - .085]); if (b) for (const x of [-.32, .32]) add(RB(.20, .012, .26, .005), M.blk2, [x, top(1.45) + S.crown * .84 + .004, 1.45], [.10, 0, 0]); if (S.scoop) add(RB(.44, .030, .05, .01), M.blk2, [0, top(F - .5) + S.crown + .010, F - .49]);
  }
  const pl = new THREE.PlaneGeometry(.33, .165); S.front ? add(pl, M.plate, [0, S.pf, Math.max(zF(S.pf + .08), zF(S.pf - .08)) + .008]) : add(pl, M.plate, [0, S.two ? .415 : .455, F + (S.two ? .054 : .070)]);
  /* 後 */
  const Z = zr; const face = (g, m, p) => add(g, m, p);
  if (S.tail === 'art') { add(RB(S.W * .50, .06, .10, .02), M.black, [0, S.bottom + .02, zR(.2) + .06]); }
  else if (S.tail === 'wide') { add(RB(S.W * .955, .225, .17, .04), M.black, [0, .415, Z + .035]); add(RB(S.W * .885, .165, .05, .012), M.black, [0, .685, Z - .010]); for (const s of [-1, 1]) { add(RB(.225, .130, .03, .01), br, [s * .575, .685, Z - .032]); add(RB(.085, .060, .03, .008), am, [s * .400, .720, Z - .032]); add(RB(.085, .060, .03, .008), wh, [s * .400, .650, Z - .032]); L.tail.push(1); } add(RB(.62, .012, .02, .004), M.silver, [0, .772, Z - .03]); }
  else if (S.tail === 'bar') { add(RB(S.W * .84, .135, .06, .03), M.blk2, [0, .735, Z - .006]); for (const s of [-1, 1]) { add(RB(.40, .098, .03, .03), br, [s * .48, .737, Z - .030]); add(RB(.09, .075, .032, .02), am, [s * .235, .737, Z - .030]); } add(RB(.36, .05, .02, .01), std({ color: 0x3b0305, roughness: .2 }), [0, .737, Z - .030]); }
  else { for (const s of [-1, 1]) { add(RB(.34, .165, .06, .03), M.blk2, [s * .60, .765, Z - .002]); const rr = new THREE.CylinderGeometry(.062, .062, .03, 28); rr.rotateX(Math.PI / 2); add(rr, br, [s * .685, .765, Z - .032]); add(rr.clone(), br, [s * .540, .765, Z - .038]); add(RB(.30, .018, .03, .006), am, [s * .61, .690, Z - .030]); } }
  S.front ? add(pl.clone().rotateY(Math.PI), M.plate, [0, S.pr, Math.min(zR(S.pr + .08), zR(S.pr - .08)) - .008]) : add(pl.clone().rotateY(Math.PI), M.plate, [0, S.tail === 'wide' ? .665 : .53, Z - (S.tail === 'wide' ? .040 : .036)]); if (S.tail !== 'wide' && !S.front) { add(RB(S.W * .62, .10, .10, .03), M.black, [0, .235, Z + .03]); }
  const xm = cm(new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: .2, side: 2 }), 'std'); if (S.front) for (const [x, y, r] of S.ex) { const e = new THREE.CylinderGeometry(r, r, .22, 24, 1, true); e.rotateX(Math.PI / 2); add(e, xm, [x, y, zR(y) + .045]); add(new THREE.CircleGeometry(r * .92, 20).rotateY(Math.PI), M.blk2, [x, y, zR(y) + .01]); }
  else for (const s of [1]) { const e = new THREE.CylinderGeometry(def.ps > 200 ? .058 : .034, def.ps > 200 ? .058 : .034, .22, 24, 1, true); e.rotateX(Math.PI / 2); add(e, cm(new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 1, roughness: .2, side: 2 }), 'std'), [s * .47, .235, Z + .02]); add(new THREE.CircleGeometry(.05, 20).rotateY(Math.PI), M.blk2, [s * .47, .235, Z + .06]); }
  if (S.front) { const w = S.wing, ty = z => top(z) + S.crown * .6;
    if (w?.duck) add(RB(S.W * .66, .030, .16, .014), PB, [0, ty(Z + .10) + .022, Z + .09], [.22, 0, 0]);
    else if (w?.roof) { const C = curve(S.cab.top), z = S.cab.rw[1] - .02; add(RB(S.cab.wr * 1.86, .032, w.roof + .10, .014), w.black ? M.black : PB, [0, C(z + .06) + .020, z - w.roof / 2 + .05], [-.10, 0, 0]); add(RB(.26, .014, .03, .005), br, [0, C(z + .06) + .008, z - w.roof + .005]); }
    else if (w) { const m = w.c ? std({ color: w.c, roughness: .4 }) : PB, y = ty(Z + .2), W = S.W * w.w; add(RB(W, .024, w.ch, .011), m, [0, y + w.h, Z + .13], [.12, 0, 0]); if (w.two) add(RB(W * .97, .016, w.ch * .5, .007), m, [0, y + w.h - .075, Z + .17], [.10, 0, 0]);
      for (const s of [-1, 1]) if (w.hoop) { for (let i = 0; i < 5; i++) { const t = i / 4; add(RB(.030, w.h / 4 + .035, .16 - t * .02, .01), PB, [s * (w.px + .055 * Math.sin(t * 1.6)), y + w.h * t * .92 + .01, Z + .24 - t * .10], [-.30, 0, s * -.12]); } } else { add(RB(.028, w.h + .05, .14, .01), PB, [s * w.px, y + w.h / 2 - .01, Z + .16], [.1, 0, 0]); if (w.h > .18) add(RB(.014, .10, w.ch + .02, .006), m, [s * W * .497, y + w.h - .01, Z + .13], [.12, 0, 0]); } }
  } else if (S.spoiler === 'duck') { const g = RB(S.W * .84, .030, .20, .013); add(g, M.black, [0, .965, Z + .115], [.20, 0, 0]); add(RB(S.W * .78, .05, .06, .02), M.black, [0, .935, Z + .15]); }
  else { const H = S.spoiler === 'bigwing' ? .27 : .15, y = top(Z + .2) + S.crown * .6; add(RB(S.W * .88, .024, .22, .011), PB, [0, y + H, Z + .13], [.12, 0, 0]); for (const s of [-1, 1]) { add(RB(.026, H + .05, .15, .01), PB, [s * .60, y + H / 2 - .01, Z + .16], [.1, 0, 0]); if (S.spoiler === 'bigwing') add(RB(.016, .13, .25, .006), PB, [s * S.W * .44, y + H - .01, Z + .13]); } add(RB(.26, .012, .03, .005), br, [0, y + H - .002, Z + .02]); }
  /* ミラー・ワイパー・アンテナ・サイドスカート */
  for (const s of [-1, 1]) { const g = RB(.175, .115, .085, .035); add(g, S.two ? M.black : PB, [s * (hw + .045), S.cab.y0 + .085, S.doors[0] - .10], [0, s * -.12, 0]); add(new THREE.PlaneGeometry(.145, .088).rotateY(Math.PI), M.chrome, [s * (hw + .045), S.cab.y0 + .085, S.doors[0] - .145], [0, s * -.12, 0]); add(RB(.09, .03, .05, .012), M.black, [s * (hw - .03), S.cab.y0 + .05, S.doors[0] - .09]); add(RB(.045, .07, S.wbz[0] - S.wbz[1] - S.Ra * 2 - .06, .018), S.two ? M.black : PB, [s * (hw - .030), S.bottom + .012, (S.wbz[0] + S.wbz[1]) / 2]); const wp = new Geo(), wz = S.cab.top[S.cab.top.length - 1][0]; const w0 = [s * .15 + .1, S.cab.y0 + .035, wz + .01], w1 = [s * .15 - .32, S.cab.y0 + .085, wz - .055]; wp.tube(w0, w1, .006, .005, 5); add(wp.build({ noColor: 1 }), M.black); }
  const an = new Geo(); an.tube([.62, S.cab.y0 + .05, S.doors[0] + .12], [.60, S.cab.y0 + .72, S.doors[0] - .42], .0025, .0015, 4); add(an.build({ noColor: 1 }), M.black);
  // 車輪
  const wheels = []; const W0 = wheel(S); S.wbz.forEach((z, a) => [1, -1].forEach(s => { const h = new THREE.Group(), sp = new THREE.Group(), w = W0.clone(); if (s < 0) w.rotation.y = Math.PI; sp.add(w); h.add(sp); h.position.set(s * (hw - S.tw / 2 - .012), S.Rw, z); root.add(h); wheels.push({ h, sp, s, front: a === 0, y: S.Rw }); }));
  root.add(contact(S.W, S.L));
  return { root, body, wheels, R: S.Rw, headM: S.front ? [hl, { set emissiveIntensity(v) { em.x = v; } }] : [hl], brakeM: S.front ? [br, { set emissiveIntensity(v) { em.y = v; } }] : [br], half: [hw, S.L / 2], headPos: [[hw - .25, .6, zf + .1], [-hw + .25, .6, zf + .1]], tailPos: [[hw - .25, S.tail === 'wide' ? .685 : .75, zr - .06], [-hw + .25, S.tail === 'wide' ? .685 : .75, zr - .06]], exh: [.47, .235, zr], hood: [0, top(.9) + .36, .55], len: S.L, setColor: i => { const k = col(def.col[i]); [pt, pc, PB].forEach(m => m.color.copy(k)); } };
}
function contact(W, L) { const t = canvasTex(128, 256, (g, w, h) => { g.filter = 'blur(13px)'; g.fillStyle = 'rgba(0,0,0,.95)'; g.fillRect(27, 30, w - 54, h - 60); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.42, L * 1.24).rotateX(-Math.PI / 2), patch(new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .82, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, color: 0 }), { key: 'contact' })); m.position.y = .025; m.position.z = (0); m.renderOrder = 3; return m; }

/** glTFの高精細コンセプトカー */
export async function loadConcept(def, ix, onp) {
  const { GLTFLoader } = await import('../lib/GLTFLoader.js'); const gl = await new GLTFLoader().loadAsync('./tex/concept.glb', e => onp && e.total && onp(e.loaded / e.total)); const s = gl.scene, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  s.updateMatrixWorld(true); for (const n of ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR']) { const w = s.getObjectByName(n); if (!w) continue; const q = w.getWorldQuaternion(new THREE.Quaternion()), a = new THREE.Vector3(1, 0, 0).applyQuaternion(q), t = new THREE.Vector3(a.x < 0 ? -1 : 1, 0, 0), pq = w.parent.getWorldQuaternion(new THREE.Quaternion()); q.premultiply(new THREE.Quaternion().setFromUnitVectors(a, t)); w.quaternion.copy(pq.invert().multiply(q)); w.updateMatrixWorld(true); } const bb = new THREE.Box3().setFromObject(s, true), sz = bb.getSize(new THREE.Vector3()), k = 4.45 / Math.max(sz.x, sz.z); const wheels = [], paints = [], head = [], brake = [], done = new Map(), piv = new THREE.Group(); piv.scale.setScalar(k); if (sz.x > sz.z) piv.rotation.y = -Math.PI / 2; piv.position.y = -bb.min.y * k; piv.add(s); body.add(piv); piv.updateMatrixWorld(true);
  s.traverse(o => { if (!o.isMesh) return; o.castShadow = !/Interior|Seat|Engine/.test(o.name); const m0 = o.material; let m = done.get(m0); if (!m) { m = m0; const n = m.name || ''; if (/^Paint/.test(n)) paints.push(m); if (m.transmission > 0 || /Glass/.test(n)) { m = new THREE.MeshPhysicalMaterial({ color: 0x070a0a, roughness: .02, transparent: true, opacity: .66, clearcoat: 1 }); } if (/Headlight/.test(n)) head.push(m); if (/Brakelight/.test(n)) { m.emissive.set(0xff1408); brake.push(m); } m.iridescence = 0; cm(m, 'g' + (m.transparent ? 't' : 'o') + (m.map ? 1 : 0) + (m.normalMap ? 1 : 0)); done.set(m0, m); } o.material = m; });
  const v = new THREE.Vector3(); for (const [n, f] of [['WheelFrontL', 1], ['WheelFrontR', 1], ['WheelRearL', 0], ['WheelRearR', 0]]) { const w = s.getObjectByName(n); if (!w) continue; const b = new THREE.Box3().setFromObject(w, true), c = b.getCenter(v).clone(), h = new THREE.Group(), sp = new THREE.Group(); h.position.copy(c); root.add(h); h.add(sp); root.updateMatrixWorld(true); sp.attach(w); wheels.push({ h, sp, s: Math.sign(c.x), front: !!f, y: c.y, r: (b.max.y - b.min.y) / 2 }); }
  const setColor = i => paints.forEach((p, j) => { p.color.set(def.col[i]); p.map = null; if (/2/.test(p.name)) p.color.multiplyScalar(.18); p.needsUpdate = true; }); setColor(ix); root.add(contact(1.95, 4.45));
  return { root, body, wheels, R: wheels[0]?.r || .34, headM: head, brakeM: brake, half: [.98, 2.22], headPos: [[.7, .62, 2.1], [-.7, .62, 2.1]], tailPos: [[.7, .75, -2.2], [-.7, .75, -2.2]], exh: [.3, .35, -2.2], hood: [0, 1.12, .7], len: 4.45, setColor };
}
export const getCar = (def, ix, onp) => def.glb ? loadConcept(def, ix, onp).catch(() => buildCar(CARS[2], ix)) : Promise.resolve(buildCar(def, ix));
