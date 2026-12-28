// 空: 大気散乱+雲を一度だけ全天球テクスチャに焼き、背景と環境光の両方に使う
import { THREE, U, clamp } from './core.js';

export const TIMES = {
  dawn: { name: '朝霧', el: 9, az: 70, sunI: 5.2, exp: 1.15, cloud: .42, fog: .0052, fogK: .009, haze: 1.5, env: 1.0, night: 0 },
  day: { name: '昼', el: 47, az: 140, sunI: 9.5, exp: .86, cloud: .46, fog: .000036, fogK: .0007, haze: 1, env: 1.0, night: 0 },
  dusk: { name: '夕暮れ', el: 6.5, az: 250, sunI: 6.2, exp: 1.12, cloud: .5, fog: .00011, fogK: .0014, haze: 1.8, env: 1.0, night: 0 },
  night: { name: '夜', el: 38, az: 200, sunI: .42, exp: 2.0, cloud: .38, fog: .00022, fogK: .003, haze: 1, env: 1, night: 1 },
};
const FS = `
precision highp float;precision highp sampler2D;varying vec2 vUv;uniform vec3 uS;uniform float uCloud,uHaze,uNightK,uSeed,uOver;uniform sampler2D uN;
const float PI=3.14159265,Rg=6360e3,Ra=6420e3;
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
const mat3 RT=mat3(0.,.8,.6,-.8,.36,-.48,-.6,-.48,.64);float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n3(p);p=RT*p*2.05+17.1;a*=.5;}return s;}
float sph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;return h<0.?-1.:-b+sqrt(h);}
vec3 atm(vec3 rd,vec3 sd,out vec3 tr){
 vec3 o=vec3(0,Rg+900.,0);float t=sph(o,rd,Ra);float st=t/20.;vec3 bR=vec3(5.8e-6,13.5e-6,33.1e-6),bO=vec3(.65e-6,1.88e-6,.085e-6);float bM=9e-6*uHaze;
 float oR=0.,oM=0.;vec3 sR=vec3(0),sM=vec3(0);float mu=dot(rd,sd),g=.78;
 for(int i=0;i<20;i++){vec3 p=o+rd*(float(i)+.5)*st;float h=max(length(p)-Rg,0.),dR=exp(-h/8000.)*st,dM=exp(-h/1200.)*st;oR+=dR;oM+=dM;
  float tl=sph(p,sd,Ra),sl=tl/8.,lR=0.,lM=0.;for(int j=0;j<8;j++){float hl=max(length(p+sd*(float(j)+.5)*sl)-Rg,0.);lR+=exp(-hl/8000.)*sl;lM+=exp(-hl/1200.)*sl;}
  vec3 a=exp(-(bR*(oR+lR)+bO*(oR+lR)+bM*1.1*(oM+lM)));sR+=a*dR;sM+=a*dM;}
 tr=exp(-(bR*oR+bO*oR+bM*1.1*oM));
 return 22.*(sR*bR*3./(16.*PI)*(1.+mu*mu)+sM*bM*3./(8.*PI)*((1.-g*g)*(1.+mu*mu))/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5)));
}
float dens(vec3 p){float h=(p.y-1500.)/900.;if(h<0.||h>1.)return 0.;
 float base=fbm(vec3(p.xz*.00034,uSeed)+vec3(0,h*.35,0));float d=base-(1.-uCloud*.62)+.02;float shape=smoothstep(0.,.12,h)*smoothstep(1.,.35,h);
 d=d*shape*4.-(1.-fbm(p*.0031+uSeed))*.36*(1.-smoothstep(.1,.6,d*3.));return clamp(d,0.,1.);}
void main(){
 float th=(vUv.x-.5)*2.*PI,ph=(vUv.y-.5)*PI;vec3 rd=vec3(cos(ph)*cos(th),sin(ph),cos(ph)*sin(th));
 vec3 rs=rd;rs.y=max(rs.y,.004);rs=normalize(rs);vec3 tr,col=atm(rs,uS,tr);
 vec3 sunT;atm(vec3(uS.x,max(uS.y,.01),uS.z),uS,sunT);vec3 sun=sunT*22.;
 vec3 zen,dum;zen=atm(normalize(vec3(.1,1,.1)),uS,dum);
 {float lm=dot(col,vec3(.25,.6,.15));float day=smoothstep(.12,.45,uS.y);col=mix(col,lm*vec3(.80,1.,1.22),day*.62*pow(1.-rs.y,3.));}col+=zen*.35*(1.-rs.y);                       // 多重散乱の近似
 if(uNightK>.5){col=col*.0030+vec3(.0040,.0068,.0145)*(1.-.5*rs.y);sun*=.0030;zen=zen*.0022+vec3(.0025,.0042,.0095);
  col+=vec3(.030,.017,.007)*exp(-rs.y*9.);
  vec3 q=rd*260.;vec3 c=floor(q);float r=h31(c+3.);vec3 f=fract(q)-.5;float st=smoothstep(.985,1.,r)*smoothstep(.28,.02,length(f));col+=st*mix(vec3(.7,.8,1.2),vec3(1.2,.9,.7),h31(c))*.35*pow(h31(c+9.),2.)*smoothstep(.02,.25,rd.y);
  col+=vec3(.006,.007,.011)*smoothstep(.45,.75,fbm(rd*3.+5.))*smoothstep(.34,.0,abs(dot(rd,normalize(vec3(.6,.35,-.7)))));
  float m=dot(rd,uS);col+=vec3(1.,.97,.9)*2.6*smoothstep(.99990,.99994,m)*(.75+.5*fbm(rd*160.))+vec3(.6,.7,1.)*.022*pow(max(m,0.),260.)+vec3(.5,.6,1.)*.006*pow(max(m,0.),20.);}
 if(rd.y>.012){
  // 巻雲
  vec2 cp=rs.xz/(rs.y+.06);float ci=fbm(vec3(cp.x*.9+cp.y*.25,cp.y*3.2,uSeed*2.));ci=smoothstep(.48,.95,ci)*.34*smoothstep(.02,.2,rs.y);
  col=mix(col,sun*.075+zen*1.15,ci);
  float t0=1500./rs.y,t1=2400./rs.y,dt=(t1-t0)/28.;float T=1.;vec3 L=vec3(0);float mu=dot(rs,uS);
  float phs=mix((1.-.36)/pow(1.36-1.2*mu,1.5),(1.-.09)/pow(1.09+.6*mu,1.5),.45)/(4.*PI);float far=exp(-t0*t0/4.2e8);
  float jit=h31(vec3(gl_FragCoord.xy,1.));
  if(far>.02)for(int i=0;i<28;i++){vec3 p=rs*(t0+(float(i)+jit)*dt);float d=dens(p);if(d>.003){
    float od=0.;for(int j=1;j<=5;j++)od+=dens(p+uS*float(j*j)*22.)*float(2*j-1)*22.;
    float sh=exp(-od*.020)+.28*exp(-od*.004);float pw=1.-exp(-d*18.);float hh=(p.y-1500.)/900.;
    vec3 li=sun*sh*phs*1.9*mix(.55,1.,pw)+zen*(.55+.75*hh)*1.35+col*.08;float a=1.-exp(-d*dt*.028);L+=T*a*li;T*=1.-a;if(T<.02)break;}}
  float al=(1.-T)*far;col=mix(col,L/max(1.-T,1e-3),al);
 }
 float oc=uOver;if(oc>0.){float n=fbm(vec3(rs.xz/(rs.y+.25)*1.3,uSeed));vec3 g=(zen*.8+sun*.035)*(.62+.75*n)*(.7+.5*rs.y);g=vec3(dot(g,vec3(.3,.5,.2)))*vec3(.93,1.,1.08);col=mix(col,g,oc);}
 if(rd.y<0.){vec3 g=mix(col,dot(col,vec3(.33))*vec3(.30,.33,.22)+sun*.012,smoothstep(0.,-.12,rd.y));col=g*mix(1.,.55,smoothstep(0.,-.9,rd.y));}
 gl_FragColor=vec4(min(col,vec3(60.)),1.);
}`;
const QV = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';

