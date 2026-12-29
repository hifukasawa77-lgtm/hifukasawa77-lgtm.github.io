// 車両運動: 前後2輪モデル + 摩擦円 + 荷重移動。勾配と片勾配も効く
import { clamp, lerp, smooth } from './core.js';
const G = 9.81;

export class Vehicle {
  constructor(def, tr, wet) { this.p = def.ph; this.def = def; this.tr = tr; this.wet = wet; this.mu = this.p.grip * 1.32 * (wet ? (def.drive === '4WD' ? .82 : .74) : 1); this.reset(0, 0); }
  reset(s, d) {
    const o = this.tr.pos(s, d); this.x = o.x; this.z = o.z; this.y = o.y; this.psi = Math.atan2(o.tz, o.tx); this.u = 0; this.v = 0; this.r = 0; this.steer = 0; this.ax = 0; this.ay = 0; this.s = s; this.d = d; this.f = s / this.tr.step; this.gear = 1; this.rpm = 1000; this.shift = 0; this.slipR = 0; this.slipF = 0; this.spin = 0; this.lock = 0; this.hit = 0; this.hitT = 9; this.gut = 0; this.wh = [0, 0]; this.pit = 0; this.rol = 0; this.boost = 0; this.thr = 0; this.brk = 0; this.rel = 0; this.hb = 0; this.wrong = 0; this.pose();
  }
  get speed() { return Math.hypot(this.u, this.v); }
  get beta() { return this.speed > 3 ? Math.atan2(this.v, Math.abs(this.u)) : 0; }
  update(dt, inp) { const n = Math.max(1, Math.ceil(dt / (1 / 240))); for (let i = 0; i < n; i++) this.step(dt / n, inp); this.pose(); }
  step(dt, inp) {
    const p = this.p, tr = this.tr, m = p.mass, wb = p.wb, lr = p.bal * wb, lf = wb - lr, Iz = m * lf * lr * 1.05, sp = Math.max(this.speed, .1), beta = this.beta;
    this.thr += (inp.thr - this.thr) * Math.min(1, dt * 14); this.brk += (inp.brk - this.brk) * Math.min(1, dt * 16); this.hb = inp.hb ? 1 : 0;
    // 舵: 速度で最大舵角を絞り、流れたら進行方向へ自動でカウンターを当てる
    const dmax = lerp(.60, .135, smooth(3, 42, sp)), slide = smooth(.05, .22, Math.abs(beta)), tgt = clamp(inp.steer * dmax * (1 + slide * .8) + beta * .82 * slide, -.72, .72);
    this.steer += clamp(tgt - this.steer, -dt * 5.2, dt * 5.2);
    // 変速
    const ratio = p.gears[this.gear - 1] * p.fd, wr = 2 * Math.PI * .30; const rw = Math.abs(this.u) / wr * 60 * ratio * (1 + this.spin * .35); this.shift = Math.max(0, this.shift - dt);
    this.rpm += (clamp(Math.max(rw, 950 + this.thr * (sp < 6 ? 3600 : 700)), 900, p.redline * 1.02) - this.rpm) * Math.min(1, dt * 16);
    if (this.shift <= 0) { if (this.rpm > p.redline * .965 && this.gear < p.gears.length) { this.gear++; this.shift = .20; this.up = 1; } else if (this.gear > 1) { const lo = rw * p.gears[this.gear - 2] / p.gears[this.gear - 1]; if (lo < p.redline * (this.thr > .6 ? .80 : .74)) { this.gear--; this.shift = .16; this.down = 1; } } }
    const rn = this.rpm / p.redline, curve = clamp(.42 + 1.1 * rn - .55 * rn * rn, .4, 1); this.boost += ((p.turbo ? this.thr * smooth(.32, .6, rn) : 0) - this.boost) * Math.min(1, dt * (this.thr > .5 ? 3.2 : 9));
    let drive = this.thr * (this.shift > 0 ? .1 : 1) * p.pw * 1180 * curve * (p.turbo ? .74 + .26 * this.boost : 1) / Math.max(sp, 7.5) * .92; if (sp > 78) drive *= .2;
    let brake = this.brk * m * G * 1.02 * this.mu; if (this.u < .4 && this.brk > 0) { if (this.u > -5 && inp.rev) { drive = -m * 3.0; brake = 0; } }
    // 荷重
    const dz = clamp(m * this.ax * .46 / wb, -m * 2.6, m * 2.6), Nf = Math.max(m * G * p.bal - dz, m), Nr = Math.max(m * G * (1 - p.bal) + dz, m);
    const f = this.f, k = tr.at(tr.k, f), hw = tr.at(tr.hw, f); let mu = this.mu, muF = mu;
    // 溝: 内輪をイン側の側溝へ落とすと踏ん張る
    const inside = Math.sign(k) * this.d; const wIn = inside + .74; this.gut = Math.abs(k) > .012 && wIn > hw - .06 && wIn < hw + .62 && sp > 8 ? 1 : 0; if (this.gut) { mu *= 1.17; muF *= 1.22; }
    const uu = Math.max(Math.abs(this.u), 2.5), af = Math.atan2(this.v + lf * this.r, uu) - this.steer * Math.sign(this.u || 1), ar = Math.atan2(this.v - lr * this.r, uu);
    let Fxr = drive * p.rearDrive, Fxf = drive * (1 - p.rearDrive); const sg = Math.sign(this.u) * smooth(0, .8, Math.abs(this.u)); Fxf -= brake * .66 * sg; Fxr -= brake * .34 * sg; const capF = muF * Nf, capR = mu * Nr;
    let eR = 1, eF = 1; this.spin = 0; this.lock = 0;
    if (Math.abs(Fxr) > capR * .96) { this.spin = drive > 0 ? clamp(Math.abs(Fxr) / capR - .96, 0, 1) : 0; if (brake) this.lock = 1; Fxr = Math.sign(Fxr) * capR * .93; eR = .48; } else eR = Math.sqrt(1 - (Fxr / capR) ** 2 * .82);
    if (Math.abs(Fxf) > capF * .97) { Fxf = Math.sign(Fxf) * capF * .92; eF = .55; } else eF = Math.sqrt(1 - (Fxf / capF) ** 2 * .75);
    if (this.hb) { Fxr = -Math.sign(this.u) * capR * .55; eR = .34; }
    // 流れている間のアクセルは後輪の横力を抜き、ドリフトを維持できる
    if (slide > .3 && this.thr > .3) eR *= 1 - .16 * this.thr * p.rearDrive;
    const pac = (a, B, C) => Math.sin(C * Math.atan(B * a)), Fyf = -capF * eF * pac(af, 9.5, 1.42), Fyr = -capR * eR * pac(ar, 11.5, 1.36);
    const g = tr.at(tr.grade, f), b = tr.at(tr.bank, f), th = Math.atan2(tr.at(tr.tz, f), tr.at(tr.tx, f)), rel = this.psi - th, cs = Math.cos(rel), sn = Math.sin(rel); this.rel = Math.atan2(sn, cs);
    const gx = -G * (g * cs - b * sn), gy = -G * (-g * sn - b * cs), cd = Math.cos(this.steer), sd = Math.sin(this.steer);
    const drag = .00042 * this.u * Math.abs(this.u) + .12 * Math.sign(this.u) * smooth(0, 1, Math.abs(this.u)) + (Math.abs(this.d) + .7 > hw && !this.gut ? .9 * sg : 0) + (this.thr < .05 ? .55 * sg * rn : 0);
    const ax = (Fxr + Fxf * cd - Fyf * sd) / m + gx - drag, ay = (Fyr + Fyf * cd + Fxf * sd) / m + gy;
    this.u += (ax + this.v * this.r) * dt; this.v += (ay - this.u * this.r) * dt; let Mz = (lf * (Fyf * cd + Fxf * sd) - lr * Fyr) / Iz; Mz -= this.r * (.8 + slide * 1.5) + (Math.abs(beta) > .62 ? (this.r - 0) * 4.5 : 0); this.r += Mz * dt;
    if (sp < 2.5) { const q = Math.min(1, dt * 8); this.v -= this.v * q; this.r += (this.u * Math.tan(this.steer) / wb - this.r) * q; if (this.brk > .3 && !inp.rev && Math.abs(this.u) < .4) this.u = 0; }
    this.ax += (ax - this.ax) * Math.min(1, dt * 9); this.ay += (ay - this.ay) * Math.min(1, dt * 9); this.slipR += ((Math.abs(ar) > .12 || this.hb ? smooth(.10, .34, Math.abs(ar)) + this.hb * .5 : 0) * smooth(3, 8, sp) - this.slipR) * Math.min(1, dt * 14); this.slipF += (smooth(.13, .3, Math.abs(af)) * smooth(4, 9, sp) - this.slipF) * Math.min(1, dt * 14);
    this.psi += this.r * dt; const c = Math.cos(this.psi), s = Math.sin(this.psi); this.x += (this.u * c - this.v * s) * dt; this.z += (this.u * s + this.v * c) * dt;
    const pr = tr.project(this.x, this.z, this.s); this.s = pr.s; this.f = pr.f; this.d = pr.d;
    // ガードレール/擁壁
    this.hitT += dt; const ext = .80 + 1.25 * Math.abs(Math.sin(this.rel)), lim = hw + .93 - ext;
    if (Math.abs(this.d) > lim) {
      const q = Math.sign(this.d), nx = -Math.sin(th) * q, nz = Math.cos(th) * q; const wx = this.u * c - this.v * s, wz = this.u * s + this.v * c, vn = wx * nx + wz * nz, ov = Math.abs(this.d) - lim; this.x -= nx * ov; this.z -= nz * ov; this.d = q * lim;
      if (vn > 0) { const tx = Math.cos(th), tz = Math.sin(th); let vt = wx * tx + wz * tz; vt *= 1 - clamp(dt * .9 + (vn > .5 ? .01 + vn * .026 : 0), 0, .30); const vn2 = -vn * .22, X = tx * vt + nx * vn2, Z = tz * vt + nz * vn2; this.u = X * c + Z * s; this.v = -X * s + Z * c; if (vn > .5) { this.hit = Math.max(this.hit, clamp(vn / 8, .08, 1)); this.hitT = 0; this.hitSide = q; } if (vn > .5) this.r = this.r * .55 - this.rel * clamp(vn * .32, 0, 1.3); }
      if (Math.abs(this.rel) < 1.57 && this.rel * q > 0) { this.psi -= this.rel * dt * 2.6; this.r *= 1 - dt * 3; }
    }
    // コース端
    if (this.s < 3 && this.u < 0 || this.s > tr.len - 5) this.u *= 1 - dt * 6; this.wh[0] += this.u / .3 * dt; this.wh[1] += (this.hb ? 0 : this.u / .3 * (1 + this.spin * 1.6)) * dt; this.wrong = Math.abs(this.rel) > 1.9 && sp > 4 ? this.wrong + dt : 0;
  }
  pose() { const tr = this.tr, f = this.f, g = tr.at(tr.grade, f), b = tr.at(tr.bank, f), c = Math.cos(this.rel), s = Math.sin(this.rel); this.y = tr.surfY(f, this.d) - (this.gut ? .035 : 0); this.gp = g * c - b * s; this.gr = -g * s - b * c; /* 前方/右方向の勾配 */ this.pit += (clamp(-this.ax * .0052, -.05, .055) - this.pit) * .18; this.rol += (clamp(this.ay * .0078, -.085, .085) - this.rol) * .16; }
}

