// 実車に寄せた車体: 側面の折れ線・平面形・張り出しを車種ごとに持ち、灯火と開口は奥行きのある部品で作る
import { THREE, clamp, lerp, smooth, canvasTex, LITE, seg } from './core.js';

const mono = pts => { const n = pts.length, x = pts.map(p => p[0]), y = pts.map(p => p[1]), d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i])); m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]); return v => { if (v <= x[0]) return y[0]; if (v >= x[n - 1]) return y[n - 1]; let i = 0; while (v > x[i + 1]) i++; const h = x[i + 1] - x[i], t = (v - x[i]) / h, t2 = t * t, t3 = t2 * t; return y[i] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + y[i + 1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2); }; };

/* 前後の面を側面から見た凹凸 */
export function faceShift(S) { const f = mono(S.n.ff), r = mono(S.n.fr), zf = S.zf, zr = zf - S.L; return (y, z) => z > 0 ? f(y) * smooth(zf - .50, zf - .06, z) : -r(y) * smooth(zr + .45, zr + .05, z); }

/* 張り出し(ブリスター)フェンダー: p=2 で丸、大きいほど角ばる */
function flare(S, z, y) { let a = 0; S.wbz.forEach((wz, i) => { const f = S.n.fl[i], dz = z - wz, dy = y - S.Rw, p = f.p, d = (Math.abs(dz / (f.s || 1)) ** p + Math.abs(dy) ** p) ** (1 / p); a = Math.max(a, f.a * smooth(S.Ra + f.w + f.e, S.Ra + f.w, d)); }); return a * smooth(.16, .26, y); }

