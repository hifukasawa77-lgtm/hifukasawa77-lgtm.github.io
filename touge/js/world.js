// 地形・路面・擁壁・ガードレール・道路設備のメッシュ生成
import { THREE, U, Tex, Geo, patch, rng, noise2, clamp, lerp, smooth, canvasTex, tick } from './core.js';
import { buildScenery } from './scenery.js';

const NF = 'uniform sampler2D uNoise;uniform float uWet,uAutumn,uNight;';
/* ---------- 地形 ---------- */
function terrainMaterial(tr) {
  const K = tr.look, v3 = a => ({ value: new THREE.Vector3(...a) }), pt = [], py = []; for (const [a, b] of tr.tunnels) for (const [i, q] of [[a, 1], [b, -1]]) { pt.push(new THREE.Vector4(tr.x[i], tr.z[i], tr.tx[i] * q, tr.tz[i] * q)); py.push(new THREE.Vector2(tr.y[i], tr.hw[i])); } while (pt.length < 4) { pt.push(new THREE.Vector4(1e9, 1e9, 1, 0)); py.push(new THREE.Vector2()); }
  const m = new THREE.MeshStandardMaterial({ roughness: .95, metalness: 0, vertexColors: true, map: Tex.leaves, normalMap: Tex.leaves_n });
  return patch(m, { key: 'terrain', uniforms: { tMoss: { value: Tex.moss }, tMossN: { value: Tex.moss_n }, tRock: { value: Tex.rock }, tRockN: { value: Tex.rock_n }, uG1: v3(K.g1), uG2: v3(K.g2), uSh: v3(K.shrub), uCan: v3(K.can), uRk: v3(K.rock), uCrop: v3(K.crop || [1, 1, 1]), uSnow: { value: K.snow }, uPt: { value: pt }, uPy: { value: py } },
    vpars: 'attribute vec4 aC;attribute float aH;varying vec3 vWP,vWN;varying vec4 vC;varying float vH;', v: [['#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvWN=normal;vC=aC;vH=aH;'], ['#include <begin_vertex>', '#include <begin_vertex>\nvWP=position;']],
    fpars: NF + 'varying vec3 vWP,vWN;varying vec4 vC;varying float vH;uniform sampler2D tMoss,tMossN,tRock,tRockN;uniform vec3 uG1,uG2,uSh,uCan,uRk,uCrop;uniform float uSnow;uniform vec4 uPt[4];uniform vec2 uPy[4];float hs(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}vec3 gN;float gR;',
    f: [['#include <map_fragment>', `
      for(int i=0;i<4;i++){vec2 q=vWP.xz-uPt[i].xy;float al=dot(q,uPt[i].zw),la=abs(q.x*uPt[i].w-q.y*uPt[i].z);if(al>-6.&&al<4.5&&la<uPy[i].y+1.25&&vWP.y<uPy[i].x+5.4)discard;}
      vec3 wn=normalize(vWN);vec2 p=vWP.xz;float shr=vColor.b,gra=vC.x,rkk=vC.y,twn=vC.z,crp=vC.w,uOpen=clamp(gra+shr,0.,1.);float can=vColor.r,wear=vColor.g;
      vec4 n1=texture2D(uNoise,p/61.),n2=texture2D(uNoise,p/11.);
      float dist=length(vFV);
      vec3 lf=mix(texture2D(map,p/2.3).rgb,texture2D(map,p.yx/3.7+.3).rgb,n2.g);
      vec3 ms=texture2D(tMoss,p/2.9).rgb;vec3 msF=texture2D(tMoss,p/17.).rgb;
      vec3 gr=mix(ms,msF,.45)*vec3(1.2,1.32,.85);
      lf=mix(vec3(dot(lf,vec3(.333))),lf,.6)*mix(vec3(.50,.43,.33),vec3(.88,.58,.34),uAutumn);
      float g=smoothstep(.36,.62,n1.r*.7+n2.r*.3+uOpen*.34-.05);
      vec3 col=mix(lf,gr,g);gN=mix(texture2D(normalMap,p/2.3).xyz,texture2D(tMossN,p/2.9).xyz,g)*2.-1.;
      // 岩・切土
      float st=smoothstep(.80,.60,wn.y+(n2.g-.5)*.28);
      vec2 rp=abs(wn.x)>abs(wn.z)?vWP.zy:vWP.xy;vec3 rk=mix(texture2D(tRock,rp/4.5).rgb,texture2D(tRock,rp/11.).rgb,.5)*.8;rk*=uRk;float st0=st;st=max(st,rkk*smoothstep(.25,.6,n2.r*.5+n1.g*.5+rkk*.35-.1));rk=mix(rk,ms*.9,smoothstep(.45,.75,n2.r)*.65*(1.-rkk));
      col=mix(col,rk,st);gN=mix(gN,texture2D(tRockN,rp/4.5).xyz*2.-1.,st);
      col=mix(col,col*vec3(.72,.66,.6),wear*(1.-st));
      // 草原(遠景)
      vec3 mead=mix(mix(uG1,uG2,smoothstep(.3,.75,n1.g+uAutumn*.35)),uSh*(.8+.4*n1.r),shr/max(uOpen,.01));mead*=.75+.5*texture2D(uNoise,p/170.).r;
      col=mix(col,mead*(.65+.7*n2.r),uOpen*(1.-st)*mix(.35,.88,smoothstep(12.,90.,dist)));
      // 林床: 離れると下草と低木の緑に見える
      {float fw=clamp(1.-gra-shr-rkk-twn-crp,0.,1.);vec3 ug=mix(vec3(.050,.066,.022),vec3(.092,.100,.036),n1.g)*(.45+1.1*n2.r)*uCan;ug=mix(ug,vec3(.15,.085,.03)*(.5+n2.r),uAutumn*.55);col=mix(col,ug,fw*(1.-st*.55)*(1.-wear)*smoothstep(14.,75.,dist)*.86);}
      // 樹冠(遠景)
      float cr=texture2D(tMoss,p/95.).g,c2=texture2D(uNoise,p/420.).r,c3=texture2D(uNoise,p/33.).g;
      vec3 cg=mix(vec3(.018,.036,.013),vec3(.052,.078,.022),smoothstep(.3,.7,c2));
      vec3 ca=mix(vec3(.17,.052,.014),vec3(.19,.115,.022),c3);cg=mix(cg,ca,uAutumn*smoothstep(.38,.62,texture2D(uNoise,p/140.+.4).g)*.85);
      cg*=(.45+cr*3.4+c3*.35)*uCan;
      col=mix(col,cg,can);gN=mix(gN,(texture2D(tMossN,p/95.).xyz*2.-1.)*vec3(1.6,1.6,1.),can);
      // 農地: 区画ごとに色の違う田畑
      if(crp>.01){vec2 f=mat2(.94,.34,-.34,.94)*p/vec2(92.,44.);vec2 fi=floor(f),ff=fract(f);float h=hs(fi);vec3 fc=mix(vec3(.10,.15,.035),vec3(.20,.19,.07),h);fc=mix(fc,vec3(.13,.095,.06),step(.8,hs(fi+7.)));fc*=uCrop*(.8+.45*n2.r);float ed=min(min(ff.x,1.-ff.x)*92.,min(ff.y,1.-ff.y)*44.);fc=mix(vec3(.07,.085,.035),fc,smoothstep(.6,1.6+dist*.004,ed));col=mix(col,fc,crp*(1.-st0));}
      // 市街: 近くは宅地、遠くは屋根と道の粒
      if(twn>.01){vec3 gd=mix(vec3(.17,.16,.145),vec3(.10,.12,.055),smoothstep(.42,.6,n1.r))*(.75+.5*n2.r);vec2 f=mat2(.97,.24,-.24,.97)*p/vec2(17.,13.);vec2 fi=floor(f),ff=abs(fract(f)-.5);float h=hs(fi),h2=hs(fi+3.);vec3 rf=h<.35?vec3(.10,.11,.13):h<.55?vec3(.34,.33,.31):h<.72?vec3(.17,.09,.065):h<.86?vec3(.07,.10,.16):vec3(.48,.47,.45);
        vec3 gc=mix(vec3(.13,.13,.125),vec3(.045,.065,.025),step(.6,h2));float ho=step(ff.x,.36)*step(ff.y,.36)*step(h2,.80);vec3 tc=mix(gc,rf*(.7+.5*h2),ho);tc=mix(tc,vec3(.16,.16,.155),smoothstep(700.,3500.,dist)*.6);col=mix(col,mix(gd,tc,smoothstep(520.,760.,dist)),twn*(1.-st0));}
      col=mix(col,vec3(.72,.75,.80),smoothstep(uSnow-160.,uSnow+260.,vH+(n1.r-.5)*260.)*smoothstep(.45,.75,wn.y));
      gR=mix(.92,.62,uWet*(1.-can));col*=mix(1.,.62,uWet*(1.-can));
      // 海: 標高0m付近は水面にする
      float sea=1.-smoothstep(.3,1.6,vH);if(sea>0.){vec2 w=(texture2D(tMossN,p/37.).xy+texture2D(tMossN,p.yx/149.).xy-1.)*.10;
        col=mix(col,mix(vec3(.006,.030,.042),vec3(.010,.052,.058),texture2D(uNoise,p/900.).r),sea);gN=mix(gN,vec3(w,1.),sea);gR=mix(gR,.24,sea);}
      diffuseColor.rgb=col;`],
    ['#include <color_fragment>', ''], ['#include <roughnessmap_fragment>', 'float roughnessFactor=gR;'],
    ['#include <normal_fragment_maps>', `{vec3 T=normalize(vec3(1.,0.,0.)-wn*wn.x),B=cross(T,wn);normal=normalize((viewMatrix*vec4(normalize(wn*max(gN.z,.2)+T*gN.x*.9+B*gN.y*.9),0.)).xyz);}`]] });
}
export async function buildTerrain(tr, theme, q, group, prog) {
  const seaY = -tr.info.base, mat = terrainMaterial(tr), TS = 96, base = tr.info.base;
  const x0 = tr.near.x0, z0 = tr.near.z0, W = (tr.near.nx - 1) * tr.near.res, D = (tr.near.nz - 1) * tr.near.res, I = Math.floor(W / TS), J = Math.floor(D / TS);
  const minD = new Float32Array(I * J).fill(1e9);
  for (let i = 0; i < tr.n; i += 2) { const ci = Math.floor((tr.x[i] - x0) / TS), cj = Math.floor((tr.z[i] - z0) / TS); for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) { const u = ci + a, v = cj + b; if (u < 0 || v < 0 || u >= I || v >= J) continue; const cx = clamp(tr.x[i], x0 + u * TS, x0 + u * TS + TS), cz = clamp(tr.z[i], z0 + v * TS, z0 + v * TS + TS), d = Math.hypot(tr.x[i] - cx, tr.z[i] - cz), k = v * I + u; if (d < minD[k]) minD[k] = d; } }
  const dg = new Map(), dAt = (i, j) => { const k = i * 65536 + j; let v = dg.get(k); if (v === undefined) { const l = tr.nearest(i * 16, j * 16, 140); dg.set(k, v = l ? l.ad : 140); } return v; }, roadD = (x, z) => { const u = x / 16, v = z / 16, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return lerp(lerp(dAt(i, j), dAt(i + 1, j), a), lerp(dAt(i, j + 1), dAt(i + 1, j + 1), a), b); };
  const tile = (tx, tz, size, N, near) => {
    const c = size / N, M = N + 3, H = new Float32Array(M * M), C = new Float32Array(M * M), Wr = new Float32Array(M * M), S = new Float32Array(M * M), A = new Float32Array(M * M * 4);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const x = tx + (i - 1) * c, z = tz + (j - 1) * c, k = j * M + i;
      if (near) { H[k] = tr.height(x, z); const l = tr.nearest(x, z, 24); if (l) Wr[k] = 1 - smooth(5, 9, l.ad); }
      else H[k] = tr.natural(x, z);
      { const w = tr.cover(x, z), cn = H[k] < seaY + 3 ? 0 : (size > TS ? 1 : smooth(78, 128, roadD(x, z))) * smooth(.35, .75, w[0]); C[k] = cn; H[k] += cn * (5 + 9 * noise2(x / 9, z / 9)); }
      const w = tr.cover(x, z); S[k] = w[6]; A.set([w[1], w[2], w[4], w[5]], k * 4);
    }
    const n = N + 1, tot = n * n + 4 * n, P = new Float32Array(tot * 3), Nn = new Float32Array(tot * 3), Co = new Float32Array(tot * 3), UV = new Float32Array(tot * 2), AC = new Float32Array(tot * 4), AH = new Float32Array(tot), ix = [];
    const put = (o, i, j, dy) => { const k = (j + 1) * M + i + 1; P[o * 3] = tx + i * c; P[o * 3 + 1] = H[k] + dy; P[o * 3 + 2] = tz + j * c; let nx = H[k - 1] - H[k + 1], nz = H[k - M] - H[k + M], ny = 2 * c; const l = Math.hypot(nx, ny, nz); Nn[o * 3] = nx / l; Nn[o * 3 + 1] = ny / l; Nn[o * 3 + 2] = nz / l; Co[o * 3] = C[k]; Co[o * 3 + 1] = Wr[k]; Co[o * 3 + 2] = S[k]; AC.set(A.subarray(k * 4, k * 4 + 4), o * 4); AH[o] = H[k] + base; };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) put(j * n + i, i, j, 0);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * n + i; if ((i + j) & 1) ix.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); else ix.push(a, a + n, a + n + 1, a, a + n + 1, a + 1); }
    let o = n * n; const sk = c * 1.5 + .5;
    for (let e = 0; e < 4; e++) for (let q = 0; q < n; q++) { const [i, j] = e === 0 ? [q, 0] : e === 1 ? [N, q] : e === 2 ? [N - q, N] : [0, N - q]; put(o, i, j, -sk); if (q < N) { const [i2, j2] = e === 0 ? [q + 1, 0] : e === 1 ? [N, q + 1] : e === 2 ? [N - q - 1, N] : [0, N - q - 1]; const a = j * n + i, b = j2 * n + i2; ix.push(a, b, o, b, o + 1, o); } o++; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(Co, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('aC', new THREE.BufferAttribute(AC, 4)); g.setAttribute('aH', new THREE.BufferAttribute(AH, 1)); g.setIndex(ix);
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); m.userData.N = N; return m;
  };
  const blk = new Map();
  let done = 0;
  const big = new Uint8Array(I * J); for (let j = 0; j + 4 <= J; j += 4) for (let i = 0; i + 4 <= I; i += 4) { let m = 1e9; for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) m = Math.min(m, minD[(j + b) * I + i + a]); if (m > 230) { for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) big[(j + b) * I + i + a] = 1; tile(x0 + i * TS, z0 + j * TS, TS * 4, 32, false); } }
  for (let j = 0; j < J; j++) { for (let i = 0; i < I; i++) { if (big[j * I + i]) continue; const d = minD[j * I + i], N = d < 16 ? (q.terrain | 0) : d < 60 ? q.seg[0] : d < 200 ? q.seg[1] : q.seg[2]; const e = (j >> 2) * 4096 + (i >> 2); let l = blk.get(e); if (!l) blk.set(e, l = []); l.push(tile(x0 + i * TS, z0 + j * TS, TS, N, d < 60)); } if (++done % 3 === 0) { prog(done / J); await tick(); } }
  // 離れた区画は4x4枚を1つの粗い面にまとめて描く
  const blocks = [...blk.values()].map(l => coarse(l, mat, group));
  // 遠景
  const f = tr.far, bx0 = x0 + 130, bz0 = z0 + 130, bx1 = x0 + I * TS - 130, bz1 = z0 + J * TS - 130, P = new Float32Array(f.nx * f.nz * 3), N = new Float32Array(P.length), C = new Float32Array(P.length), FC = new Float32Array(f.nx * f.nz * 4), FH = new Float32Array(f.nx * f.nz), ix = [];
  for (let j = 0; j < f.nz; j++) for (let i = 0; i < f.nx; i++) {
    const k = j * f.nx + i, x = f.x0 + i * f.res, z = f.z0 + j * f.res, y = f.h[k], inn = Math.min(x - x0, x0 + I * TS - x, z - z0, z0 + J * TS - z), h = q2 => f.h[clamp(q2, 0, f.h.length - 1)];
    P[k * 3] = x; P[k * 3 + 1] = y - (inn > 0 ? 14 : 0); P[k * 3 + 2] = z; const nx = h(k - 1) - h(k + 1), nz = h(k - f.nx) - h(k + f.nx), ny = 2 * f.res, l = Math.hypot(nx, ny, nz); N[k * 3] = nx / l; N[k * 3 + 1] = ny / l; N[k * 3 + 2] = nz / l;
    const steep = smooth(.997, .96, ny / l); const w = tr.cover(x, z); C[k * 3] = f.h[k] < seaY + 3 ? 0 : w[0]; C[k * 3 + 2] = w[6]; FC.set([w[1], w[2], w[4], w[5]], k * 4); FH[k] = y + base;
    if (i < f.nx - 1 && j < f.nz - 1) { if (x > bx0 && x + f.res < bx1 && z > bz0 && z + f.res < bz1) continue; ix.push(k, k + f.nx, k + 1, k + 1, k + f.nx, k + f.nx + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(f.nx * f.nz * 2), 2)); g.setAttribute('aC', new THREE.BufferAttribute(FC, 4)); g.setAttribute('aH', new THREE.BufferAttribute(FH, 1)); g.setIndex(ix);
  const fm = new THREE.Mesh(g, mat); fm.frustumCulled = false; group.add(fm); panorama(tr, mat, group, q.panoStep);
  return { mat, blocks };
}
/** 区画の粗い代役。頂点は元のタイルから間引く */
function coarse(tiles, mat, group) {
  const names = Object.keys(tiles[0].geometry.attributes), out = Object.fromEntries(names.map(n => [n, []])), ix = []; let base = 0, bx = 0, bz = 0;
  for (const m of tiles) {
    const N = m.userData.N, st = Math.max(1, Math.floor(N / 8)), n = N + 1, q = []; for (let i = 0; i < N; i += st) q.push(i); q.push(N); const k = q.length, A = m.geometry.attributes, src = []; for (const j of q) for (const i of q) src.push(j * n + i); const top = src.length; for (let e = 0; e < 4; e++) for (const t of q) { const i = e === 0 ? t : e === 1 ? N : e === 2 ? N - t : 0, j = e === 0 ? 0 : e === 1 ? t : e === 2 ? N : N - t; src.push(j * n + i); }
    for (const nm of names) { const a = A[nm], w = a.itemSize, o = out[nm]; for (let v = 0; v < src.length; v++) for (let c = 0; c < w; c++) o.push(a.array[src[v] * w + c] - (nm === 'position' && c === 1 && v >= top ? 14 : 0)); }
    for (let j = 0; j < k - 1; j++) for (let i = 0; i < k - 1; i++) { const a = base + j * k + i; ix.push(a, a + k, a + 1, a + 1, a + k, a + k + 1); }
    for (let e = 0; e < 4; e++) for (let t = 0; t < k - 1; t++) { const f = t => e === 0 ? t : e === 1 ? t * k + k - 1 : e === 2 ? (k - 1) * k + k - 1 - t : (k - 1 - t) * k, rv = u => u, a = base + f(rv(t)), b = base + f(rv(t + 1)), o = base + top + e * k + t; ix.push(a, b, o, b, o + 1, o); }
    base += src.length; m.geometry.computeBoundingSphere(); bx += m.geometry.boundingSphere.center.x / tiles.length; bz += m.geometry.boundingSphere.center.z / tiles.length;
  }
  const g = new THREE.BufferGeometry(); for (const nm of names) g.setAttribute(nm, new THREE.Float32BufferAttribute(out[nm], tiles[0].geometry.attributes[nm].itemSize)); g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.receiveShadow = false; m.matrixAutoUpdate = false; m.visible = false; group.add(m); return { x: bx, z: bz, tiles, low: m };
}
/** 遠景: 半径約80kmの実際の山並み。地球の丸みで沈む */
function panorama(tr, mat, group, st) {
  const q = tr.info.pano; if (!q) return; const s = atob(q.h), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); const h = new Int16Array(b.buffer), n = q.nx, m = q.nz, base = tr.info.base, f = tr.far, cx = q.x0 + (n - 1) * q.res / 2, cz = q.z0 + (m - 1) * q.res / 2;
  const P = new Float32Array(n * m * 3), N = new Float32Array(n * m * 3), C = new Float32Array(n * m * 3), A = new Float32Array(n * m * 4), H = new Float32Array(n * m), ix = [], at = k => h[clamp(k, 0, h.length - 1)], ex = f.x0 + 1500, ez = f.z0 + 1500, fx = f.x0 + (f.nx - 1) * f.res - 1500, fz = f.z0 + (f.nz - 1) * f.res - 1500;
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, x = q.x0 + i * q.res, z = q.z0 + j * q.res, inn = x > ex - 1500 && x < fx + 1500 && z > ez - 1500 && z < fz + 1500, d2 = (x - cx) ** 2 + (z - cz) ** 2; P[k * 3] = x; P[k * 3 + 1] = h[k] - base - d2 / 14.6e6 - (inn ? 60 : 0); P[k * 3 + 2] = z; H[k] = h[k];
    const nx = at(k - 1) - at(k + 1), nz = at(k - n) - at(k + n), ny = 2 * q.res, l = Math.hypot(nx, ny, nz); N[k * 3] = nx / l; N[k * 3 + 1] = ny / l; N[k * 3 + 2] = nz / l;
    const sl = Math.hypot(nx, nz) / ny, flat = smooth(.055, .018, sl) * smooth(900, 500, h[k]), t = smooth(.45, .62, noise2(x / 5200, z / 5200)) * flat, tl = tr.info.lat > 42 ? 1400 : 2450; C[k * 3] = (1 - flat) * smooth(tl + 150, tl - 100, h[k]); A[k * 4] = (1 - flat) * smooth(tl - 100, tl + 150, h[k]) * .5; A[k * 4 + 1] = (1 - flat) * smooth(tl, tl + 300, h[k]) * .8; A[k * 4 + 2] = t; A[k * 4 + 3] = flat - t;
    if (i % st === 0 && j % st === 0 && i + st < n && j + st < m && !(x > ex && x + q.res * st < fx && z > ez && z + q.res * st < fz)) ix.push(k, k + n * st, k + st, k + st, k + n * st, k + n * st + st);
  }
  const g = new THREE.BufferGeometry(); for (const [a, v, c] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['aC', A, 4], ['aH', H, 1], ['uv', new Float32Array(n * m * 2), 2]]) g.setAttribute(a, new THREE.BufferAttribute(v, c)); g.setIndex(ix);
  const M = new THREE.Mesh(g, mat); M.frustumCulled = false; group.add(M);
}
/** 夜景: 低地の平らな場所に街の灯 */
export function cityLights(tr, group) {
  const f = tr.far, r = rng(5), P = [], C = [], cx = tr.x[tr.n >> 1], cz = tr.z[tr.n >> 1]; let lo = 1e9; for (const v of f.h) lo = Math.min(lo, v);
  for (let j = 1; j < f.nz - 1; j++) for (let i = 1; i < f.nx - 1; i++) {
    const k = j * f.nx + i, x = f.x0 + i * f.res, z = f.z0 + j * f.res, d = Math.hypot(x - cx, z - cz); if (d < 1900) continue;
    const sl = Math.abs(f.h[k + 1] - f.h[k - 1]) + Math.abs(f.h[k + f.nx] - f.h[k - f.nx]); const w = tr.cover(x + 55, z + 55); if (f.h[k] + tr.info.base < 1.5 || w[4] + w[5] < .3) continue;
    const den = (w[4] * 7 + w[5] * .5) * (.5 + noise2(x / 700, z / 700)); const n = Math.floor(den + r()); for (let q = 0; q < n; q++) { P.push(x + r() * 110, f.h[k] + 6 + r() * 12, z + r() * 110); const t = r(), b = .5 + r() * r() * 3; C.push(...(t < .5 ? [1 * b, .62 * b, .28 * b] : t < .9 ? [1 * b, .9 * b, .75 * b] : [.6 * b, .85 * b, 1 * b])); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const m = patch(new THREE.PointsMaterial({ size: 2.1, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), { key: 'city' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; group.add(p);
}

/* ---------- 路面 ---------- */
function roadMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: Tex.asphalt, normalMap: Tex.asphalt_n, roughness: .9, metalness: 0 });
  return patch(m, { key: 'road', uniforms: { tLeaf: { value: Tex.leaves }, tConc: { value: Tex.concrete }, },
    vpars: 'attribute vec4 aR;varying vec4 vR;varying vec3 vT;varying float vCn;', v: [['#include <begin_vertex>', '#include <begin_vertex>\nvR=aR;vT=tangentR;vCn=uv.x;'], ['attribute vec4 aR;', 'attribute vec4 aR;attribute vec3 tangentR;']],
    fpars: NF + 'uniform sampler2D tLeaf,tConc;varying float vCn;varying vec4 vR;varying vec3 vT;vec3 gN;float gR,gSp;',
    f: [['#include <map_fragment>', `
      float d=vR.x,s=vR.y,hw=vR.z,k=vR.w,ad=abs(d);vec2 p=vec2(d,s);
      vec4 n0=texture2D(uNoise,p/43.),n1=texture2D(uNoise,p/vec2(6.,11.)),n2=texture2D(uNoise,p/1.7+.3);
      vec3 a1=texture2D(map,p/3.3).rgb,a2=texture2D(map,p.yx/2.7+.37).rgb;float mixn=smoothstep(.42,.58,n1.g);
      vec3 col=mix(a1,a2,mixn);col=mix(vec3(dot(col,vec3(.333))),col,.4)*vec3(.98,1.,1.03);
      col*=.62+.62*n0.r;
      // 施工継ぎ目ごとの色差と補修跡
      float sec=floor(s/86.+n0.g*.02);float sh=fract(sin(sec*91.7)*437.5);col*=.80+.36*sh;
      vec2 pc=vec2(d*.33+sec,s/9.);vec2 pi=floor(pc),pf=fract(pc);float pr=fract(sin(dot(pi,vec2(12.98,78.2)))*43758.5);
      vec2 pe=min(pf,1.-pf)*vec2(3.,9.);float pm=step(.94,pr)*smoothstep(.0,.03,min(pe.x,pe.y)-.12);col=mix(col,col*.62+.004,pm);
      float seal=step(.94,pr)*(1.-smoothstep(.0,.05,abs(min(pe.x,pe.y)-.12)));
      // クラックのシール材
      float cr=abs(texture2D(uNoise,p/vec2(9.,23.)+sec*.13).g-.5);float crm=(1.-smoothstep(.002,.005,cr))*smoothstep(.74,.86,n0.b+sh*.35);seal=max(seal,crm);
      col=mix(col,vec3(.010),seal*.85);
      // 轍: 骨材が磨かれて少し明るい中に黒いタイヤ跡
      float lane=ad-hw*.5;float wt=exp(-pow((abs(lane)-.76)/.27,2.));col*=1.-.20*wt*(.5+n1.r);
      float dr=exp(-pow(lane/.42,2.));col*=1.-.10*dr;
      // ブラックマーク
      float hard=smoothstep(.010,.035,abs(k));vec3 sk=vec3(0);
      for(int i=0;i<3;i++){float fi=float(i);float c0=(texture2D(uNoise,vec2(fi*.27+.1,s/310.)).r-.5)*hw*2.1+(texture2D(uNoise,vec2(fi*.41+.6,s/61.)).g-.5)*1.2;float e=smoothstep(.56,.70,texture2D(uNoise,vec2(fi*.17+.33,s/160.)).g);
        float w=1.-smoothstep(.07,.13,abs(abs(d-c0)-.72));sk.x=max(sk.x,w*e*(.45+.55*n2.g));}
      col=mix(col,vec3(.013),sk.x*(.25+.6*hard));
      // 白線
      float wear=smoothstep(.30,.62,n2.r*.55+n1.r*.45+dot(a1,vec3(.5)));float aa=fwidth(d)*.7+.002;
      float el=1.-smoothstep(.07,.07+aa,abs(ad-(hw-.28)));float cl=1.-smoothstep(.065,.065+aa,abs(d));
      float dash=step(fract(s/10.),.5);cl*=step(.5,vCn);float isY=smoothstep(.004,.007,abs(k)+.02)*step(vCn,1.5);
      float line=max(el,cl*max(isY,dash));vec3 lc=mix(vec3(.62,.62,.60),vec3(.72,.33,.035),step(.5,cl)*step(.5,isY));
      // 減速帯 (急カーブ手前の側線破線)
      float zb=smoothstep(.030,.045,abs(k))*step(fract(s/2.),.32);float zz=zb*(1.-smoothstep(.16,.16+aa,abs(ad-(hw-.72))));line=max(line,zz);if(zz>.5)lc=vec3(.60,.60,.58);
      line*=mix(1.,wear,.62)*(1.-sk.x*.5);col=mix(col,lc*(.75+.35*n1.r),line*.93);
      gN=mix(texture2D(normalMap,p/3.3).xyz,texture2D(normalMap,p.yx/2.7+.37).xyz,mixn)*2.-1.;gN.xy*=1.-.6*line;
      gR=.86-.10*wt-.10*seal-.12*line;
      // 路肩のコンクリート側溝
      float gut=smoothstep(hw,hw+.015,ad);if(gut>0.){vec3 cc=texture2D(tConc,vec2(d*.5,s/4.)).rgb*.62;float j=1.-smoothstep(.006,.02,abs(fract(s/2.)-.5)*2.);float ed=smoothstep(.0,.05,ad-hw);cc*=(1.-.7*j)*mix(.35,1.,ed)*(.6+.5*n1.r);
        float slot=(1.-smoothstep(.05,.07,abs(ad-hw-.32)))*step(fract(s/2.),.86)*step(.07,fract(s/2.));cc*=1.-.9*slot;col=mix(col,cc,gut);gN=mix(gN,vec3(0,0,1),gut*.8);gR=mix(gR,.9,gut);}
      // 路肩に溜まる落ち葉と土
      float lt=smoothstep(hw-.55,hw+1.15,ad+(n1.r-.5)*1.5+(n2.g-.5)*.7+(n0.g-.5)*1.2)*smoothstep(.20,.55,n2.r+.2)*.95;vec3 lv=texture2D(tLeaf,p/2.1).rgb*mix(vec3(.42,.36,.28),vec3(.88,.54,.28),uAutumn);lv=mix(vec3(dot(lv,vec3(.333))),lv,mix(.6,1.,uAutumn));
      float sp=step(.93-.05*uAutumn,texture2D(uNoise,p*1.9).b)*step(.5,n1.g+uAutumn*.2);col=mix(col,lv,max(lt,sp*.55*(1.-wt)));gR=mix(gR,.95,lt);
      // 濡れ
      if(uWet>.0){float pud=smoothstep(.46,.66,n0.r*.45+n1.r*.35+wt*.20+smoothstep(hw-1.2,hw,ad)*.12);col*=mix(mix(.52,.34,pud),mix(1.25,.8,pud),uNight);gR=mix(.36,.055,pud);gN.xy*=mix(.45,.03,pud);}
      gN.xy*=1.-smoothstep(12.,70.,length(vFV));
      diffuseColor.rgb=col;`],
    ['#include <roughnessmap_fragment>', 'float roughnessFactor=gR;'],
    ['#include <normal_fragment_maps>', `{vec3 wn=normalize(vNormal);vec3 Tn=normalize((viewMatrix*vec4(vT,0.)).xyz),B=normalize(cross(Tn,wn));normal=normalize(wn*gN.z+B*gN.x*.75+Tn*gN.y*.75);}`]] });
}
export function buildRoad(tr, theme, group) {
  const mat = roadMaterial(), SEG = 150, meshes = [];
  const O = [-1, -.72, -.36, 0, .36, .72, 1];
  for (let s0 = 0; s0 < tr.len - 1; s0 += SEG) {
    const n = Math.min(SEG, tr.len - s0) / 1.5 | 0, P = [], N = [], T = [], R = [], UV = [], ix = [], M = 11, o = {};
    for (let i = 0; i <= n; i++) {
      const s = Math.min(s0 + i * 1.5, tr.len - .01), f = s / tr.step, hw = tr.at(tr.hw, f), k = tr.at(tr.k, f), b = tr.at(tr.bank, f), g = tr.at(tr.grade, f);
      const ds = [-hw - 1.5, -hw - .62, ...O.map(v => v * hw), hw + .62, hw + 1.5];
      ds.forEach((d, q) => { tr.pos(s, d, o); const e = Math.abs(d) - hw; let y = o.y; if (e > .01) y = tr.surfY(f, Math.sign(d) * hw) + (e < 1 ? -.045 : -.10); P.push(o.x, y, o.z);
        const nx = -o.tz * b - o.tx * g, nz = o.tx * b - o.tz * g, l = Math.hypot(nx, 1, nz); N.push(nx / l, 1 / l, nz / l); T.push(o.tx, g, o.tz); R.push(d, s, hw, k); UV.push(tr.cen[Math.min(tr.n - 1, Math.round(f))], 0);
        if (q < M - 1 && i < n) { const a = i * M + q; ix.push(a, a + 1, a + M, a + 1, a + M + 1, a + M); } });
    }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); G.setAttribute('tangentR', new THREE.Float32BufferAttribute(T, 3)); G.setAttribute('aR', new THREE.Float32BufferAttribute(R, 4)); G.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); G.setIndex(ix);
    const m = new THREE.Mesh(G, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); meshes.push(m);
  }
  return mat;
}