/** 走行ラインと速度プロファイル */
export class Line {
  constructor(tr, margin = 1.35) {
    const n = tr.n, d = this.d = new Float32Array(n), X = new Float32Array(n), Z = new Float32Array(n), up = i => { X[i] = tr.x[i] - tr.tz[i] * d[i]; Z[i] = tr.z[i] + tr.tx[i] * d[i]; }; for (let i = 0; i < n; i++) up(i);
    for (let it = 0; it < 260; it++) { const h = it < 120 ? 3 : it < 200 ? 2 : 1; for (let i = h; i < n - h; i++) { const mx = (X[i - h] + X[i + h]) / 2 - X[i], mz = (Z[i - h] + Z[i + h]) / 2 - Z[i], e = mx * -tr.tz[i] + mz * tr.tx[i], L = tr.hw[i] - margin; d[i] = clamp(d[i] + e * .8, -L, L); up(i); } }
    const k = this.k = new Float32Array(n); for (let i = 2; i < n - 2; i++) { const ax = X[i] - X[i - 2], az = Z[i] - Z[i - 2], bx = X[i + 2] - X[i], bz = Z[i + 2] - Z[i], la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), c = (ax * bz - az * bx) / (la * lb); k[i] = 2 * Math.asin(clamp(c, -1, 1)) / (la + lb); } this.tr = tr;
  }
  profile(mu, pw, mass, skill = 1) { const n = this.tr.n, v = new Float32Array(n), st = this.tr.step, A = mu * G * .90; for (let i = 0; i < n; i++) { let m = 0; for (let j = -2; j <= 2; j++) m = Math.max(m, Math.abs(this.k[clamp(i + j, 0, n - 1)])); v[i] = Math.min(62, Math.sqrt(A / Math.max(m, 1e-4)) * skill); } for (let i = n - 2; i >= 0; i--) { const g = this.tr.grade[i]; v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * (A * .72 + g * G) * st)); } return v; }
}
/** 物理車を走らせる操作役 (デモ走行・ゴール後) */
export function autopilot(car, line, prof, out, gain = 1) { const tr = car.tr, sp = car.speed, la = 5 + sp * .42, fi = Math.min(tr.n - 2, (car.s + la) / tr.step), dt = tr.at(line.d, fi), o = tr.pos(fi * tr.step, dt), a = Math.atan2(o.z - car.z, o.x - car.x) - car.psi, e = Math.atan2(Math.sin(a), Math.cos(a)), need = Math.atan(2 * car.p.wb * Math.sin(e) / la), dmax = lerp(.60, .135, smooth(3, 42, sp)); out.steer = clamp(need * 1.35 / dmax, -1, 1); const tv = tr.at(prof, (car.s + sp * .12) / tr.step) * gain; out.thr = sp < tv ? clamp((tv - sp) * .7, 0, 1) : 0; out.brk = sp > tv + .6 ? clamp((sp - tv) * .32, 0, 1) : 0; out.hb = false; out.rev = false; return out; }