export function sharpBody(S, finish) {
  const N = S.n, top = mono(S.belt), zf = S.zf, zr = zf - S.L, R = S.corner, Rr = N.cornerR ?? R * .8, q0 = faceShift(S), hw0 = S.W / 2 - Math.max(N.fl[0].a, N.fl[1].a), cl = mono(N.crease), taper = mono([[zr, N.tp[1]], [zr + .55, N.tp[1] * .35], [zr + 1.3, 0], [zf - 1.4, 0], [zf - .55, N.tp[0] * .4], [zf, N.tp[0]]]), crown = mono([[zr, .022], [N.top[0][0], .03], [N.top[N.top.length - 1][0], .04], [zf - .5, .045], [zf, .02]]);
  const b = S.bottom; // 断面: 裾→折れ線→肩→上面。t は 0..1
  const sec = z => { const y = top(z), c = Math.min(cl(z), y - .05), w = hw0 - taper(z) - (N.waist || 0) * Math.exp(-(((z + .05) / .55) ** 2)), C = crown(z) * (N.cw || 1), rd = N.rd || 0, L = [[w - .11, b - .015], [w - .045, b], [w - .012, b + .045], [w - .004, b + .12], [w, Math.min(.46, c - .09)], [w + .001, Math.min(.60, c - .04)], [w - .002, c - .012], [w - .009, c + .004], [w - .032, y - .030], [w - .045, y - .010], [w - .068, y], [w * .72, y + C * .50], [w * .36, y + C * .90], [0, y + C]]; if (rd) [[.004, -.12], [.016, .30], [.046, .66], [.088, .89], [.155, 1]].forEach(([i, t], k) => { const q = L[6 + k]; q[0] = lerp(q[0], w - i, rd); q[1] = lerp(q[1], c + (y - c) * t, rd); }); return L; };
  const den = [2, 2, 2, 7, 7, 9, 2, 6, 2, 2, 7, 5, 4].map(d => LITE ? Math.ceil(d / 2) : d), zs = [];
  for (let i = 0; i <= 9; i++) { const a = (1 - i / 9) * Math.PI / 2; zs.push([zf - R + R * Math.sin(a), R * (1 - Math.cos(a))]); } const n = LITE ? 90 : 190; for (let i = 1; i < n; i++) zs.push([lerp(zf - R, zr + Rr, i / n), 0]); for (let i = 0; i <= 9; i++) { const a = i / 9 * Math.PI / 2; zs.push([zr + Rr - Rr * Math.sin(a), Rr * (1 - Math.cos(a))]); }
  const P = [], ix = [], rows = zs.map(([z, ins]) => { const s = sec(z), row = []; for (let k = 0; k < den.length; k++) for (let i = 0; i < den[k] + (k === den.length - 1 ? 1 : 0); i++) { const u = i / den[k]; let x = lerp(s[k][0], s[k + 1][0], u), y = lerp(s[k][1], s[k + 1][1], u); if (k < 9) x += flare(S, z, y); if (N.crest) S.wbz.forEach((wz, i) => { const [h, l] = N.crest[i]; if (h) y += h * smooth(cl(z), top(z), y) * smooth(.22, .52, x) * Math.exp(-(((z - wz) / l) ** 2)); }); x = Math.max(0, x - ins * clamp(x / .5, 0, 1)); for (const q of N.bump || []) { const [x0, x1, z0, z1, h, e = .05] = q; if (y > top(z) - .004) y += h * smooth(x0 - e, x0 + .001, x) * smooth(x1 + e, x1 - .001, x) * smooth(zf - z1 - .12, zf - z1, z) * smooth(zf - z0 + .06, zf - z0, z); } row.push([x, y, z + q0(y, z)]); } return row; });
  // 前後面のふくらみをボンネットとトランクまでなだらかにつなぐ
  const wE = [rows[0], rows[rows.length - 1]].map(r => Math.max(...r.map(p => p[0]))), bowAt = (e, x) => N.bow[e] * Math.max(0, 1 - (x / wE[e]) ** 2);
  rows.forEach((r, i) => { const z = zs[i][0], f = smooth(zf - .55, zf, z), b = smooth(zr + .45, zr, z); r.forEach(p => { p[2] += bowAt(0, p[0]) * f - bowAt(1, p[0]) * b; }); });
  const M = rows[0].length, V = M - 1;
  for (const s of [1, -1]) { const b0 = P.length / 3; rows.forEach(r => r.forEach(p => P.push(p[0] * s, p[1], p[2]))); for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < V; j++) { const a = b0 + i * M + j, c = a + M; s < 0 ? ix.push(a, a + 1, c, a + 1, c + 1, c) : ix.push(a, c, a + 1, a + 1, c, c + 1); } }
  for (const e of [0, 1]) { const r = rows[e ? rows.length - 1 : 0], b0 = P.length / 3, K = seg(24); for (let j = 0; j <= V; j++) for (let k = 0; k <= K; k++) { const q = 1 - 2 * k / K; P.push(r[j][0] * q, r[j][1], r[j][2] + (e ? -1 : 1) * (bowAt(e, r[j][0] * q) - bowAt(e, r[j][0]))); } for (let j = 0; j < V; j++) for (let k = 0; k < K; k++) { const a = b0 + j * (K + 1) + k, c = a + K + 1; e ? ix.push(a, a + 1, c, a + 1, c + 1, c) : ix.push(a, c, a + 1, a + 1, c, c + 1); } }
  return finish(P, ix);
}

/* 前(+1)・後(-1)から見た車体表面の z を引く */
export function surface(geo, sg, zmin) {
  const p = geo.attributes.position, I = geo.index.array, H = new Map(), q = .05, sub = []; const key = (a, b) => a * 1000 + b;
  for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i], I[i + 1], I[i + 2]]; if (Math.min(p.getZ(a) * sg, p.getZ(b) * sg, p.getZ(c) * sg) < zmin) continue; const X = [a, b, c].map(k => p.getX(k)), Y = [a, b, c].map(k => p.getY(k)); const ar = ((X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0])) * sg; if (ar <= 1e-9) continue; sub.push(a, b, c); for (let u = Math.floor(Math.min(...X) / q); u <= Math.floor(Math.max(...X) / q); u++) for (let v = Math.floor(Math.min(...Y) / q); v <= Math.floor(Math.max(...Y) / q); v++) { const k = key(u, v); let l = H.get(k); if (!l) H.set(k, l = []); l.push(a, b, c); } }
  const at = (x, y) => { let best = -1e9; const l = H.get(key(Math.floor(x / q), Math.floor(y / q))) || []; for (let i = 0; i < l.length; i += 3) { const [a, b, c] = [l[i], l[i + 1], l[i + 2]], x0 = p.getX(a), y0 = p.getY(a), x1 = p.getX(b) - x0, y1 = p.getY(b) - y0, x2 = p.getX(c) - x0, y2 = p.getY(c) - y0, d = x1 * y2 - x2 * y1, u = ((x - x0) * y2 - x2 * (y - y0)) / d, v = (x1 * (y - y0) - (x - x0) * y1) / d; if (u < -.001 || v < -.001 || u + v > 1.002) continue; const z = p.getZ(a) * (1 - u - v) + p.getZ(b) * u + p.getZ(c) * v; if (z * sg > best) best = z * sg; } return best < -1e8 ? null : best * sg; };
  return { at: (x, y) => { let z = at(x, y); for (let i = 1; z === null && i < 14; i++) z = at(x * (1 - i * .012), y); return z ?? sg * zmin; }, sub };
}

