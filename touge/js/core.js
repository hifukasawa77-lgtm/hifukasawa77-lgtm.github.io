// 共有ユーティリティ: 乱数, テクスチャ, 共有uniform, 霧, ジオメトリビルダー
import * as THREE from 'three';
export { THREE };

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const P = (() => { const r = rng(77), p = new Float32Array(65536); for (let i = 0; i < p.length; i++) p[i] = r(); return p; })();
export function noise2(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const h = (a, b) => P[((a * 73) + (b * 179 << 4) + b * 7) & 65535];
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}

// 全マテリアルが共有するuniform
export const U = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) },
  uFogC: { value: new THREE.Color() }, uFogS: { value: new THREE.Color() },
  uFog: { value: new THREE.Vector4(0.0002, 0, 0.004, 1) },   // 密度, 基準高, 高度減衰, 太陽散乱
  uWet: { value: 0 }, uCam: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() },
  uNoise: { value: null }, uAutumn: { value: 0 }, uNight: { value: 0 }, uAmbU: { value: new THREE.Color() }, uAmbD: { value: new THREE.Color() },
};
export const FOG_FN = `
uniform vec3 uFogC,uFogS,uSun,uCam;uniform vec4 uFog;
vec3 fogApply(vec3 c,vec3 wd,float dist){
  float dy=wd.y*dist,k=uFog.z*dy;
  float od=uFog.x*exp(-max(uCam.y-uFog.y,-60.)*uFog.z)*dist*(abs(k)<1e-3?1.:(1.-exp(-k))/k);
  float a=1.-exp(-min(od,20.));
  float s=pow(max(dot(wd,uSun),0.),6.)*uFog.w;
  return mix(c,mix(uFogC,uFogS,s),a);
}`;
const FOG_V = `vFV=mvPosition.xyz;`;
const FOG_F = `{float fd=length(vFV);vec3 wd=(vec4(vFV,0.)*viewMatrix).xyz/max(fd,1e-3);gl_FragColor.rgb=fogApply(gl_FragColor.rgb,wd,fd);}`;

/** 共有の霧と追加シェーダをマテリアルに差し込む */
export function patch(mat, o = {}) {
  const key = o.key || 'base';
  mat._uni = o.uniforms; mat.customProgramCacheKey = () => 'p:' + key;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = 'varying vec3 vFV;\n' + (o.vpars || '') + '\n' + sh.vertexShader.replace('#include <fog_vertex>', FOG_V + (o.vend || ''));
    sh.fragmentShader = FOG_FN + 'varying vec3 vFV;\n' + (o.fpars || '') + '\n' + sh.fragmentShader;
    for (const [a, b] of o.v || []) sh.vertexShader = sh.vertexShader.replace(a, b);
    for (const [a, b] of o.f || []) {
      if (!sh.fragmentShader.includes(a)) console.warn('patch miss', key, a);
      sh.fragmentShader = sh.fragmentShader.replace(a, b);
    }
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', (o.noFog ? '' : FOG_F) + (o.end || ''));
  };
  return mat;
}

const loader = new THREE.TextureLoader();
export const Tex = {};
export let MAXAN = 8;
export async function loadTextures(aniso, onp) {
  MAXAN = aniso;
  const list = ['asphalt.jpg', 'asphalt_n.jpg', 'leaves.jpg', 'leaves_n.jpg', 'moss.jpg', 'moss_n.jpg', 'rock.jpg', 'rock_n.jpg', 'concrete.jpg', 'concrete_n.jpg', 'masonry.jpg', 'masonry_n.jpg',
    'bark_pine.jpg', 'bark_oak.jpg', 'bark_birch.jpg', 'leaf_ash.webp', 'leaf_aspen.webp', 'leaf_oak.webp', 'leaf_pine.webp', 'noise.png'];
  let n = 0;
  await Promise.all(list.map(async f => {
    const t = await loader.loadAsync('./tex/' + f), k = f.split('.')[0];
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = k.startsWith('leaf') ? 2 : aniso;
    t.colorSpace = /_n$|noise/.test(k) ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    Tex[k] = t; onp && onp(++n / list.length);
  }));
  U.uNoise.value = Tex.noise;
}
export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = MAXAN;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/** 頂点を貯めてBufferGeometryにする */
export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  get count() { return this.p.length / 3; }
  v(x, y, z, nx, ny, nz, u = 0, v = 0, r = 1, g = r, b = r) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, v); this.c.push(r, g, b); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /** 4点の面(法線自動) */
  face(a, b, c, d, uv = [0, 0, 1, 1], col = [1, 1, 1]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = this.count;
    if (uv.length === 8) { [a, b, c, d].forEach((q, i) => this.v(...q, nx, ny, nz, uv[i * 2], uv[i * 2 + 1], ...col)); this.quad(k, k + 1, k + 2, k + 3); return; }
    this.v(...a, nx, ny, nz, uv[0], uv[1], ...col); this.v(...b, nx, ny, nz, uv[2], uv[1], ...col); this.v(...c, nx, ny, nz, uv[2], uv[3], ...col); this.v(...d, nx, ny, nz, uv[0], uv[3], ...col);
    this.quad(k, k + 1, k + 2, k + 3);
  }
  /** 直方体: 中心, 半径, 基底(右,上,前) */
  box(c, h, R = [1, 0, 0], Up = [0, 1, 0], F = [0, 0, 1], col = [1, 1, 1]) {
    const q = (a, b, d) => [0, 1, 2].map(i => c[i] + R[i] * a * h[0] + Up[i] * b * h[1] + F[i] * d * h[2]);
    const f = (a, b, d, e) => this.face(q(...a), q(...b), q(...d), q(...e), [0, 0, 1, 1], col);
    f([-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]); f([1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]);
    f([1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]); f([-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]);
    f([-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]); f([-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]);
  }
  /** 円柱(a→b) */
  tube(a, b, r0, r1 = r0, seg = 8, col = [1, 1, 1], vs = 1) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1; d.forEach((_, i) => d[i] /= l);
    let e = Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
    let r = [e[1] * d[2] - e[2] * d[1], e[2] * d[0] - e[0] * d[2], e[0] * d[1] - e[1] * d[0]]; const rl = Math.hypot(...r); r = r.map(x => x / rl);
    const u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]], k = this.count;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), n = [0, 1, 2].map(q => r[q] * c + u[q] * s);
      this.v(a[0] + n[0] * r0, a[1] + n[1] * r0, a[2] + n[2] * r0, ...n, i / seg, 0, ...col);
      this.v(b[0] + n[0] * r1, b[1] + n[1] * r1, b[2] + n[2] * r1, ...n, i / seg, l * vs, ...col);
      if (i < seg) { const q = k + i * 2; this.tri(q, q + 2, q + 1); this.tri(q + 1, q + 2, q + 3); }
    }
  }
  build(o = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); if (!o.noColor) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    return g;
  }
}
export const tick = () => new Promise(r => setTimeout(r, 0));

// スマホ・タブレットは車を軽いモデルで組む(分割を減らす)。パソコンは通常のまま
export const LITE = matchMedia('(pointer:coarse)').matches;
export const seg = n => LITE ? Math.max(6, Math.round(n / 2)) : n;