/** ライバル: ラインに沿う軽量モデル */
export class Rival {
  constructor(def, tr, line, wet, level) { this.def = def; this.tr = tr; this.line = line; const p = def.ph; this.p = p; this.level = level; const mu = p.grip * 1.32 * (wet ? .76 : 1); this.prof = line.profile(mu, p.pw, p.mass, [.90, .985, 1.05][level]); this.s = 0; this.d = 0; this.v = 0; this.yaw = 0; this.steer = 0; this.brk = 0; this.wh = 0; this.off = 0; this.o = {}; this.pit = 0; this.rol = 0; this.slip = 0; this.rpm = 1000; }
  reset(s, d) { this.s = s; this.d = d; this.v = 0; this.yaw = 0; this.off = d; this.hold = 1; }
  update(dt, pl, go) {
    const tr = this.tr, f = this.s / tr.step, gap = this.s - pl.s, p = this.p; let tv = go ? tr.at(this.prof, f + this.v * .1 / tr.step) : 0;
    tv *= 1 + clamp(-gap - 12, 0, 70) * [.0012, .0016, .0018][this.level] - clamp(gap - 14, 0, 80) * [.0036, .0024, .0014][this.level];
    const acc = Math.min(p.pw * 1000 / p.mass / Math.max(this.v, 8) * .88, 6.0) - tr.at(tr.grade, f) * G; const v0 = this.v; if (this.v < tv) this.v = Math.min(tv, this.v + acc * dt); else this.v = Math.max(tv, this.v - 9.5 * dt); const a = (this.v - v0) / Math.max(dt, 1e-4); this.brk = a < -2.5 || !go && this.v > 0 ? 1 : 0; this.s = Math.min(tr.len - 6, this.s + this.v * dt);
    let td = tr.at(this.line.d, this.s / tr.step); const hw = tr.at(tr.hw, f); // 並んだら相手のスペースを残す
    if (Math.abs(gap) < 7.5 && this.v > 2) { const q = this.d >= pl.d ? 1 : -1; const w = q > 0 ? Math.max(td, pl.d + 1.95) : Math.min(td, pl.d - 1.95); td = clamp(w, -hw + 1.0, hw - 1.0); } this.hold = Math.max(0, this.hold - dt * .35 * (this.v > 12 ? 1 : 0)); td = lerp(td, this.off, this.hold);
    const vd = clamp((td - this.d) * 2.2, -this.v * .16 - .02, this.v * .16 + .02); this.d += vd * dt; const k = tr.at(this.line.k, f + 1), lat = this.v * this.v * k; const dr = clamp(Math.sign(k) * smooth(6.5, 12.5, Math.abs(lat)) * .34, -.34, .34); this.yaw += (dr + Math.atan2(vd, Math.max(this.v, 5)) - this.yaw) * Math.min(1, dt * 4); this.slip = smooth(.10, .3, Math.abs(this.yaw)); this.steer += (clamp(k * 2.6 - this.yaw * 1.1, -.55, .55) - this.steer) * Math.min(1, dt * 8);
    this.wh += this.v / .3 * dt; this.pit += (clamp(-a * .005, -.045, .05) - this.pit) * Math.min(1, dt * 7); this.rol += (clamp(-lat * .0065, -.08, .08) - this.rol) * Math.min(1, dt * 7); const g = clamp(Math.floor(this.v / 11), 0, 4); this.rpm = p.redline * clamp(.45 + (this.v - g * 11) / 11 * .5, .2, 1); tr.pos(this.s, this.d, this.o);
  }
}

