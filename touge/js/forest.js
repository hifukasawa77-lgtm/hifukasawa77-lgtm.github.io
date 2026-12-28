// 森: 写真の枝葉テクスチャから樹木を生成。近景は実メッシュ、遠景は焼き込みビルボード
import { THREE, U, Tex, Geo, patch, rng, noise2, clamp, lerp, smooth, tick } from './core.js';

/* ---------- 樹木ジオメトリ ---------- */
function card(G, c, up, right, w, h, cc, cr, shade, bend = 0) {   // 枝葉カード。法線は樹冠中心から外向き
  const k = G.count, L = [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]];
  for (const [a, b] of L) { const p = [0, 1, 2].map(i => c[i] + right[i] * a * w + up[i] * b * h); p[1] -= bend * b * b * h; let n = [p[0] - cc[0], (p[1] - cc[1]) * .75 + cr * .32, p[2] - cc[2]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l); const s = shade * lerp(.72, 1.08, b); G.v(...p, ...n, a + .5, b, s, s, s); }
  G.quad(k, k + 1, k + 2, k + 3);
}
const nrm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function broadleaf(seed, H, W, dens, lean = 0) {
  const r = rng(seed), B = new Geo(), L = new Geo(), cc = [0, H * .60, 0], cr = W;
  let p = [0, -.6, 0], rad = H * .018 + .05, d = [lean * .3, 1, 0]; const pts = [p];
  for (let i = 0; i < 7; i++) { const q = [p[0] + d[0] * H * .125, p[1] + d[1] * H * .125, p[2] + d[2] * H * .125], r2 = rad * .84; B.tube(p, q, rad, r2, 7, [.8, .8, .8], .35); p = q; rad = r2; pts.push(p); d = nrm([d[0] + (r() - .5) * .34, d[1], d[2] + (r() - .5) * .34]); }
  const N = Math.round(15 * dens); for (let i = 0; i < N; i++) {
    const t = lerp(.30, .97, (i + r() * .7) / N), f = t * 7, a = Math.min(6, f | 0), o = [0, 1, 2].map(k => lerp(pts[a][k], pts[a + 1][k], f - a)), az = i * 2.399 + r(), el = lerp(.15, 1.0, t) + r() * .2, len = W * (1.12 - .55 * Math.abs(t - .52) * 1.5) * (.75 + r() * .4);
    const dir = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)], e = o.map((v, k) => v + dir[k] * len); const m = [lerp(o[0], e[0], .55), lerp(o[1], e[1], .55) - len * .05, lerp(o[2], e[2], .55)];
    B.tube(o, m, .05 + (1 - t) * .07, .035, 5, [.7, .7, .7], .5); B.tube(m, e, .035, .012, 4, [.7, .7, .7], .5);
    const M = Math.round(8 * dens + r() * 3); for (let j = 0; j < M; j++) { const u = lerp(.35, 1.05, Math.sqrt(r())), q = [0, 1, 2].map(k => lerp(o[k], e[k], u) + (r() - .5) * len * .62); const out = nrm([q[0] - cc[0], (q[1] - cc[1]) * .8, q[2] - cc[2]]), R = Math.hypot(q[0], (q[1] - cc[1]) * .85, q[2]) / cr;
      const up = nrm([out[0] + (r() - .5) * 1.1, out[1] * .55 + .30 + (r() - .5) * .7, out[2] + (r() - .5) * 1.1]); const rt = nrm(crs(up, [r() - .5, r() - .5, r() - .5])); const sz = lerp(1.5, 2.3, r()) * (H / 12) ** .4, sh = clamp(.34 + .62 * R ** 1.5, .3, 1) * lerp(.66, 1, smooth(H * .3, H * .9, q[1]));
      const b = q.map((v, k) => v - up[k] * sz * .5); card(L, b, up, rt, sz, sz, cc, cr, sh, .12); if (j % 2) card(L, b, up, nrm(crs(up, rt)), sz, sz, cc, cr, sh * .92, .12); } }
  return { B, L, H: H * 1.13, R: W * 1.32 };
}
function cedar(seed, H, W) {   // 杉
  const r = rng(seed), B = new Geo(), L = new Geo(), cc = [0, H * .55, 0]; let y = -.8, rad = H * .0125 + .05; for (let i = 0; i < 6; i++) { const y2 = -.8 + (H + .5) * (i + 1) / 6, r2 = Math.max(.02, (H * .0125 + .05) * (1 - (i + 1) / 6.2)); B.tube([0, y, 0], [0, y2, 0], rad, r2, 7, [.95, .8, .72], .3); y = y2; rad = r2; }
  const b0 = lerp(.22, .34, r()), n = Math.round(H * 1.9); for (let i = 0; i < n; i++) { const t = (i + r() * .5) / n, yy = H * lerp(b0, .985, t), len = W * (Math.pow(1 - t, .72) * .98 + .10) * (t < .12 ? .55 + t * 3.7 : 1), m = t > .85 ? 4 : 5; for (let j = 0; j < m; j++) { const az = (j + r() * .7) / m * 6.283 + i * 1.7, l = len * (.78 + r() * .42), el = lerp(-.18, .75, t * t) + (r() - .5) * .22, dir = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)], rt = nrm(crs([0, 1, 0], dir)), tl = (r() - .5) * .7, rt2 = nrm([rt[0], tl, rt[2]]), w = l * .82; const s = .40 + .30 * r() + .3 * t, o = [dir[0] * l * .06, yy, dir[2] * l * .06]; cc[1] = yy - .4;
        card(L, o, dir, rt2, w, l, cc, W * .8, s, .20); if (j % 2 === 0) card(L, o, dir, nrm(crs(dir, rt2)), w * .8, l, cc, W * .8, s * .85, .1); } }
  card(L, [0, H * .93, 0], [0, 1, 0], [1, 0, 0], 1, H * .09, [0, H * .8, 0], 1, 1); card(L, [0, H * .93, 0], [0, 1, 0], [0, 0, 1], 1, H * .09, [0, H * .8, 0], 1, 1); return { B, L, H: H * 1.03, R: W * 1.12 };
}
function bush(seed, H, W, n) { const r = rng(seed), L = new Geo(), B = new Geo(), cc = [0, -H * .25, 0]; for (let i = 0; i < n; i++) { const az = i * 2.4 + r(), q = Math.sqrt(r()) * W * .55, el = lerp(1.35, .35, q / W * 1.4), d = nrm([Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)]), s = H * (.7 + r() * .45), rt = nrm(crs(d, [r() - .5, r() * .3, r() - .5])); card(L, [Math.cos(az) * q, -.12, Math.sin(az) * q], d, rt, s, s, cc, W, .5 + .45 * r(), .18); } return { B, L, H, R: W }; }

