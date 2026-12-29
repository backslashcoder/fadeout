// Film finish: glow, sun rays and colour, from Skidrush. Resolution follows how fast the phone is running.
import * as THREE from 'three';
import { max, floor, min, sm } from './util.js';
import { stage } from './stage.js';
import { scene, camera, SUN, SUNSET } from './sky.js';
const tri = new THREE.Mesh(
  new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)),
);
tri.frustumCulled = false;
const fsS = new THREE.Scene(),
  fsC = new THREE.Camera();
fsS.add(tri);
const pass = (f, u) =>
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: u,
      vertexShader: 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'varying vec2 v;uniform sampler2D t;' + f,
    }),
  V2 = () => ({ value: new THREE.Vector2() });
const down = pass(
  'uniform vec2 px;uniform float th;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb;c=min(c/8.,vec3(12.));if(th>0.)c*=smoothstep(th,th+1.1,max(c.r,max(c.g,c.b)));gl_FragColor=vec4(c,1.);}',
  { t: { value: null }, px: V2(), th: { value: 0 } },
);
const upP = pass(
  'uniform vec2 px;void main(){vec3 c=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.7854;c+=texture2D(t,v+vec2(cos(a),sin(a))*px*1.6).rgb;}gl_FragColor=vec4(c/8.,1.);}',
  { t: { value: null }, px: V2() },
);
upP.blending = THREE.AdditiveBlending;
upP.transparent = true;
const rays = pass(
  'uniform vec2 s;uniform float k;void main(){vec3 c=vec3(0.);vec2 d=(s-v)/16.;vec2 p=v+d*fract(sin(dot(v,vec2(12.9898,78.233)))*43758.5);float w=1.;for(int i=0;i<16;i++){c+=min(texture2D(t,p).rgb,vec3(3.))*w;p+=d;w*=.95;}gl_FragColor=vec4(c/16.*k,1.);}',
  { t: { value: null }, s: V2(), k: { value: 0 } },
);
const fin = pass(
  `uniform sampler2D b,r;uniform float sp,tm,asp,ex,fl,gr;uniform vec3 tint;void main(){vec2 q=v-vec2(.5,.46);float e=dot(q*vec2(asp,1.),q*vec2(asp,1.));
 vec3 c=vec3(0.);float a=sp*smoothstep(.03,.55,e);
 if(a>.0005){float j=fract(sin(dot(v+tm,vec2(12.9898,78.233)))*43758.5);for(int i=0;i<10;i++)c+=texture2D(t,v-q*a*(float(i)+j)/10.).rgb;c/=10.;}else c=texture2D(t,v).rgb;
 c+=texture2D(b,v).rgb*.085+texture2D(r,v).rgb;c*=ex*tint*(1.+fl);
 c=mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.14-gr);
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
 c=pow(clamp(c,0.,1.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.28);c+=vec3(-.006,.0,.014)*(1.-c);
 c*=1.-.42*smoothstep(.25,1.15,e);c+=(fract(sin(dot(v*tm+tm,vec2(41.3,289.1)))*43758.5)-.5)*.018;gl_FragColor=vec4(c,1.);}`,
  {
    t: { value: null },
    b: { value: null },
    r: { value: null },
    sp: { value: 0 },
    tm: { value: 1 },
    asp: { value: 1 },
    ex: { value: 0.76 },
    fl: { value: 0 },
    tint: { value: new THREE.Vector3(1, 1, 1) }, gr: { value: 0 },
  },
);

let main, mips = [], rRT, scale = 1, avg = 16.7, calmFor = 0;
export const QUALITY = { High: { pr: 1.7, sh: 2048, s: 4 }, Medium: { pr: 1.3, sh: 2048, s: 2 }, Low: { pr: 1, sh: 1024, s: 0 } };
export const post = { q: 'High', grey: 0, flash: 0, get scale() { return scale; } };
export function resize(renderer) {
  const w = stage.w, h = stage.h, c = QUALITY[post.q], pr = min(devicePixelRatio || 1, c.pr) * scale;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  const W = max(2, floor(w * pr)), H = max(2, floor(h * pr));
  main?.dispose(); mips.forEach((m) => m.dispose()); rRT?.dispose();
  const o = { type: THREE.HalfFloatType, depthBuffer: false };
  main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: c.s });
  mips = [];
  for (let i = 1; i < 6; i++) mips.push(new THREE.WebGLRenderTarget(max(2, W >> i), max(2, H >> i), o));
  rRT = new THREE.WebGLRenderTarget(max(2, W >> 2), max(2, H >> 2), o);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  fin.uniforms.asp.value = w / h;
  return H;
}
// Lower the resolution a little when frames run long, and bring it back when there is room.
export function adapt(renderer, ms) {
  if (ms > 250) return;
  avg += (ms - avg) * 0.04;
  calmFor += ms;
  if (avg > 19.5 && scale > 0.5 && calmFor > 1200) { scale = max(0.5, scale * 0.88); calmFor = 0; avg = 17; return resize(renderer); }
  if (avg < 17.4 && scale < 1 && calmFor > 14000) { scale = min(1, scale * 1.08); calmFor = 0; return resize(renderer); }
}
const sp3 = new THREE.Vector3(), td = new THREE.Vector3();
export function draw(renderer, time) {
  const blit = (m, rt) => { tri.material = m; renderer.setRenderTarget(rt); renderer.render(fsS, fsC); };
  renderer.setRenderTarget(main);
  renderer.render(scene, camera);
  renderer.autoClear = false;
  let src = main;
  mips.forEach((m, i) => {
    down.uniforms.t.value = src.texture;
    down.uniforms.px.value.set(1 / src.width, 1 / src.height);
    down.uniforms.th.value = i ? 0 : 0.95;
    blit(down, m);
    src = m;
  });
  sp3.copy(SUN).multiplyScalar(1000).add(camera.position).project(camera);
  rays.uniforms.t.value = mips[2].texture;
  rays.uniforms.s.value.set(sp3.x * 0.5 + 0.5, sp3.y * 0.5 + 0.5);
  rays.uniforms.k.value = 0.3 * sm(0.25, 0.85, camera.getWorldDirection(td).dot(SUN));
  blit(rays, rRT);
  for (let i = mips.length - 1; i > 0; i--) {
    upP.uniforms.t.value = mips[i].texture;
    upP.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height);
    blit(upP, mips[i - 1]);
  }
  const U = fin.uniforms, S = SUNSET.sky;
  U.t.value = main.texture; U.b.value = mips[0].texture; U.r.value = rRT.texture;
  U.sp.value = 0; U.tm.value = (time % 7) + 1; U.ex.value = S.ex; U.tint.value.fromArray(S.tint); U.fl.value = post.flash; U.gr.value = post.grey;
  blit(fin, null);
  renderer.autoClear = true;
}