/** フリーラン: 自分の車を走行ラインに乗せ、曲率を先読みして車体を流し続ける運転手。結果は Vehicle の状態へ書き込む */
export class Drifter {
  constructor(car, line, wet) {
    this.c = car; const tr = this.tr = car.tr, n = tr.n; this.line = line; const p = car.p; this.prof = line.profile(car.mu * (wet ? .92 : .96), p.pw, p.mass, .985); this.V = 0; this.a = 0; this.w = 0; this.gear = 1; this.pa = 0; this.amp = car.def.drive === 'FF' ? .72 : car.def.drive === '4WD' ? .90 : 1; this.t = 0;
    // 滑らかな曲率と、流す角度の目標
    const k = new Float32Array(n); for (let i = 0; i < n; i++) { let q = 0, w = 0; for (let j = -5; j <= 5; j++) { const g = Math.exp(-j * j / 12); q += tr.k[clamp(i + j, 0, n - 1)] * g; w += g; } k[i] = q / w; } const A = this.A = new Float32Array(n); for (let i = 0; i < n; i++) A[i] = Math.sign(k[i]) * Math.min(.84, .16 * smooth(.003, .009, Math.abs(k[i])) + .68 * smooth(.006, .060, Math.abs(k[i]))) * this.amp;
    // 緩い所が長く続く区間では左右に振る
    for (let i = 0; i < n;) { let j = i; while (j < n && Math.abs(k[j]) < .0045) j++; const L = (j - i) * tr.step; if (L > 110) for (let q = i; q < j; q++) { const m = (q - i) * tr.step, r = L - m, u = m % 330; if (u < 200) A[q] += Math.sin(u / 200 * Math.PI * 4) * .34 * this.amp * smooth(0, 25, u) * smooth(200, 175, u) * smooth(20, 60, r); } i = Math.max(j, i + 1); }
  }
  reset() { this.V = 0; this.a = 0; this.w = 0; this.t = 0; }
  update(dt, go) {
    const c = this.c, tr = this.tr, p = c.p, st = tr.step, V0 = this.V, f = c.s / st; this.t += dt; const tv = go ? tr.at(this.prof, f + V0 * .12 / st) * smooth(-.4, 1.2, this.t) : 0, acc = Math.min(p.pw * 1000 / p.mass / Math.max(V0, 8) * .90, 6.2) - tr.at(tr.grade, f) * G; let V = V0 < tv ? Math.min(tv, V0 + Math.max(.4, acc) * dt) : Math.max(tv, V0 - 8.8 * dt); if (c.s > tr.len - 14) V = Math.max(0, V - 14 * dt); this.V = V; const a = (V - V0) / Math.max(dt, 1e-4); this.pa += (a - this.pa) * Math.min(1, dt * 7);
    // 角度: 少し先の目標へ、ばねで振り出す
    const ah = V * .50 + 3, T = tr.at(this.A, Math.min(tr.n - 2, f + ah / st)), T2 = tr.at(this.A, Math.min(tr.n - 2, f + ah * .35 / st)), tg = (Math.abs(T) > Math.abs(T2) || T * T2 < 0 ? T : lerp(T, T2, .6)) * smooth(6.5, 12, V), k2 = 24, dmp = 8.2; this.w += ((tg - this.a) * k2 - this.w * dmp) * dt; this.w = clamp(this.w, -2.6, 2.6); this.a += this.w * dt;
    const s = Math.min(tr.len - 6, c.s + V * dt), hw = tr.at(tr.hw, s / st), ld = tr.at(this.line.d, Math.min(tr.n - 2, s / st + 1)), room = hw + .80 - (.80 + 1.25 * Math.abs(Math.sin(this.a))), td = clamp(ld, -Math.max(0, room), Math.max(0, room)), vd = clamp((td - c.d) * 2.0, -V * .15 - .01, V * .15 + .01), d = c.d + vd * dt, o = tr.pos(s, d, this.o ||= {}), h = Math.atan2(o.tz, o.tx) + Math.atan2(vd, Math.max(V, 4)), k = tr.at(tr.k, s / st);
    const psi0 = c.psi; c.s = s; c.f = s / st; c.d = d; c.x = o.x; c.z = o.z; c.psi = h + this.a; let dp = c.psi - psi0; dp = Math.atan2(Math.sin(dp), Math.cos(dp)); c.r = dp / Math.max(dt, 1e-4); c.u = V * Math.cos(this.a); c.v = -V * Math.sin(this.a); c.rel = this.a + Math.atan2(vd, Math.max(V, 4)); c.wrong = 0; c.hit = 0; c.hitT += dt; c.gut = 0;
    const sl = Math.abs(this.a), brk = a < -2.2 || !go && V > .3, thr = brk ? 0 : clamp((go ? .45 : 0) + a * .10 + sl * .75, 0, 1); c.steer += (clamp(-this.a * .82 + k * p.wb * 1.2 + this.w * .06, -.68, .68) - c.steer) * Math.min(1, dt * 12); c.thr += (thr - c.thr) * Math.min(1, dt * 9); c.brk = brk ? clamp(-a / 9, .2, 1) : 0; c.hb = Math.abs(this.w) > 1.5 && sl < .3 && Math.abs(tg) > .5 && V > 12 ? 1 : 0; c.slipR = smooth(.12, .42, sl) * smooth(4, 9, V); c.slipF = 0; c.spin = clamp((sl - .15) * .9, 0, .5) * c.thr;
    // 変速と回転
    const wr = 2 * Math.PI * .30, rw = g => V / wr * 60 * p.gears[g - 1] * p.fd * (1 + c.spin * .35); c.shift = Math.max(0, c.shift - dt); if (!c.shift) { if (rw(c.gear) > p.redline * .95 && c.gear < p.gears.length) { c.gear++; c.shift = .35; c.up = 1; } else if (c.gear > 1 && rw(c.gear - 1) < p.redline * .78) { c.gear--; c.shift = .30; c.down = 1; } } c.rpm += (clamp(Math.max(rw(c.gear), 950 + c.thr * 900), 900, p.redline * 1.02) - c.rpm) * Math.min(1, dt * 14); c.boost += ((p.turbo ? c.thr * smooth(.32, .6, c.rpm / p.redline) : 0) - c.boost) * Math.min(1, dt * 4);
    c.ax = this.pa; c.ay = V * V * k; c.wh[0] += V / .3 * dt; c.wh[1] += c.hb ? 0 : V / .3 * (1 + c.spin * 1.6) * dt; c.pose();
  }
}