/* ---------- マテリアル ---------- */
const TINT = `vec3 tintLeaf(vec3 c,vec3 t){float l=dot(c,vec3(.25,.65,.10));vec3 r=mix(c,l*t*1.8,.66);return mix(vec3(dot(r,vec3(.3,.6,.1))),r,.80)*.78;}`;
const FOLI = `
float a=diffuseColor.a;vec2 dx=dFdx(vMapUv*TS),dy=dFdy(vMapUv*TS);float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));a*=1.+mip*.28;
a=(a-.46)/max(fwidth(a),1e-3)+.5;a=clamp(a,0.,1.)*vFade;if(a<.04)discard;diffuseColor.a=a;`;
// 葉の透過光を加えたLambert
const LEAFLIT = THREE.ShaderChunk.lights_lambert_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float ndl=dot(geometryNormal,directLight.direction);float dotNL=saturate(ndl*.78+.22)*.86;float bk=saturate(-ndl*.6+.35)*pow(saturate(dot(-geometryViewDir,directLight.direction)*.5+.5),3.)*.75;').replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance=(vec3(dotNL)+bk*vec3(1.15,1.25,.45))*directLight.color;');
const NF = 'uniform sampler2D uNoise;uniform float uAutumn,uWet,uNight;';
function leafMat(tex, color) {
  const m = new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, side: THREE.DoubleSide, alphaToCoverage: true, color });
  return patch(m, { key: 'leaf', vpars: 'attribute vec4 aT;varying float vFade;varying vec3 vTint;uniform float uTime;uniform vec3 uCam;uniform vec2 uLod;', uniforms: { uLod: LOD },
    v: [['#include <begin_vertex>', `#include <begin_vertex>
      vTint=aT.rgb;vec3 ip=instanceMatrix[3].xyz;float dd=distance(ip.xz,uCam.xz);vFade=1.-smoothstep(uLod.x-10.,uLod.x,dd);
      float ph=ip.x*.3+ip.z*.2;transformed+=vec3(sin(uTime*1.3+ph+position.y*.5),0.,cos(uTime*1.1+ph))*.012*position.y*.35+normal*sin(uTime*4.+position.x*3.+position.z*2.+ph)*.018;if(vFade<=0.)transformed=vec3(0.,-9999.,0.);`]],
    fpars: AMBP + 'varying float vFade;varying vec3 vTint;' + TINT + '\n#define TS 512.\n', f: [['#include <map_fragment>', '#include <map_fragment>\n' + FOLI], ['#include <color_fragment>', 'diffuseColor.rgb=tintLeaf(diffuseColor.rgb,vTint)*vColor.rgb;'], ['#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'], ['#include <alphatest_fragment>', ''], ['#include <lights_lambert_pars_fragment>', LEAFLIT], AMB] });
}
function barkMat(tex) { return patch(new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, alphaToCoverage: true }), { key: 'bark', uniforms: { uLod: LOD }, vpars: 'varying float vFade;uniform vec3 uCam;uniform vec2 uLod;', v: [['#include <begin_vertex>', '#include <begin_vertex>\nvec3 ip=instanceMatrix[3].xyz;vFade=1.-smoothstep(uLod.x-10.,uLod.x,distance(ip.xz,uCam.xz));if(vFade<=0.)transformed=vec3(0.,-9999.,0.);']], fpars: AMBP + 'varying float vFade;', f: [AMB, ['#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=1.35;diffuseColor.a=vFade;if(vFade<.04)discard;']] }); }
const AMB = ['#include <lights_fragment_end>', '{float wy=(vec4(normal,0.)*viewMatrix).y;irradiance+=mix(uAmbD,uAmbU,wy*.5+.5);}\n#include <lights_fragment_end>'], AMBP = 'uniform vec3 uAmbU,uAmbD;';
const LOD = { value: new THREE.Vector2(70, 0) };

