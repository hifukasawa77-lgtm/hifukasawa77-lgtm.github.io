// ポスト処理: HDR → ブルーム → モーションブラー(再投影) → フィルミックトーンマップ
import { THREE } from './core.js';
const QV = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: 'precision highp float;varying vec2 v;' + fs, uniforms: u, depthTest: false, depthWrite: false });
export class Post {
  constructor(r) {
    this.r = r; this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera(); this.prev = new THREE.Matrix4(); this.first = true;
    this.down = mk(`uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 s=vec3(0);float w=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){vec3 c=min(texture2D(t,v+vec2(i,j)*px).rgb,vec3(40.));float l=max(max(c.r,c.g),c.b);if(th>0.){c*=smoothstep(th*.6,th*1.8,l);}float k=1./(1.+l*.25);s+=c*k;w+=k;}gl_FragColor=vec4(s/w,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = mk(`uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 s=texture2D(t,v).rgb*4.;s+=(texture2D(t,v+vec2(px.x,0)).rgb+texture2D(t,v-vec2(px.x,0)).rgb+texture2D(t,v+vec2(0,px.y)).rgb+texture2D(t,v-vec2(0,px.y)).rgb)*2.;s+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(s/16.*k+texture2D(b,v).rgb,1.);}`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: .9 } });
    this.fin = mk(`uniform sampler2D t,d,b;uniform mat4 iv,pv;uniform float ex,mb,tm,vig,bl,night,asp;uniform vec2 res;
#ifdef MB
#define N 9
#endif
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
 x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(o*x,0.,1.);}
void main(){vec4 c0=texture2D(t,v);vec3 c=c0.rgb;
#ifdef MB
 if(c0.a>.5){float z=texture2D(d,v).r;vec4 w=iv*vec4(vec3(v,z)*2.-1.,1.);w/=w.w;vec4 q=pv*w;vec2 vel=(v-(q.xy/q.w*.5+.5))*mb;float l=length(vel);vel*=min(1.,.045/max(l,1e-5));
  if(l*res.y>1.){float j=h(gl_FragCoord.xy+fract(tm)*61.)-.5,n=1.;for(int i=0;i<N;i++){vec2 u=v+vel*((float(i)+j+.5)/float(N)-.5);vec4 s=texture2D(t,u);float k=step(.5,s.a);c+=s.rgb*k;n+=k;}c/=n;}}
#endif
 c=mix(c,texture2D(b,v).rgb,bl);c=max(c,0.)*ex;vec2 p=(v-.5)*vec2(asp,1.);c*=1.-vig*smoothstep(.25,1.15,length(p));
 c=aces(c*1.0);c=pow(c,vec3(1./2.2));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,mix(1.10,1.02,night));c=c*c*(3.-2.*c)*.16+c*.84;c+=(h(gl_FragCoord.xy+fract(tm)*97.)-.5)*mix(.016,.028,night);gl_FragColor=vec4(c,1.);}`,
      { t: { value: null }, d: { value: null }, b: { value: null }, iv: { value: new THREE.Matrix4() }, pv: { value: new THREE.Matrix4() }, ex: { value: 1 }, mb: { value: .6 }, tm: { value: 0 }, vig: { value: .38 }, bl: { value: .06 }, night: { value: 0 }, asp: { value: 1.7 }, res: { value: new THREE.Vector2() } });
  }
  size(w, h, samples, mb) {
    if (this.w === w && this.h === h && this.sm === samples && this.mb === mb) return; this.w = w; this.h = h; this.sm = samples; this.mb = mb;
    this.rt?.dispose(); this.rt?.depthTexture?.dispose(); (this.m || []).forEach(x => x.dispose()); (this.u || []).forEach(x => x.dispose());
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    this.m = []; this.u = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.m.push(new THREE.WebGLRenderTarget(a, b, o)); if (i < 5) this.u.push(new THREE.WebGLRenderTarget(a, b, o)); }
    this.fin.defines = mb ? { MB: 1 } : {}; this.fin.needsUpdate = true; this.first = true;
  }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.s, this.c); }
  render(scene, cam, o) {
    const r = this.r; r.setRenderTarget(this.rt); r.render(scene, cam); const D = this.down.uniforms, Up = this.up.uniforms; let src = this.rt;
    this.m.forEach((m, i) => { D.t.value = src.texture; D.px.value.set(.75 / src.width, .75 / src.height); D.th.value = 0; this.pass(this.down, m); src = m; });
    for (let i = 4; i >= 0; i--) { Up.t.value = src.texture; Up.b.value = this.m[i].texture; Up.px.value.set(1 / src.width, 1 / src.height); Up.k.value = 1; this.pass(this.up, this.u[i]); src = this.u[i]; }
    const F = this.fin.uniforms, vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); if (this.first || o.cut) { this.prev.copy(vp); this.first = false; }
    F.t.value = this.rt.texture; F.d.value = this.rt.depthTexture; F.b.value = src.texture; F.iv.value.copy(vp).invert(); F.pv.value.copy(this.prev); F.ex.value = o.exposure; F.mb.value = o.blur; F.tm.value = o.time; F.asp.value = this.w / this.h; F.res.value.set(this.w, this.h); F.night.value = o.night; F.bl.value = o.night ? .030 : .018;
    this.pass(this.fin, null); this.prev.copy(vp);
  }
}