/* 穴の奥行き: 輪郭から内側へ壁を伸ばし、奥をふさぐ。左右2つぶん */
export function recess(poly, S, sg, depth, shrink = .92) {
  const pts = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .025)); for (let k = 0; k < m; k++) pts.push([lerp(a[0], b[0], k / m), lerp(a[1], b[1], k / m)]); }
  const c = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]), mid = poly.some(p => p[0] < .001); if (mid) c[0] = 0;
  const zs = pts.map(p => S.at(...p)), back = Math.min(...zs.map(z => z * sg)) - depth, W = [], B = [];
  for (const s of [1, -1]) { for (let i = 0; i < pts.length; i++) { const j = (i + 1) % pts.length, a = pts[i], b = pts[j], g = p => [(c[0] + (p[0] - c[0]) * shrink) * s, c[1] + (p[1] - c[1]) * shrink, back * sg], A = [a[0] * s, a[1], zs[i] - sg * .001], D = [b[0] * s, b[1], zs[j] - sg * .001]; if (!(a[0] < .001 && b[0] < .001)) W.push(...A, ...D, ...g(a), ...D, ...g(b), ...g(a)); B.push(...g(a), ...g(b), c[0] * s, c[1], back * sg); } }
  const mk = (P, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (uv) { const u = []; for (let i = 0; i < P.length; i += 3) u.push(P[i] * 5, P[i + 1] * 5); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); } g.computeVertexNormals(); return g; };
  return { wall: mk(W), back: mk(B, 1), z: back * sg };
}
/* 奥に見える網とインタークーラー(1枚=20cm) */
let T; export const cores = () => T || (T = [canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#0a0b0c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#34383b'; g.lineWidth = 3; for (let i = 0; i < 16; i++) for (let j = 0; j < 17; j++) { g.strokeRect(i * 16 + (j % 2 ? 8 : 0), j * 16, 16, 16); } }), canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#4b4f52'; g.fillRect(0, 0, w, h); g.fillStyle = '#26292b'; for (let i = 0; i < 64; i++) g.fillRect(i * 4, 0, 2, h); for (let j = 0; j < 8; j++) { const y = j * 32; g.fillStyle = '#a4a9ac'; g.fillRect(0, y, w, 11); g.fillStyle = '#6f7578'; g.fillRect(0, y + 8, w, 3); } })].map(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }));

/* 側面図: 窓(穴)・継ぎ目・取っ手。x=前後, y=高さ */
export const SW = 4.9, SH = 1.5;
export function sideTex(S) {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 627; const g = c.getContext('2d'), k = 2048 / SW, N = S.n; g.setTransform(-k, 0, 0, -k, 1024, 627); g.lineJoin = 'round';
  const path = (p, r) => { g.beginPath(); if (r) { const m = p.length, s = [(p[m - 1][0] + p[0][0]) / 2, (p[m - 1][1] + p[0][1]) / 2]; g.moveTo(...s); p.forEach((q, i) => g.arcTo(...q, ...p[(i + 1) % m], r)); g.closePath(); } else p.forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); };
  const line = (p, w = .005, col = 'rgba(4,4,5,.9)', r) => { g.strokeStyle = col; g.lineWidth = w; path(p, r); g.stroke(); };
  // 窓: 黒い縁 → くり抜き
  g.fillStyle = '#0a0b0c'; g.strokeStyle = '#0a0b0c'; g.lineWidth = .034; if (N.win.length) { path(N.win, .035); g.fill(); g.stroke(); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#ff00ff'; path(N.win, .03); g.fill(); }
  g.save(); path(N.win); g.clip(); for (const [z0, z1, w] of N.div) { g.strokeStyle = '#0a0b0c'; g.lineWidth = w; g.beginPath(); g.moveTo(z0, .85); g.lineTo(z1, 1.42); g.stroke(); } g.restore();
  // 扉
  for (const d of N.door) line(d, .0055, undefined, .05);
  const [a, b] = S.wbz, A = S.Ra; line([[a + A * .93, .43], [zfl(S, .6), N.seam[0]]], .0045); line([[b - A * .9, .47], [-zfl(S, 1), N.seam[1]]], .0045); line([[a - A - .03, .26], [b + A + .03, .26]], .004, 'rgba(4,4,5,.6)');
  for (const [z, y] of N.hnd) { g.fillStyle = 'rgba(0,0,0,.55)'; path([[z - .075, y - .024], [z + .075, y - .024], [z + .075, y + .024], [z - .075, y + .024]], .02); g.fill(); g.fillStyle = N.hndc || '#111214'; path([[z - .068, y - .006], [z + .066, y - .006], [z + .066, y + .018], [z - .068, y + .018]], .01); g.fill(); g.fillStyle = 'rgba(0,0,0,.8)'; g.beginPath(); g.arc(z - .105, y, .009, 0, 7); g.fill(); }
  if (N.mk) { const [z, y] = N.mk; g.fillStyle = '#d8790e'; path([[z - .035, y - .014], [z + .035, y - .014], [z + .035, y + .014], [z - .035, y + .014]], .008); g.fill(); line([[z - .035, y - .014], [z + .035, y - .014], [z + .035, y + .014], [z - .035, y + .014], [z - .035, y - .014]], .003); }
  if (N.fuel) { const [z, y] = N.fuel; line([[z - .075, y - .075], [z + .075, y - .075], [z + .075, y + .075], [z - .075, y + .075]], .004, undefined, .03); }
  for (const [p, col, r] of N.sfill || []) { g.fillStyle = col; path(p, r || .015); g.fill(); }
  for (const p of N.sline || []) line(p, .005);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const zfl = (S, i) => i === 1 ? S.L - S.zf : S.zf;

/* 車輪まわり: 折り返しと暗い内張り */
export function archGeo(S, geo, i) { const p = geo.attributes.position, R = S.Ra, wz = S.wbz[i], y0 = S.Rw + .01, N = seg(44), P = [], ix = [], xAt = (z, y) => { let b = 1e9, x = S.W / 2; for (let k = 0; k < p.count; k++) { const X = p.getX(k); if (X < S.W * .38) continue; const d = (p.getZ(k) - z) ** 2 + (p.getY(k) - y) ** 2; if (d < b) { b = d; x = X; } } return x; };
  const q = []; for (let k = 0; k <= N; k++) { const a = lerp(-.32, Math.PI + .32, k / N), z = wz + Math.cos(a) * R, y = y0 + Math.sin(a) * R; q.push([xAt(z, y), Math.max(y, S.bottom), z]); }
  for (const s of [1, -1]) { const b0 = P.length / 3; q.forEach(([x, y, z], k) => { P.push(x * s, y, z, (x + .004) * s, y + (y - y0) * .012, z + (z - wz) * .012, (x - .05) * s, y, z); }); for (let k = 0; k < N; k++) { const a = b0 + k * 3; ix.push(a, a + 1, a + 3, a + 1, a + 4, a + 3, a, a + 3, a + 2, a + 2, a + 3, a + 5); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; }

/* 部品の取り付け。c = 車体側の材料と道具 */
export function dress(S, c) {
  const { add, RB, M, PB, hl, br, am, wh, front, rear, geo, cover, std } = c, N = S.n, hw = S.W / 2, hw0 = hw - Math.max(N.fl[0].a, N.fl[1].a), top = mono(S.belt), zf = S.zf, zr = zf - S.L, two = f => { f(1); f(-1); };
  const wall = std({ color: 0x0b0c0d, roughness: .75, side: 2 }), buck = std({ color: 0x2b2f32, metalness: .55, roughness: .35, side: 2 }), chrome = std({ color: 0xdfe4e7, metalness: 1, roughness: .13, side: 2 }), [tm, tc] = cores(), net = std({ map: tm, roughness: .8, side: 2 }, 'map'), core = std({ map: tc, metalness: .55, roughness: .5, side: 2 }, 'map');
  S.wbz.forEach((z, i) => add(archGeo(S, geo, i), std({ color: 0x101113, roughness: .6, side: 2 })));
  // 開口
  for (const o of N.open) { const r = recess(o.p, front, 1, o.d || .10, o.d2 || .96); add(r.wall, wall); add(r.back, o.ic ? core : net); for (const [y, x0, x1, h] of o.bar || []) for (const s of x0 ? [1, -1] : [1]) add(RB(x0 ? x1 - x0 : x1 * 2, h, .02, .004), o.bc ? PB : M.black, [s * (x0 ? (x0 + x1) / 2 : 0), y, front.at((x0 + x1) / 2, y) - .02], [0, x0 ? s * Math.atan2(front.at(x0, y) - front.at(x1, y), x1 - x0) : 0, 0]); for (const [x, y0, y1, w] of o.post || []) two(s => add(RB(w, y1 - y0, .03, .005), M.black, [s * x, (y0 + y1) / 2, front.at(x, (y0 + y1) / 2) - .022])); }
  // 前照灯: 器・反射鏡・球・透明な覆い
  for (const l of N.lamp) { const r = recess(l.p, front, 1, .055, .97); add(r.wall, buck); add(r.back, buck); for (const [x, y, R, k] of l.b) two(s => { const z = N.slope ? front.at(x, y + R * .95) - .012 : front.at(x, y) - .030, g = new THREE.LatheGeometry([[R * .25, -.030], [R * .6, -.024], [R * .88, -.008], [R, .008], [R * 1.06, .008]].map(q => new THREE.Vector2(...q)), seg(28)); g.rotateX(Math.PI / 2); add(g, chrome, [s * x, y, z]); const b = new THREE.SphereGeometry(k === 'proj' ? R * .72 : R * .42, seg(18), seg(12)); b.scale(1, 1, .55); add(b, hl, [s * x, y, z - (k === 'proj' ? .006 : .014)]); }); if (l.a) two(s => { const [x, y, w, h, t = 0] = l.a; add(RB(w, h, .03, .008), am, [s * x, y, front.at(x, y) - .030], [0, s * t, 0]); }); }
  if (N.lamp.length) { const g = geo.clone(); g.setIndex(front.sub); const m = add(g, cover); m.castShadow = false; m.renderOrder = 9; }
  for (const [x, y, r] of N.fog || []) two(s => { const z = front.at(x, y), g = new THREE.SphereGeometry(r, seg(24), seg(12), 0, 7, 0, 1.2); g.rotateX(Math.PI / 2); g.scale(1, 1, .32); add(g, wh, [s * x, y, z - r * .16], [0, s * .10, 0]); add(new THREE.TorusGeometry(r, r * .13, seg(8), seg(28)), M.black, [s * x, y, z + .002], [0, s * .10, 0]); });
  for (const [x, y, w, h] of N.ind || []) two(s => { const t = Math.atan2(front.at(x - .04, y) - front.at(x + .04, y), .08); add(RB(w, h, .022, .008), am, [s * x, y, front.at(x, y) - .002], [0, s * t, 0]); });
  // 線状の灯り
  for (const [P, r, m] of [...(N.drl || []).map(q => [...q, hl]), ...(N.rl || []).map(q => [...q, br])]) { const f = m === hl ? front : rear, dz = m === hl ? -.012 : -.001; two(s => { const q = [], put = (x, y) => q.push(new THREE.Vector3(s * x, y, f.at(x, y) + dz)); for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 5; k++) put(lerp(P[i][0], P[i + 1][0], k / 5), lerp(P[i][1], P[i + 1][1], k / 5)); put(...P[P.length - 1]); add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(q), LITE ? q.length : q.length * 2, r, LITE ? 4 : 6), m); }); }
  // 尾灯
  for (const [x, y, r, k] of N.tail || []) two(s => { const e = .03, t = Math.atan2(rear.at(x + e, y) - rear.at(x - e, y), 2 * e), v = Math.atan2(rear.at(x, y + e) - rear.at(x, y - e), 2 * e), G = new THREE.Group(); G.position.set(s * x, y, rear.at(x, y)); G.rotation.set(-v, -s * t, 0); const d = new THREE.SphereGeometry(r, seg(28), seg(10), 0, 7, 0, 1.25); d.rotateX(-Math.PI / 2); d.scale(1, 1, .24); const p = (g, m, z) => { const o = new THREE.Mesh(g, m); o.position.z = z; o.castShadow = false; G.add(o); }; p(d, br, r * .07); p(new THREE.TorusGeometry(r * 1.02, r * .085, seg(8), seg(32)), k === 'c' ? chrome : M.black, -.002); if (k !== 'o') p(new THREE.TorusGeometry(r * .46, r * .05, 6, seg(24)), M.black, -r * .13); c.body.add(G); });
  // 室内の内張り
  const zb = N.top[0][0] + .12, zc = N.top[N.top.length - 1][0] - .03, tub = new THREE.BoxGeometry((S.cab.wb - .02) * 2, .60, zc - zb); add(tub, std({ color: 0x141517, roughness: .9, side: 1 }), [0, S.cab.y0 - .29, (zb + zc) / 2]).castShadow = false; add(RB(S.cab.wb * 1.8, .03, .42, .01), M.seat, [0, S.cab.y0 + .02, zb + .24]);
  // 裾
  two(s => { add(RB(.055, .10, S.wbz[0] - S.wbz[1] - S.Ra * 2 - .02, .018), PB, [s * (hw0 - .004 + (N.sk || 0)), S.bottom + .035, (S.wbz[0] + S.wbz[1]) / 2]); });
  if (N.diff) { add(RB(1.02, .02, .34, .006), M.black, [0, S.bottom - .005, zr + .17], [.10, 0, 0]); for (const x of [-.42, -.21, 0, .21, .42]) add(RB(.012, .11, .26, .004), M.black, [x, S.bottom + .035, zr + .14]); }
  // ボンネットの羽板
  for (const [x0, x1, z0, z1, n] of N.vent || []) for (let i = 0; i < n; i++) { const d = lerp(z0, z1, (i + .5) / n), z = zf - d; add(RB(x1 - x0, .006, (z1 - z0) / n * .72, .002), PB, [(x0 + x1) / 2, top(z) + .046 + (N.vh || 0), z], [-.30, 0, 0]); }
  // 羽根
  const w = N.wing; if (w) {
    const m = w.c ? std({ color: w.c, roughness: .35 }) : PB, foil = (W, ch, t, y, z, a) => { const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.bezierCurveTo(0, t * .9, ch * .3, t, ch * .45, t * .85); sh.lineTo(ch, t * .15); sh.lineTo(ch, 0); sh.bezierCurveTo(ch * .5, -t * .1, 0, -t * .5, 0, 0); const g = new THREE.ExtrudeGeometry(sh, { depth: W, bevelEnabled: false, curveSegments: seg(8) }); g.translate(-ch / 2, 0, -W / 2); g.rotateY(Math.PI / 2); add(g, m, [0, y, z], [a, 0, 0]); };
    const y = w.y ?? top(zr + .15) + .03, z = zr + w.z, W = S.W * w.w; foil(W, w.ch, w.t || .028, y + w.h, z, w.a ?? .12); if (w.two) foil(W * .985, w.two[1], .018, y + w.h - w.two[0], z + (w.two[2] || 0), .06);
    const slab = (x, th, P, mm) => { const s = new THREE.Shape(); P.forEach((q, i) => i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])); const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: .004, bevelThickness: .004, bevelSegments: LITE ? 1 : 2 }); g.translate(0, 0, -th / 2); g.rotateY(-Math.PI / 2); add(g, mm, [x, y, z]); };
    two(s => { if (w.up) slab(s * w.px, w.pt || .03, w.up, w.uc ? M.black : PB); if (w.end) slab(s * W / 2, .010, w.end.map(q => [q[0], q[1] + w.h]), m); }); if (w.lamp !== 0) add(RB(.22, .012, .012, .004), br, [0, y + w.h + .006 + w.ch * .42 * Math.tan(w.a ?? .12), z - w.ch * .5]);
  }
}
/* 制動装置のはさみ(回らない側に付く) */
export function caliper(S, RB, mat, front) { const m = new THREE.Mesh(RB(.055, .165, .070, .018), mat), r = S.Rw * (S.rr || .7) * .72, a = front ? 2.75 : .4; m.position.set(0, Math.sin(a) * r, Math.cos(a) * r); m.rotation.x = -a; return m; }