/* ---------- 本体 ---------- */
let KIT = null;
function kit() {
  if (KIT) return KIT; const S = [
    { k: 'cedar', g: cedar(1, 21, 2.9), leaf: 'leaf_pine', bark: 'bark_pine' }, { k: 'cedar', g: cedar(2, 18, 2.6), leaf: 'leaf_pine', bark: 'bark_pine' }, { k: 'cedar', g: cedar(3, 15, 2.9), leaf: 'leaf_pine', bark: 'bark_pine' },
    { k: 'broad', g: broadleaf(11, 12, 3.9, 1.15), leaf: 'leaf_oak', bark: 'bark_oak' }, { k: 'broad', g: broadleaf(12, 14, 4.3, 1.2, .5), leaf: 'leaf_ash', bark: 'bark_oak' }, { k: 'broad', g: broadleaf(13, 9.5, 3.4, 1.0), leaf: 'leaf_oak', bark: 'bark_oak' }, { k: 'birch', g: broadleaf(14, 12.5, 2.7, .95), leaf: 'leaf_aspen', bark: 'bark_birch' }, { k: 'broad', g: broadleaf(15, 6.5, 2.7, .85), leaf: 'leaf_ash', bark: 'bark_oak' }];
  return KIT = S;
}
function bakeAtlas(renderer, K, cell) {   // 8種×2方向をアトラスへ
  const rt = new THREE.WebGLRenderTarget(cell * 8, cell * 4, { type: THREE.UnsignedByteType, generateMipmaps: false, samples: 4 }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -60, 60), old = renderer.getClearColor(new THREE.Color()), oa = renderer.getClearAlpha();
  renderer.setRenderTarget(rt); renderer.setClearColor(0x0d1808, 0); renderer.clear(); renderer.autoClear = false;
  const lm = (t) => new THREE.ShaderMaterial({ side: 2, uniforms: { t: { value: t } }, vertexShader: 'varying vec2 u;varying vec3 c;void main(){u=uv;c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', vertexColors: true, fragmentShader: 'varying vec2 u;varying vec3 c;uniform sampler2D t;void main(){vec4 x=texture2D(t,u);if(x.a<.42)discard;gl_FragColor=vec4(sqrt(x.rgb*c),1.);}' });
  K.forEach((s, i) => { const G = new THREE.Group(); G.add(new THREE.Mesh(s.lg, lm(Tex[s.leaf])), new THREE.Mesh(s.bg, lm(Tex[s.bark]))); sc.add(G); const R = s.g.R, H = s.g.H; cam.left = -R; cam.right = R; cam.bottom = 0; cam.top = H; cam.updateProjectionMatrix();
    for (let v = 0; v < 2; v++) { G.rotation.y = v * Math.PI / 2; rt.viewport.set(i * cell, v * cell * 2, cell, cell * 2); renderer.setRenderTarget(rt); renderer.render(sc, cam); } sc.remove(G); });
  renderer.autoClear = true;
  // ミップ付きテクスチャへ写す
  const out = new THREE.WebGLRenderTarget(cell * 8, cell * 4, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }); out.texture.anisotropy = 4;
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, p: { value: new THREE.Vector2(1 / (cell * 8), 1 / (cell * 4)) } }, depthTest: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 u;uniform sampler2D t;uniform vec2 p;void main(){vec4 c=texture2D(t,u);vec3 s=c.rgb*c.a;float w=c.a;for(int i=-3;i<=3;i++)for(int j=-3;j<=3;j++){vec4 q=texture2D(t,u+vec2(i,j)*p*1.5);float k=q.a*.02;s+=q.rgb*k;w+=k;}gl_FragColor=vec4(w>0.?s/w:vec3(.2,.28,.15),c.a);}' })); q.frustumCulled = false; const s2 = new THREE.Scene(); s2.add(q); renderer.setRenderTarget(out); renderer.render(s2, new THREE.Camera()); renderer.setRenderTarget(null); renderer.setClearColor(old, oa); rt.dispose(); return out.texture;
}
const BILL_V = `attribute vec4 aP;attribute vec4 aV;attribute vec4 aT;varying float vFade;varying vec3 vTint;uniform vec3 uCam;uniform vec2 uLod;uniform vec4 uKit[8];`;
const BILL = (sh) => `vec4 K=uKit[int(aV.x+.5)];${sh ? 'vec3 bf=normalize(vec3(uSun.x,0.,uSun.z));' : 'vec3 tc=uCam-aP.xyz;float bd=length(tc.xz);vec3 bf=normalize(vec3(tc.x,0.,tc.z));'}
 vec3 br=vec3(bf.z,0.,-bf.x);float vw=step(.5,aV.y);${sh ? 'vFade=1.;' : 'vFade=smoothstep(uLod.x-10.,uLod.x,bd);'}vTint=aT.rgb;
 vec3 transformed=aP.xyz+br*position.x*K.x*aP.w*aV.z+vec3(0.,position.y*K.y*aP.w,0.);${sh ? '' : 'if(vFade<=0.)transformed=vec3(0.,-9999.,0.);'}
 vMapUv=vec2((aV.x+(position.x*(aV.w)*.5+.5)*.98+.01)/8.,(position.y+vw)*.5);`;