/* ---------- 路側構造物 ---------- */
export function buildRoadside(tr, theme, seed, group) {
  const r = rng(seed), CH = 120, nC = Math.ceil(tr.len / CH), mk = () => Array.from({ length: nC }, () => new Geo());
  const wallA = mk(), wallB = mk(), rail = mk(), metal = mk(), post = mk(), refl = mk(), wood = mk(), sign = {}, o = {}, lamps = [], solids = [];
  // 擁壁
  for (const q of [-1, 1]) {
    const side = q < 0 ? tr.sideL : tr.sideR, wall = q < 0 ? tr.wallL : tr.wallR; let run = 0, kind = 0;
    for (let i = 0; i < tr.n - 1; i++) {
      if (!(wall[i] > 0 && wall[i + 1] > 0)) { run = 0; continue; } if (run++ % 70 === 0) kind = r() < .55 ? 0 : 1;
      const G = (kind ? wallB : wallA)[Math.min(nC - 1, i * tr.step / CH | 0)], a = {}, b = {}, off = j => q * (tr.hw[j] + 1.15), s0 = i * tr.step, s1 = s0 + tr.step;
      const hA = wall[i], hB = wall[i + 1], p = (s, j, e, h, ob) => { tr.pos(s, off(j) + q * e, ob); return [ob.x, tr.surfY(j, q * tr.hw[j]) + h, ob.z]; };
      const u0 = s0 / 6, u1 = s1 / 6, c = [1, 1, 1], F = (A, B, C, D, uv) => q > 0 ? G.face(A, B, C, D, uv, c) : G.face(B, A, D, C, [uv[2], uv[1], uv[0], uv[3]], c);
      // 1:0.18 の転び(傾き)
      const A = p(s0, i, 0, -.35, a), B = p(s1, i + 1, 0, -.35, b), C = p(s1, i + 1, hB * .18, hB, b), D = p(s0, i, hA * .18, hA, a);
      if (q > 0) G.face(B, A, D, C, [u1, 0, u0, 0, u0, hA / 6, u1, hB / 6]); else G.face(A, B, C, D, [u0, 0, u1, 0, u1, hB / 6, u0, hA / 6]);
      const E = p(s1, i + 1, hB * .18 + .32, hB, b), H = p(s0, i, hA * .18 + .32, hA, a); F(C, D, H, E, [u1, .02, u0, .07]);
      const E2 = p(s1, i + 1, hB * .18 + 3.4, hB + 1.6, b), H2 = p(s0, i, hA * .18 + 3.4, hA + 1.6, a); // 背面の土(隙間かくし)
      const w = wood[Math.min(nC - 1, i * tr.step / CH | 0)]; q > 0 ? w.face(E, H, H2, E2, [0, 0, 1, 1], [.1, .5, .1]) : w.face(H, E, E2, H2, [0, 0, 1, 1], [.1, .5, .1]);
      if (run === 1 || !(wall[i + 2] > 0)) { const j = run === 1 ? i : i + 1, s = j * tr.step, h = wall[j]; const X = p(s, j, 0, -.35, a), Y = p(s, j, 2.6, -.35, b), Z = p(s, j, 2.6, h, {}), V = p(s, j, h * .18, h, {}); const first = run === 1; (first === (q > 0)) ? G.face(X, Y, Z, V, [0, 0, .4, h / 6]) : G.face(Y, X, V, Z, [0, 0, .4, h / 6]); }
    }
  }
  // Wビームのガードレール: 谷側と、平地ではコーナー外側
  const prof = [[0, -.175], [.035, -.150], [.078, -.105], [.078, -.075], [.030, -.022], [.030, .022], [.078, .075], [.078, .105], [.035, .150], [0, .175]];
  const need = [new Uint8Array(tr.n), new Uint8Array(tr.n)];
  for (const [w, q] of [[0, -1], [1, 1]]) { const side = q < 0 ? tr.sideL : tr.sideR; for (let i = 0; i < tr.n; i++) { if (side[i] === -1 || (side[i] === 0 && (Math.abs(tr.k[i]) > .012 && Math.sign(tr.k[i]) === -q || theme !== 'open' && !tr.tn[i] && noise2(i * .02, q * 3 + 7) > .52))) for (let j = Math.max(0, i - 2); j <= Math.min(tr.n - 1, i + 2); j++) if ((q < 0 ? tr.wallL : tr.wallR)[j] <= 0) need[w][j] = 1; }
    for (let i = 0; i < tr.n - 1; i++) {
      if (!need[w][i] || !need[w][i + 1] || tr.tn[i] || tr.tn[i + 1]) continue; const c = Math.min(nC - 1, i * tr.step / CH | 0), G = rail[c], sub = 2, rust = .75 + .25 * noise2(i * .3, q), s0 = i * tr.step;
      for (let e = 0; e < sub; e++) {
        const sa = s0 + e * tr.step / sub, sb = sa + tr.step / sub, L = [];
        for (const s of [sa, sb]) { const f = s / tr.step, hw = tr.at(tr.hw, f), d = q * (hw + 1.02), y = tr.surfY(f, q * hw) + .62; tr.pos(s, d, o); L.push(prof.map(([x, h]) => [o.x + o.tz * q * x, y + h, o.z - o.tx * q * x])); }
        for (let v = 0; v < prof.length - 1; v++) { const A = L[0][v], B = L[1][v], C = L[1][v + 1], D = L[0][v + 1], uv = [sa, v / 9, sb, (v + 1) / 9], col = [rust, rust, rust]; q > 0 ? G.face(B, A, D, C, [sb, uv[1], sa, uv[3]], col) : G.face(A, B, C, D, uv, col); q > 0 ? G.face(A, B, C, D, uv, [.55, .55, .55]) : G.face(B, A, D, C, uv, [.55, .55, .55]); }
      }
      if (i % 1 === 0) { const hw = tr.hw[i], y = tr.surfY(i, q * hw); tr.pos(s0, q * (hw + 1.17), o); if (i % 2 === 0) { post[c].tube([o.x, y - .7, o.z], [o.x, y + .80, o.z], .057, .057, 7, [.92, .92, .9]); post[c].box([o.x + o.tz * q * .08, y + .62, o.z - o.tx * q * .08], [.035, .08, .06], [o.tx, 0, o.tz], [0, 1, 0], [-o.tz, 0, o.tx], [.8, .8, .8]); }
        if (i % 8 === 0) refl[c].box([o.x + o.tz * q * .02, y + .885, o.z - o.tx * q * .02], [.045, .045, .012], [-o.tz, 0, o.tx], [0, 1, 0], [o.tx, 0, o.tz], q > 0 ? [1, .42, .04] : [1, 1, 1]); }
    }
  }
  // 視線誘導標・矢印板・カーブミラー
  const chev = mk(), mirror = [], placed = []; const frame = (s, d, up = 0) => { tr.pos(s, d, o); const f = s / tr.step, hw = tr.at(tr.hw, f); return { x: o.x, y: tr.surfY(f, clamp(d, -hw, hw)) + up, z: o.z, tx: o.tx, tz: o.tz }; };
  const corners = []; { let i = 0; while (i < tr.n) { if (Math.abs(tr.k[i]) > .021) { let j = i, m = i; while (j < tr.n - 1 && Math.abs(tr.k[j]) > .013 && Math.sign(tr.k[j]) === Math.sign(tr.k[i])) { if (Math.abs(tr.k[j]) > Math.abs(tr.k[m])) m = j; j++; } if (j - i >= 3) corners.push({ a: i, b: j, m, k: tr.k[m] }); i = j + 1; } else i++; } }
  for (const c of corners) {
    if (tr.tn[c.m] || tr.br[c.m]) continue; const q = -Math.sign(c.k), ci = i => Math.min(nC - 1, i * tr.step / CH | 0), wl = q < 0 ? tr.wallL : tr.wallR;
    if (Math.abs(c.k) > .028) { const N = clamp(Math.round((c.b - c.a) / 3), 3, 7); for (let e = 0; e < N; e++) { const i = Math.round(lerp(c.a + 1, c.b, (e + .5) / N)), s = i * tr.step, dd = tr.hw[clamp(i, 0, tr.n - 1)] + (wl[i] > 0 ? 1.02 : 1.36), p = frame(s, q * dd), F = [-p.tx, 0, -p.tz], R = [-p.tz, 0, p.tx], G = chev[ci(i)];
        // 進行方向から見て曲がる向き
        const y = p.y + 1.18, w = .30, h = .36, P = (a, b, t) => [p.x + R[0] * a + F[0] * t, y + b, p.z + R[2] * a + F[2] * t], fl = c.k > 0;
        G.face(P(-w, -h, .03), P(w, -h, .03), P(w, h, .03), P(-w, h, .03), fl ? [1, 0, 0, 1] : [0, 0, 1, 1]); G.face(P(w, -h, -.0), P(-w, -h, -.0), P(-w, h, -.0), P(w, h, -.0), [.02, .02, .03, .03]);
        metal[ci(i)].tube([p.x, p.y - .6, p.z], [p.x, y + h, p.z], .032, .032, 6, [.75, .75, .75]); } }
    if (Math.abs(c.k) > .035 && r() < .75) { const s = c.m * tr.step, w = wl[c.m] > 0, d = q * (tr.hw[c.m] + (w ? 1.0 : 1.75)), p = frame(s, d), G = post[ci(c.m)], or = [.95, .30, .03]; G.tube([p.x, p.y - .8, p.z], [p.x, p.y + 3.1, p.z], .045, .045, 8, or); const sc = -q; mirror.push({ x: p.x, y: p.y + 2.75, z: p.z, nx: p.tz * q * .92 - p.tx * .38, nz: -p.tx * q * .92 - p.tz * .38, g: ci(c.m) }); }
  }
  // 電柱と電線、街灯
  const wires = mk(); { let q = r() < .5 ? -1 : 1, last = null; for (let s = 20; s < tr.len - 20; s += 33) {
      const f = Math.round(s / tr.step); const cv = tr.cover(tr.x[f], tr.z[f]); if (tr.br[f] || tr.tn[f] || cv[4] < .3 && (noise2(s / 700, 3.3) < .46 || cv[0] < .5)) { last = null; continue; } if ((q < 0 ? tr.wallL : tr.wallR)[f] > 3.2) q = -q; const w = (q < 0 ? tr.wallL : tr.wallR)[f]; const p = frame(s, q * (tr.hw[f] + (w > 0 ? 1.7 + w * .2 : 2.2)));
      const l2 = tr.limbs(p.x, p.z, 30); if (l2.some(l => Math.abs(l.f - f) > 14 && l.ad < 6)) { last = null; continue; }
      const c = Math.min(nC - 1, s / CH | 0), H = 9.5; metal[c].tube([p.x, p.y - 2, p.z], [p.x, p.y + H, p.z], .165, .10, 10, [.50, .49, .46]); metal[c].box([p.x, p.y + H - .5, p.z], [.75, .045, .045], [-p.tz, 0, p.tx], [0, 1, 0], [p.tx, 0, p.tz], [.42, .42, .42]);
      for (let b = 0; b < 5; b++) metal[c].tube([p.x, p.y + .7 + b * .22, p.z], [p.x, p.y + .92 + b * .22, p.z], .172, .170, 12, b & 1 ? [.02, .02, .02] : [.62, .42, .03]);
      const top = [-.68, 0, .68].map(e => [p.x - p.tz * e, p.y + H - .42, p.z + p.tx * e]); if (last) for (let e = 0; e < 3; e++) { let a = last[e]; for (let t = 1; t <= 6; t++) { const u = t / 6, b = [0, 1, 2].map(i => lerp(last[e][i], top[e][i], u)); b[1] -= 4 * .75 * u * (1 - u); wires[c].tube(a, b, .012, .012, 3, [.03, .03, .03]); a = b; } } last = top;
      if (r() < .55) lamp(p, q, c); } }
  function lamp(p, q, c) { const L = [p.tz * q, -p.tx * q], y = p.y + 6.2, e = [p.x + L[0] * 1.9, y + .5, p.z + L[1] * 1.9]; metal[c].tube([p.x, y - .1, p.z], e, .035, .03, 7, [.6, .6, .6]); metal[c].box([e[0], e[1], e[2]], [.30, .055, .12], [L[0], 0, L[1]], [0, 1, 0], [p.tx, 0, p.tz], [.7, .7, .7]); lamps.push({ x: e[0], y: e[1] - .07, z: e[2], c, s: 0, warm: r() < .55, L }); }
  { let q = 1; for (const c of corners) if (Math.abs(c.k) > .05 && r() < .5) { q = -Math.sign(c.k); const s = c.m * tr.step + 6, f = Math.min(tr.n - 1, Math.round(s / tr.step)); if (tr.tn[f] || tr.br[f] || lamps.some(l => Math.hypot(l.x - tr.x[f], l.z - tr.z[f]) < 30)) continue; const w = (q < 0 ? tr.wallL : tr.wallR)[f], p = frame(s, q * (tr.hw[f] + (w > 0 ? 1.6 + w * .2 : 1.9))), cc = Math.min(nC - 1, s / CH | 0); metal[cc].tube([p.x, p.y - 1, p.z], [p.x, p.y + 6.3, p.z], .085, .055, 8, [.66, .67, .66]); lamp(p, q, cc); } }

  /* マテリアル */
  const std = (o2, key, ex = {}) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, ...o2 }), { key, ...ex });
  const wallTint = [['#include <map_fragment>', '#include <map_fragment>\n{vec4 wn=texture2D(uNoise,vMapUv*vec2(.13,.4));diffuseColor.rgb*=(.55+.75*wn.r)*mix(1.,.6,uWet)*smoothstep(-.05,.22,vMapUv.y+.06)*.95;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.035,.055,.016),smoothstep(.5,.8,wn.g+.16-vMapUv.y*.25)*.6);}'], ['#include <roughnessmap_fragment>', 'float roughnessFactor=mix(.92,.5,uWet);']];
  const M = {
    wallA: std({ map: Tex.concrete, normalMap: Tex.concrete_n }, 'wall', { fpars: NF, f: wallTint }), wallB: std({ map: Tex.masonry, normalMap: Tex.masonry_n, normalScale: new THREE.Vector2(1.5, 1.5) }, 'wall', { fpars: NF, f: wallTint }),
    rail: std({ color: 0xdfe2de, roughness: .46, metalness: .25 }, 'rail', { fpars: NF + 'varying vec2 vRu;', f: [['#include <color_fragment>', '#include <color_fragment>\n{vec4 q=texture2D(uNoise,vec2(vRu.x/7.,vRu.y*.7)),q2=texture2D(uNoise,vRu*vec2(1.1,1.7));diffuseColor.rgb*=.66+.42*q.r;float ru=smoothstep(.60,.78,q.g*.6+q2.r*.45);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.075,.025),ru*.8);float bo=1.-smoothstep(.02,.03,length(vec2(fract(vRu.x/2.)*2.-1.,(vRu.y-.5)*.7)));diffuseColor.rgb*=1.-.7*bo;float jt=1.-smoothstep(.004,.012,abs(fract(vRu.x/4.)-.5)*4.);diffuseColor.rgb*=1.-.55*jt;}']], vpars: 'varying vec2 vRu;', v: [['#include <begin_vertex>', '#include <begin_vertex>\nvRu=uv;']] }),
    metal: std({ roughness: .62, metalness: .2 }, 'plain'), post: std({ roughness: .5, metalness: .1 }, 'plain'), wires: std({ roughness: .8 }, 'plain'),
    wood: std({ map: Tex.moss, normalMap: Tex.moss_n, color: 0xb8b090 }, 'soil', { f: [['#include <color_fragment>', '']] }),
    refl: std({ roughness: .2, emissive: 0xffffff }, 'refl', { fpars: NF, f: [['#include <emissivemap_fragment>', 'totalEmissiveRadiance=diffuseColor.rgb*uNight*3.2*smoothstep(150.,20.,length(vFV))*step(0.,-vFV.z);']] }),
    chev: std({ map: canvasTex(128, 160, (g, w, h) => { g.fillStyle = '#f3f3ee'; g.fillRect(0, 0, w, h); g.fillStyle = '#c4141c'; g.beginPath(); g.moveTo(84, 14); g.lineTo(26, 80); g.lineTo(84, 146); g.lineTo(116, 146); g.lineTo(58, 80); g.lineTo(116, 14); g.fill(); g.strokeStyle = '#c9c9c4'; g.lineWidth = 5; g.strokeRect(2, 2, w - 4, h - 4); }), roughness: .35 }, 'chev', { fpars: NF, f: [['#include <emissivemap_fragment>', 'totalEmissiveRadiance=diffuseColor.rgb*uNight*.55*smoothstep(120.,15.,length(vFV));']] }),
  };
  const add = (arr, m, cast) => arr.forEach(g => { if (!g.count) return; const me = new THREE.Mesh(g.build(), m); me.castShadow = cast; me.receiveShadow = true; me.matrixAutoUpdate = false; group.add(me); });
  add(wallA, M.wallA, true); add(wallB, M.wallB, true); add(rail, M.rail, true); add(post, M.post, true); add(metal, M.metal, true); add(chev, M.chev, true); add(refl, M.refl, false); add(wires, M.wires, false); add(wood, M.wood, false);
  // カーブミラー: 凸面 + オレンジの縁
  if (mirror.length) {
    const sg = new THREE.SphereGeometry(1.5, 28, 10, 0, 7, 0, .275); sg.rotateX(Math.PI / 2); sg.translate(0, 0, -1.44); const rg = new THREE.TorusGeometry(.42, .03, 8, 36), bg = new THREE.CircleGeometry(.43, 28); bg.rotateY(Math.PI);
    const mm = patch(new THREE.MeshStandardMaterial({ metalness: 1, roughness: .04, color: 0xd8dde0 }), { key: 'mirror' }), om = patch(new THREE.MeshStandardMaterial({ color: 0xf0540a, roughness: .45, side: 2 }), { key: 'flat' });
    const A = new THREE.InstancedMesh(sg, mm, mirror.length), B = new THREE.InstancedMesh(rg, om, mirror.length), C = new THREE.InstancedMesh(bg, om, mirror.length), d = new THREE.Object3D();
    mirror.forEach((m, i) => { d.position.set(m.x, m.y, m.z); const l = Math.hypot(m.nx, m.nz); d.position.x += m.nx / l * .1; d.position.z += m.nz / l * .1; d.lookAt(d.position.x + m.nx, d.position.y - .12, d.position.z + m.nz); d.updateMatrix(); A.setMatrixAt(i, d.matrix); B.setMatrixAt(i, d.matrix); C.setMatrixAt(i, d.matrix); });
    [A, B, C].forEach(x => { x.frustumCulled = false; group.add(x); });
  }
  // 街灯の光芒
  let glow = null; if (lamps.length) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(l => [l.x, l.y, l.z]), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(lamps.flatMap(l => l.warm ? [1, .55, .2] : [.85, .95, 1]), 3));
    glow = new THREE.Points(g, patch(new THREE.PointsMaterial({ size: 3.4, map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xffffff }), { key: 'glow' })); glow.frustumCulled = false; glow.material.color.setScalar(3); glow.visible = false; group.add(glow);
  }
  buildGates(tr, group); buildPaint(tr, corners, group, r); buildScenery(tr, group, M, lamps);
  return { corners, lamps, glow, need, M };
}
let _g; export function glowTex() { return _g || (_g = canvasTex(128, 128, (c, w) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.07, 'rgba(255,255,255,.75)'); g.addColorStop(.2, 'rgba(255,255,255,.16)'); g.addColorStop(.5, 'rgba(255,255,255,.035)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); })); }

/** 路面の文字とスタート/ゴール線 */
function buildPaint(tr, corners, group, r) {
  const words = ['カーブ', '速度落せ', '急カーブ', '減速'], used = []; const mats = words.map(t => paintMat(128, 128 * t.length * 2, (g, w, h) => { g.fillStyle = '#fff'; g.font = '900 118px "Zen Kaku Gothic New","Noto Sans JP","Hiragino Sans","Yu Gothic",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const n = t.length; for (let i = 0; i < n; i++) { g.save(); g.translate(w / 2, h - (i + .5) * h / n); g.scale(1, 1.9); g.fillText(t[i], 0, 0); g.restore(); } }));
  function paintMat(w, h, f) { return patch(new THREE.MeshStandardMaterial({ map: canvasTex(w, h, f), transparent: true, roughness: .75, color: 0xb9b9b4, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { key: 'paint', fpars: NF + 'varying vec2 vWx;', vpars: 'varying vec2 vWx;', v: [['#include <begin_vertex>', '#include <begin_vertex>\nvWx=position.xz;']], f: [['#include <map_fragment>', '#include <map_fragment>\n{float q=texture2D(uNoise,vWx/1.3).r*.6+texture2D(uNoise,vWx/7.).g*.45;diffuseColor.a*=smoothstep(.34,.60,q)*.86;diffuseColor.rgb*=mix(1.,.55,uWet);}']] }); }
  const strip = (s0, s1, d0, d1, mat, flip) => { const G = new Geo(), n = Math.ceil((s1 - s0) / 1), o = {}; for (let i = 0; i <= n; i++) { const s = lerp(s0, s1, i / n); for (const e of [0, 1]) { tr.pos(s, e ? d1 : d0, o); G.v(o.x, o.y + .012, o.z, 0, 1, 0, e, flip ? 1 - i / n : i / n); } if (i < n) { const k = i * 2; G.tri(k, k + 1, k + 2); G.tri(k + 1, k + 3, k + 2); } } const m = new THREE.Mesh(G.build(), mat); m.receiveShadow = true; m.renderOrder = 2; group.add(m); };
  let last = -999; for (const c of corners) { const s = c.a * tr.step - 26; if (Math.abs(c.k) < .04 || s < 60 || s - last < 170) continue; if (Math.abs(tr.at(tr.k, (s + 6) / 3)) > .02) continue; last = s; const w = Math.abs(c.k) > .075 ? 2 : r() * 4 | 0; const hw = tr.at(tr.hw, s / 3); strip(s, s + words[w].length * 2.6, -hw * .5 - .8, -hw * .5 + .8, mats[w]); }
  const chk = paintMat(256, 64, (g, w, h) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) & 1 ? '#fff' : '#111'; g.fillRect(i * 16, j * 16, 16, 16); } });
  for (const s of [START, tr.len - FIN]) { const hw = tr.at(tr.hw, s / 3); strip(s, s + 1.4, -hw + .4, hw - .4, chk); }
}
export const START = 34, FIN = 90;
/** スタート/ゴールの案内標識 */
function buildGates(tr, group) {
  const mkSign = (s, a, b) => {
    const tex = canvasTex(1024, 384, (g, w, h) => { g.fillStyle = '#0b3f8f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28); g.fillStyle = '#fff'; g.textAlign = 'center'; const F = '"Zen Kaku Gothic New","Noto Sans JP","Hiragino Sans","Yu Gothic",sans-serif'; let z = 150; do { g.font = `700 ${z}px ${F}`; z -= 6; } while (g.measureText(a).width > w - 110); g.fillText(a, w / 2, 200); z = 64; do { g.font = `500 ${z}px ${F}`; z -= 3; } while (g.measureText(b).width > w - 90); g.fillText(b, w / 2, 316); });
    const o = {}, f = s / tr.step, hw = tr.at(tr.hw, f); let q = -1; if (tr.at(tr.wallL, f) > 0 && !(tr.at(tr.wallR, f) > 0)) q = 1; const w = q < 0 ? tr.at(tr.wallL, f) : tr.at(tr.wallR, f); tr.pos(s, q * (hw + (w > 0 ? 1.7 + w * .2 : 1.9)), o); const y = tr.surfY(f, 0), G = new Geo(); G.tube([o.x, y - 2, o.z], [o.x, y + 6.4, o.z], .11, .09, 10, [.72, .73, .72]); const ax = q < 0 ? 1 : -1, R = [-o.tz * ax, 0, o.tx * ax];
    G.tube([o.x, y + 5.9, o.z], [o.x + R[0] * 3.9, y + 5.9, o.z + R[2] * 3.9], .06, .05, 8, [.72, .73, .72]); G.tube([o.x, y + 5.1, o.z], [o.x + R[0] * 3.9, y + 5.1, o.z + R[2] * 3.9], .06, .05, 8, [.72, .73, .72]);
    const pm = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .2 }), { key: 'plain' }); const po = new THREE.Mesh(G.build(), pm); po.castShadow = true; group.add(po);
    const S = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.2), patch(new THREE.MeshStandardMaterial({ map: tex, roughness: .4 }), { key: 'chev2', fpars: NF, f: [['#include <emissivemap_fragment>', 'totalEmissiveRadiance=diffuseColor.rgb*uNight*.35;']] })); S.position.set(o.x + R[0] * 2.3 - o.tx * .09, y + 5.5, o.z + R[2] * 2.3 - o.tz * .09); S.lookAt(S.position.x - o.tx, S.position.y, S.position.z - o.tz); S.castShadow = true; group.add(S);
    const B = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.2), pm.clone()); B.material.vertexColors = false; patch(B.material, { key: 'flat' }); B.material.color.set(0x8a8d8c); B.position.copy(S.position).add(new THREE.Vector3(o.tx * .02, 0, o.tz * .02)); B.lookAt(B.position.x + o.tx, B.position.y, B.position.z + o.tz); group.add(B);
  };
  mkSign(START + 26, tr.info.start || tr.info.name, tr.info.road.replace(/[ ・].*/, '') + '　標高 ' + Math.round(tr.info.base + tr.y[10]) + 'm'); mkSign(tr.len - FIN, tr.info.goal || 'ゴール', 'ゴール　標高 ' + Math.round(tr.info.base + tr.y[tr.n - 31]) + 'm');
}