export class Sky {
  constructor(renderer, scene) {
    this.r = renderer; this.scene = scene; this.rt = null;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: QV, fragmentShader: FS, depthTest: false, depthWrite: false,
      uniforms: { uS: { value: new THREE.Vector3() }, uCloud: { value: .5 }, uHaze: { value: 1 }, uNightK: { value: 0 }, uSeed: { value: 3 }, uOver: { value: 0 }, uN: { value: null } } }));
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.quad.frustumCulled = false; this.cam = new THREE.Camera();
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: true, uniforms: { t: { value: null }, uSun: U.uSun, uD: { value: new THREE.Color() }, uFogC: U.uFogC, uFogS: U.uFogS, uH: { value: new THREE.Vector2() } },
      vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position*100.,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 d;uniform sampler2D t;uniform vec3 uSun,uD,uFogC,uFogS;uniform vec2 uH;void main(){vec3 n=normalize(d);vec2 u=vec2(atan(n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159265+.5);
       vec3 c=textureLod(t,u,0.).rgb;float m=dot(n,uSun);c+=uD*(smoothstep(.99990,.99996,m)*60.+pow(max(m,0.),900.)*.9);c=mix(c,mix(uFogC,uFogS,pow(max(m,0.),6.)),uH.x*exp(-max(n.y,0.)*uH.y));gl_FragColor=vec4(c,1.);}` }));
    this.dome.frustumCulled = false; this.dome.renderOrder = 1000; scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 1); scene.add(this.sun, this.sun.target);
    this.pm = new THREE.PMREMGenerator(renderer);
  }
  bake(key, wet, seed, size = 2048, look = {}) {
    const T = this.T = { ...TIMES[key] }, u = this.quad.material.uniforms, d = Math.PI / 180;
    const S = U.uSun.value.set(Math.cos(T.el * d) * Math.cos(T.az * d), Math.sin(T.el * d), Math.cos(T.el * d) * Math.sin(T.az * d)); this.dir = S.clone();
    if (this.rt) { this.rt.dispose(); this.env.dispose(); }
    this.rt = new THREE.WebGLRenderTarget(size, size / 2, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    u.uS.value.copy(S); u.uCloud.value = T.cloud + ((look.cloud ?? .46) - .44); u.uHaze.value = T.haze * (look.haze ?? 1); T.fog *= look.haze ?? 1; u.uNightK.value = T.night; u.uSeed.value = seed * 1.7; u.uOver.value = wet ? (T.night ? .8 : .93) : 0;
    const r = this.r, H = size / 2, N = 8; r.setRenderTarget(this.rt); this.rt.scissorTest = true;
    for (let i = 0; i < N; i++) { this.rt.scissor.set(0, i * H / N, size, H / N); r.setRenderTarget(this.rt); r.render(this.qs, this.cam); r.getContext().flush(); }
    this.rt.scissorTest = false; this.rt.scissor.set(0, 0, size, H); r.setRenderTarget(null);
    this.rt.texture.mapping = THREE.EquirectangularReflectionMapping; this.dome.material.uniforms.t.value = this.rt.texture;
    this.env = this.pm.fromEquirectangular(this.rt.texture); this.scene.environment = this.env.texture; 
    // 霧の色は空から読む
    const px = new Uint16Array(4), rd = (az, el) => { const x = ((az * d) / (2 * Math.PI) + .5) % 1, y = el / 180 + .5; r.readRenderTargetPixels(this.rt, clamp(x * size | 0, 0, size - 1), y * H | 0, 1, 1, px); return new THREE.Color(...[0, 1, 2].map(i => THREE.DataUtils.fromHalfFloat(px[i]))); };
    // 天空光の照度を測り, 太陽との比が自然になるよう環境光を正規化
    const E = new THREE.Color(0, 0, 0); let ew = 0; for (const e of [6, 18, 32, 48, 66, 84]) for (let a = 0; a < 360; a += 30) { const w = Math.cos(e * d) * Math.sin(e * d) + .05; const q = rd(a, e); E.r += Math.min(q.r, 4) * w; E.g += Math.min(q.g, 4) * w; E.b += Math.min(q.b, 4) * w; ew += w; } E.multiplyScalar(Math.PI / ew);
    const want = T.night ? (wet ? .46 : .36) : wet ? { dawn: 3.4, day: 4.6, dusk: 3.0 }[key] : { dawn: 3.6, day: 2.7, dusk: 3.2 }[key], ek = clamp(want / Math.max(.001, E.g), .3, 9); this.scene.environmentIntensity = ek; U.uAmbU.value.copy(E).multiplyScalar(ek * 1.05); U.uAmbD.value.copy(E).multiplyScalar(ek * .34).multiply(new THREE.Color(1.05, 1, .72)); this.ek = ek;
    const avg = (c0, da) => { const c = new THREE.Color(0, 0, 0); let n = 0; for (const a of da) for (const e of [1.5, 5]) { c.add(rd((T.az + a + 360) % 360, e)); n++; } return c.multiplyScalar(1 / n); };
    U.uFogC.value.copy(avg(0, [60, 100, 150, 200, 260, 300])); U.uFogS.value.copy(avg(0, [-8, 8, 0])); if (key === 'dawn') { const l = U.uFogC.value, m = (l.r + l.g + l.b) / 3; l.setRGB(m * 1.08, m * 1.02, m * .98); }
    const wf = wet ? 6 : 1; U.uFog.value.set(T.fog * wf, 0, T.fogK, 1);
    const warm = clamp(1 - (T.el - 4) / 26, 0, 1), sc = T.night ? new THREE.Color(.62, .75, 1) : new THREE.Color(1, .95 - .42 * warm, .88 - .70 * warm);
    this.sun.color.copy(sc); this.sun.intensity = T.sunI * (wet ? .10 : 1); U.uSunC.value.copy(sc).multiplyScalar(this.sun.intensity);
    this.dome.material.uniforms.uD.value.copy(sc).multiplyScalar(T.night || wet ? 0 : 1); U.uNight.value = T.night; U.uWet.value = wet ? 1 : 0;
    this.dome.material.uniforms.uH.value.set(...(wet ? [.95, 5] : key === 'dawn' ? [1, 9] : [.55, 22])); this.exposure = T.exp * (wet ? (T.night ? 1.2 : 1.45) : 1);
  }
  shadows(on, size, half) {
    const s = this.sun; s.castShadow = on; this.half = half; if (!on) return;
    s.shadow.mapSize.set(size, size); const c = s.shadow.camera; c.left = c.bottom = -half; c.right = c.top = half; c.near = 1; c.far = 700; c.updateProjectionMatrix();
    s.shadow.bias = -.0006; s.shadow.normalBias = .06; s.shadow.radius = 2.2; if (s.shadow.map) { s.shadow.map.dispose(); s.shadow.map = null; }
  }
  follow(x, y, z) {   // 影カメラをテクセル単位で追従
    const s = this.sun, t = 2 * this.half / s.shadow.mapSize.x || 1, D = this.dir;
    const r = new THREE.Vector3(-D.z, 0, D.x).normalize(), u = new THREE.Vector3().crossVectors(D, r), p = new THREE.Vector3(x, y, z), a = Math.round(p.dot(r) / t) * t, b = Math.round(p.dot(u) / t) * t, c = p.dot(D);
    p.set(0, 0, 0).addScaledVector(r, a).addScaledVector(u, b).addScaledVector(D, c); s.target.position.copy(p); s.position.copy(p).addScaledVector(D, 350); s.target.updateMatrixWorld(); s.updateMatrixWorld();
  }
}