function billMat(atlas) {
  const m = new THREE.MeshLambertMaterial({ map: atlas, alphaToCoverage: true, side: 2 });
  return patch(m, { key: 'bill', uniforms: { uLod: LOD, uKit: KU }, vpars: BILL_V, v: [['#include <uv_vertex>', ''], ['#include <beginnormal_vertex>', 'vec3 tb=normalize(vec3(uCam.x-aP.x,0.,uCam.z-aP.z));vec3 objectNormal=normalize(vec3(tb.z,0.,-tb.x)*position.x*.95+tb*.55+vec3(0.,.12+position.y*.75,0.));'], ['#include <begin_vertex>', BILL(false)]],
    fpars: AMBP + 'varying float vFade;varying vec3 vTint;' + TINT + '\n#define TS vec2(ATW,ATH)\n#define ATW ' + (atlas.image.width | 0) + '.\n#define ATH ' + (atlas.image.height | 0) + '.\n', f: [['#include <map_fragment>', 'vec4 tx=texture2D(map,vMapUv);diffuseColor=vec4(tx.rgb*tx.rgb*.93,tx.a);' + FOLI], ['#include <color_fragment>', 'diffuseColor.rgb=tintLeaf(diffuseColor.rgb,vTint);'], ['#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'], ['#include <lights_lambert_pars_fragment>', LEAFLIT], AMB] });
}
const KU = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) };

