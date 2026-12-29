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
// us: how much of the picture is in use, when the resolution has been lowered
const down = pass(
  'uniform vec2 px,us;uniform float th;void main(){vec2 q=min(v*us,us-px);vec3 c=texture2D(t,q).rgb*4.;c+=texture2D(t,q+px).rgb+texture2D(t,q-px).rgb+texture2D(t,q+vec2(px.x,-px.y)).rgb+texture2D(t,q+vec2(-px.x,px.y)).rgb;c=min(c/8.,vec3(12.));if(th>0.)c*=smoothstep(th,th+1.1,max(c.r,max(c.g,c.b)));gl_FragColor=vec4(c,1.);}',
  { t: { value: null }, px: V2(), us: { value: new THREE.Vector2(1, 1) }, th: { value: 0 } },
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
  `uniform sampler2D b,r;uniform float tm,asp,ex,fl,gr,sh;uniform vec2 us,px;uniform vec3 tint;void main(){vec2 u=min(v*us,us-px);vec2 q=v-vec2(.5,.46);float e=dot(q*vec2(asp,1.),q*vec2(asp,1.));
 vec3 c=texture2D(t,u).rgb;
 if(sh>0.){vec3 n=texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb;n*=.25;vec3 d=(c-n)*sh;c=max(c+clamp(d,-.35*c-.01,.35*c+.01),0.);} // crisp, even when scaled up
 c+=texture2D(b,v).rgb*.085+texture2D(r,v).rgb;c*=ex*tint*(1.+fl);
 c=mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.14-gr);
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
 c=pow(clamp(c,0.,1.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.22);c+=vec3(-.006,.0,.014)*(1.-c);
 c*=1.-.42*smoothstep(.25,1.15,e);c+=(fract(sin(dot(v*tm+tm,vec2(41.3,289.1)))*43758.5)-.5)*.018;gl_FragColor=vec4(c,1.);}`,
  {
    t: { value: null },
    b: { value: null },
    r: { value: null },
    us: { value: new THREE.Vector2(1, 1) }, px: V2(), sh: { value: 0.45 },
    tm: { value: 1 },
    asp: { value: 1 },
    ex: { value: 0.76 },
    fl: { value: 0 },
    tint: { value: new THREE.Vector3(1, 1, 1) }, gr: { value: 0 },
  },
);

let main, mips = [], rRT, scale = 1, fast, W = 2, H = 2;
export const QUALITY = { High: { pr: 1.75, s: 4, sharp: 0.45 }, Medium: { pr: 1.35, s: 2, sharp: 0.45 }, Low: { pr: 1, s: 0, sharp: 0 } };
export const post = { q: 'High', grey: 0, flash: 0, get scale() { return scale; }, get compact() { return !!fast; }, get height() { return H * scale; } };
// A compact colour format moves half the data. Not every phone can draw to it, so ask first.
function compact(renderer) {
  const gl = renderer.getContext(); if (!gl.getExtension('EXT_color_buffer_float')) return false;
  const t = gl.createTexture(), f = gl.createFramebuffer(), b0 = gl.getParameter(gl.FRAMEBUFFER_BINDING), t0 = gl.getParameter(gl.TEXTURE_BINDING_2D);
  gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R11F_G11F_B10F, 4, 4); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, b0); gl.bindTexture(gl.TEXTURE_2D, t0); gl.deleteFramebuffer(f); gl.deleteTexture(t); return ok;
}
export function resize(renderer) {
  const w = stage.w, h = stage.h, c = QUALITY[post.q], pr = min(devicePixelRatio || 1, c.pr);
  fast ??= compact(renderer);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  W = max(2, floor(w * pr)); H = max(2, floor(h * pr));
  main?.dispose(); mips.forEach((m) => m.dispose()); rRT?.dispose();
  const f = fast ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType }, o = { ...f, depthBuffer: false };
  main = new THREE.WebGLRenderTarget(W, H, { ...f, samples: c.s });
  mips = [];
  for (let i = 2; i < 6; i++) mips.push(new THREE.WebGLRenderTarget(max(2, W >> i), max(2, H >> i), o)); // glow starts at a quarter size
  rRT = new THREE.WebGLRenderTarget(max(2, W >> 3), max(2, H >> 3), o);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  fin.uniforms.asp.value = w / h; fin.uniforms.sh.value = c.sharp;
  setScale(scale);
  return H * scale;
}
// Lowering the resolution just draws into part of the picture, so it never causes a hitch itself.
function setScale(s) {
  scale = s; const w = max(2, floor(W * s)), h = max(2, floor(H * s));
  main.viewport.set(0, 0, w, h); main.scissor.set(0, 0, w, h); main.scissorTest = s < 1;
  fin.uniforms.us.value.set(w / W, h / H); fin.uniforms.px.value.set(1 / W, 1 / H);
}
let avg = 1, calm = 0, wait = 5000, raised = 1e9;
export const forceScale = setScale; // for tests
export function adapt(ms, want) { // want: how long a frame should take on this screen
  if (ms > want * 8) return;
  avg += (ms / want - avg) * 0.06; calm += ms; raised += ms;
  if (avg > 1.14 && calm > 450 && scale > 0.5) {
    if (raised < 4000) wait = min(wait * 2, 60000); // going up did not hold, so be slower to try again
    setScale(max(0.5, scale * 0.92)); calm = 0; avg = 1.04;
  } else if (avg < 1.04 && calm > wait && scale < 1) { setScale(min(1, scale * 1.05)); calm = 0; raised = 0; }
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
    down.uniforms.px.value.set((i ? 1 : 1.5) / src.width, (i ? 1 : 1.5) / src.height);
    down.uniforms.us.value.copy(i ? ONE : fin.uniforms.us.value);
    down.uniforms.th.value = i ? 0 : 0.95;
    blit(down, m);
    src = m;
  });
  sp3.copy(SUN).multiplyScalar(1000).add(camera.position).project(camera);
  const k = 0.3 * sm(0.25, 0.85, camera.getWorldDirection(td).dot(SUN));
  rays.uniforms.t.value = mips[1].texture;
  rays.uniforms.s.value.set(sp3.x * 0.5 + 0.5, sp3.y * 0.5 + 0.5);
  rays.uniforms.k.value = k;
  if (k > 0 || !dark) { blit(rays, rRT); dark = k <= 0; } // no sun in view: nothing to redo
  for (let i = mips.length - 1; i > 0; i--) {
    upP.uniforms.t.value = mips[i].texture;
    upP.uniforms.px.value.set(1 / mips[i].width, 1 / mips[i].height);
    blit(upP, mips[i - 1]);
  }
  const U = fin.uniforms, S = SUNSET.sky;
  U.t.value = main.texture; U.b.value = mips[0].texture; U.r.value = rRT.texture;
  U.tm.value = (time % 7) + 1; U.ex.value = S.ex; U.tint.value.fromArray(S.tint); U.fl.value = post.flash; U.gr.value = post.grey;
  blit(fin, null);
  renderer.autoClear = true;
}
const ONE = new THREE.Vector2(1, 1); let dark = false;