export async function buildForest(tr, info, renderer, q, group, prog, autumn) {
  const K = kit(), theme = info.theme, r = rng(info.key.length * 991 + 5), LK = tr.look, PV = []; { let a = 0; for (const w of LK.trees) PV.push(a += w); PV.forEach((v, i) => PV[i] = v / a); } for (const s of K) { s.lg ||= s.g.L.build(); s.bg ||= s.g.B.build(); }
  K.forEach((s, i) => KU.value[i].set(s.g.R, s.g.H, 0, 0)); LOD.value.set(q.lod, 0); const atlas = K.atlas ||= bakeAtlas(renderer, K, q.atlas);
  const T = [], cellS = 16, grid = new Map();
  const conW = PV[2];
  const add = (x, z, l, big) => {
    const W = tr.cover(x, z), forest = W[0], op = W[1] + W[6], ow = W[1] + W[2] + W[6]; if (r() > (forest * LK.dens + op * .045 + W[2] * .02 + W[4] * .10 + W[5] * .02)) return; if (W[3] > .15) return; for (const m of MK) { const q = Math.hypot(x - m.x, z - m.z); if (q < 14 || q < 62 && r() < .72) return; }
    const cedarN = noise2(x / 130 + 31, z / 130 + 8), alt = tr.natural(x, z) + info.base; let v; const c = cedarN < .5 + (conW - .5) * .8 ? r() < .9 : r() < conW * .25;
    if (c && conW > 0) { const u = r() * conW; v = u < PV[0] ? 0 : u < PV[1] ? 1 : 2; } else { const u = conW + r() * (1 - conW); v = 3; while (v < 7 && u > PV[v]) v++; }
    if (LK.birch && v > 2 && alt > LK.birch && r() < .55) v = 6; if (ow > .5) v = r() < .65 ? 7 : c ? 2 : 6 - (LK.trees[6] ? 0 : 1);
    if (l && v > 2 && v < 7) { const q = l.ad - tr.hw[clamp(Math.round(l.f), 0, tr.n - 1)]; if (q < 4.6) v = 7; else if (q < 7.5 && v < 5) v = r() < .5 ? 7 : 5; }
    const s = lerp(.74, 1.22, r()) * (ow > .4 ? .72 : 1), y = tr.height(x, z) - .15, t = [0, 0, 0]; const au = autumn ? smooth(.25, .6, noise2(x / 45, z / 45) * .6 + r() * .5) : 0, h = r();
    if (v < 3) { t[0] = lerp(.62, .82, h); t[1] = lerp(.92, 1.08, r()); t[2] = lerp(.46, .60, r()); }
    else if (v === 6) { t[0] = autumn ? 1.75 : .92; t[1] = autumn ? 1.12 : 1.22; t[2] = autumn ? .10 : .30; }
    else { const g = [lerp(.72, 1.06, h), lerp(1.02, 1.2, r()), lerp(.24, .42, r())], a = h < .42 ? [2.6, .52, .10] : h < .75 ? [2.35, .95, .12] : [1.75, 1.18, .14]; for (let i = 0; i < 3; i++) t[i] = lerp(g[i], a[i], au); }
    const b = lerp(.80, 1.16, r()); T.push({ x, y, z, s, v, yaw: r() * 6.283, w: r() < .5 ? -1 : 1, t: t.map((e, i) => e * b * LK.leaf[i]) });
  };
  const step = 3, dens = q.trees; let L; const MK = (info.marks || []).filter(m => m.t === 'megane' || m.t === 'radar' || m.t === 'tower');
  // 湖や街を見下ろす側は木を間引いて眺めを開ける
  const lakeS = [-1, 1].map(e => { const o = new Uint8Array(tr.n); for (let i = 0; i < tr.n; i++) { let v = 0; for (const d of [24, 45, 70, 95]) { const x = tr.x[i] - tr.tz[i] * e * d, z = tr.z[i] + tr.tx[i] * e * d; if (tr.cover(x, z)[3] > .5) v = 1; } if (v) for (let j = Math.max(0, i - 5); j < Math.min(tr.n, i + 6); j++) o[j] = 1; } return o; });
  for (let i = 0; i < tr.n; i += 1) {
    for (const e of [-1, 1]) { const wl = (e < 0 ? tr.wallL : tr.wallR)[i], sd = (e < 0 ? tr.sideL : tr.sideR)[i], d0 = tr.hw[i] + (wl > 0 ? 2.6 + wl * .25 : 2.7), n = 72 * step / 17 * dens; const cnt = Math.floor(n + r());
      for (let j = 0; j < cnt; j++) { const u = r(), d = d0 + u ** 1.25 * 74, s = i * step + r() * step, x = tr.x[i] - tr.tz[i] * e * d + tr.tx[i] * (s - i * step), z = tr.z[i] + tr.tx[i] * e * d + tr.tz[i] * (s - i * step); L = tr.nearest(x, z, 24); if (L) { const f = clamp(Math.round(L.f), 0, tr.n - 1), w2 = (L.d < 0 ? tr.wallL : tr.wallR)[f]; if (L.ad < tr.hw[f] + (w2 > 0 ? 2.4 + w2 * .25 : 2.5)) continue; }
        const view = noise2(i * step / 210 + 5, e * 7.7); if (lakeS[e < 0 ? 0 : 1][i] && d < 85 && r() < .93) continue; if (sd === -1 && view > 1 - LK.view && d < 80 && r() < .96) continue; add(x, z, L || { f: i, ad: d }); } }
    if (i % 300 === 0) { prog(i / tr.n * .6); await tick(); }
  }
  // 遠景の木
  const nf = q.far; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < tr.n; i++) { x0 = Math.min(x0, tr.x[i]); x1 = Math.max(x1, tr.x[i]); z0 = Math.min(z0, tr.z[i]); z1 = Math.max(z1, tr.z[i]); } x0 -= 330; x1 += 330; z0 -= 330; z1 += 330; const occ = new Uint8Array(400 * 400); for (let i = 0; i < tr.n; i += 3) { const a = (tr.x[i] - x0) / (x1 - x0) * 400, b = (tr.z[i] - z0) / (z1 - z0) * 400, ra = 300 / (x1 - x0) * 400, rb = 300 / (z1 - z0) * 400; for (let p = Math.max(0, a - ra | 0); p < Math.min(400, a + ra); p++) for (let k = Math.max(0, b - rb | 0); k < Math.min(400, b + rb); k++) if (((p - a) / ra) ** 2 + ((k - b) / rb) ** 2 < 1) occ[k * 400 + p] = 1; }
  for (let i = 0; i < nf; i++) { const x = lerp(x0, x1, r()), z = lerp(z0, z1, r()); if (!occ[((z - z0) / (z1 - z0) * 400 | 0) * 400 + ((x - x0) / (x1 - x0) * 400 | 0)]) continue; if (tr.nearest(x, z, 72)) continue; add(x, z, null, true); if (i % 9000 === 0) { prog(.6 + i / nf * .3); await tick(); } }
  T.forEach((t, i) => { const k = (Math.floor(t.x / cellS) + 4096) * 8192 + Math.floor(t.z / cellS) + 4096; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(i); });
  // ビルボード(全木)
  const plane = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
  const n = T.length, aP = new Float32Array(n * 4), aV = new Float32Array(n * 4), aT = new Float32Array(n * 4); T.forEach((t, i) => { aP.set([t.x, t.y, t.z, t.s], i * 4); aV.set([t.v, i & 1, 1, t.w], i * 4); aT.set([...t.t, 1], i * 4); });
  const bg = plane(); bg.setAttribute('aP', new THREE.InstancedBufferAttribute(aP, 4)); bg.setAttribute('aV', new THREE.InstancedBufferAttribute(aV, 4)); bg.setAttribute('aT', new THREE.InstancedBufferAttribute(aT, 4)); bg.instanceCount = n; const bills = new THREE.Mesh(bg, billMat(atlas)); bills.frustumCulled = false; bills.renderOrder = 5; group.add(bills);
  // 影専用
  const SN = 2600, sg = plane(), sP = new THREE.InstancedBufferAttribute(new Float32Array(SN * 4), 4), sV = new THREE.InstancedBufferAttribute(new Float32Array(SN * 4), 4), sT = new THREE.InstancedBufferAttribute(new Float32Array(SN * 4), 4); sg.setAttribute('aP', sP); sg.setAttribute('aV', sV); sg.setAttribute('aT', sT);
  const smat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: 2 }), sm = new THREE.Mesh(sg, smat); sm.castShadow = true; sm.frustumCulled = false; sm.onBeforeRender = () => { };
  sm.customDepthMaterial = new THREE.ShaderMaterial({ side: 2, uniforms: { map: { value: atlas }, uKit: KU, uLod: LOD, uCam: U.uCam, uSun: U.uSun }, vertexShader: BILL_V.replace('varying float vFade;', 'float vFade;') + 'varying vec2 vMapUv;uniform vec3 uSun;void main(){' + BILL(true) + 'gl_Position=projectionMatrix*viewMatrix*vec4(transformed,1.);}', fragmentShader: '#include <packing>\nvarying vec2 vMapUv;varying vec3 vTint;uniform sampler2D map;void main(){if(texture2D(map,vMapUv).a<.42)discard;gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}' }); group.add(sm);
  smat.visible = true;
  // 近景メッシュ
  const near = K.map(s => { const C = 260, mk = (g, m) => { const x = new THREE.InstancedMesh(g.clone(), m, C); x.geometry.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(C * 4), 4)); x.frustumCulled = false; x.receiveShadow = true; x.count = 0; group.add(x); return x; }; return { L: mk(s.lg, s.lm ||= leafMat(Tex[s.leaf], 0xffffff)), B: mk(s.bg, s.bm ||= barkMat(Tex[s.bark])) }; });
  /* 下草・低木 */
  const V = [], bk = KIT.bush ||= [bush(21, 1.5, 1.2, 15), bush(22, .85, .8, 11), grassTuft(23)].map(b => b.L.build()), bm = KIT.bm ||= [leafMat(Tex.leaf_ash, 0xffffff), leafMat(Tex.leaf_oak, 0xffffff), leafMat(grassTex(), 0xffffff)], per = 3.0;
  for (let i = 0; i < tr.n; i++) for (const e of [-1, 1]) { const wl = (e < 0 ? tr.wallL : tr.wallR)[i], c = Math.floor(per * q.under + r()); for (let j = 0; j < c; j++) { const d = tr.hw[i] + (wl > 0 ? 1.6 + wl * .18 : 1.35) + r() ** 1.7 * 11, a = r() * step, x = tr.x[i] - tr.tz[i] * e * d + tr.tx[i] * a, z = tr.z[i] + tr.tx[i] * e * d + tr.tz[i] * a, l = tr.nearest(x, z, 24), f = l ? clamp(Math.round(l.f), 0, tr.n - 1) : i, w2 = l ? (l.d < 0 ? tr.wallL : tr.wallR)[f] : 0; if (l && l.ad < tr.hw[f] + (w2 > 0 ? 1.5 + w2 * .18 : 1.3)) continue;
      const near2 = d - tr.hw[i] < 3.4, u = r(); if (tr.br[i] || tr.tn[i]) continue; const W = tr.cover(x, z), op = W[1] + W[6] > .4, sasa = op && (W[6] > .3 || LK.sasa) || LK.sasa > r() * 1.4; if (W[3] > .1 || W[2] > .5 && r() < .8 || W[4] > .5 && r() < .7) continue; const v = op ? (u < .86 ? 2 : 1) : near2 ? (u < .62 ? 2 : 1) : u < .45 ? 0 : u < .75 ? 1 : 2, s = lerp(.65, 1.35, r()) * (op && v === 2 ? sasa ? 1.15 : 1.35 : 1), au = autumn && r() < .55; const y = w2 > 0 && l.ad < tr.hw[f] + 1.15 + w2 * .18 + 3.4 ? tr.surfY(f, 0) + w2 + (l.ad - tr.hw[f] - 1.47 - w2 * .18) / 3.08 * 1.6 - .06 : tr.height(x, z);
      V.push({ x, y: Math.max(y, w2 > 0 ? -1e9 : y), z, s, v, yaw: r() * 6.283, t: v === 2 ? (sasa ? [.62 + r() * .2, 1.12, .42] : au || op && r() < .45 ? [1.25, 1.0, .52] : [.80, .98, .40]) : au ? [1.6, .75, .18] : [.66, .92, .36] }); } }
  const vg = new Map(); V.forEach((t, i) => { const k = (Math.floor(t.x / 12) + 4096) * 8192 + Math.floor(t.z / 12) + 4096; let a = vg.get(k); if (!a) vg.set(k, a = []); a.push(i); });
  const under = bk.map((g, i) => { const C = [500, 900, 1700][i], x = new THREE.InstancedMesh(g.clone(), bm[i], C); x.geometry.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(C * 4), 4)); x.frustumCulled = false; x.receiveShadow = true; x.count = 0; group.add(x); return x; });
  let lx = 1e9, lz = 1e9; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3();
  const put = (m, t, sc) => { if (m.count >= m.instanceMatrix.count) return; M.compose(P.set(t.x, t.y, t.z), Q.setFromAxisAngle(Y, t.yaw), S.setScalar(sc)); M.toArray(m.instanceMatrix.array, m.count * 16); m.geometry.attributes.aT.array.set([t.t[0], t.t[1], t.t[2], 1], m.count * 4); m.count++; };
  const fin = m => { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.aT.needsUpdate = true; };
  function update(cx, cz, force) {
    if (!force && (cx - lx) ** 2 + (cz - lz) ** 2 < 25) return; lx = cx; lz = cz; near.forEach(k => { k.L.count = k.B.count = 0; }); under.forEach(k => k.count = 0); let sn = 0; const R = LOD.value.x + 6, SR = q.shadowR, ci = Math.floor(cx / cellS), cj = Math.floor(cz / cellS), w = Math.ceil(Math.max(R, SR) / cellS);
    for (let a = -w; a <= w; a++) for (let b = -w; b <= w; b++) { const l = grid.get((ci + a + 4096) * 8192 + cj + b + 4096); if (l) for (const i of l) { const t = T[i], d2 = (t.x - cx) ** 2 + (t.z - cz) ** 2; if (d2 < R * R) { put(near[t.v].L, t, t.s); put(near[t.v].B, t, t.s); } if (d2 < SR * SR && sn < SN) { sP.array.set([t.x, t.y, t.z, t.s], sn * 4); sV.array.set([t.v, i & 1, 1, t.w], sn * 4); sn++; } } }
    sg.instanceCount = sn; sP.needsUpdate = sV.needsUpdate = true; const vi = Math.floor(cx / 12), vj = Math.floor(cz / 12), W = Math.ceil(Math.min(56, R) / 12); for (let a = -W; a <= W; a++) for (let b = -W; b <= W; b++) { const l = vg.get((vi + a + 4096) * 8192 + vj + b + 4096); if (l) for (const i of l) put(under[V[i].v], V[i], V[i].s); } near.forEach(k => { fin(k.L); fin(k.B); }); under.forEach(fin);
  }
  prog(1); return { update, count: n, trees: T };
}
let _gt; function grassTex() {   // 草: 描画した葉身
  if (_gt) return _gt; const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), r = rng(8); g.fillStyle = 'rgba(88,104,38,0)';
  for (let i = 0; i < 150; i++) { const x = 256 + (r() - .5) * 170, h = 180 + r() * 310, b = (r() - .5) * 330 + (x - 256) * .9, w = 2.5 + r() * 5, l = .55 + r() * .6, y = r(); const R = (70 + y * 85) * l, G = (100 + y * 48) * l, B = (30 + y * 26) * l; const gr = g.createLinearGradient(0, 512, 0, 512 - h); gr.addColorStop(0, `rgb(${R * .4},${G * .4},${B * .4})`); gr.addColorStop(.45, `rgb(${R},${G},${B})`); gr.addColorStop(1, `rgb(${Math.min(255, R * 1.35)},${Math.min(255, G * 1.25)},${B * 1.2})`); g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, 512); g.quadraticCurveTo(x - w * .6 + b * .25, 512 - h * .6, x + b * .8, 512 - h); g.quadraticCurveTo(x + w * .9 + b * .25, 512 - h * .6, x + w, 512); g.fill(); }
  const d = g.getImageData(0, 0, 512, 512), a = d.data; for (let i = 0; i < a.length; i += 4) if (a[i + 3] < 8) { a[i] = 78; a[i + 1] = 94; a[i + 2] = 34; a[i + 3] = 0; }
  _gt = new THREE.DataTexture(new Uint8Array(a.buffer), 512, 512); _gt.flipY = true; _gt.colorSpace = THREE.SRGBColorSpace; _gt.generateMipmaps = true; _gt.minFilter = THREE.LinearMipmapLinearFilter; _gt.magFilter = THREE.LinearFilter; _gt.needsUpdate = true; return _gt;
}
function grassTuft(seed) { const r = rng(seed), L = new Geo(); for (let i = 0; i < 5; i++) { const a = i * 1.257 + r() * .5, R = [Math.cos(a), 0, Math.sin(a)], o = .25; card(L, [(r() - .5) * o, -.06, (r() - .5) * o], nrm([(r() - .5) * .5, 1, (r() - .5) * .5]), R, .95, .78 * (.8 + r() * .4), [0, -1.2, 0], 1, .72 + r() * .28); } return { L }; }
