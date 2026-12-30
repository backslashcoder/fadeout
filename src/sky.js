// Sky, sunlight and haze, from Skidrush, plus the fog that drains colour outside the circle.
import * as THREE from 'three';
const SUN = new THREE.Vector3(0, 1, 0),
  uT = { value: 0 },
  c3 = () => ({ value: new THREE.Vector3() });
const ATM = { uT, uSun: { value: SUN }, uHA: c3(), uHB: c3(), uHG: c3(), uFD: { value: 1 }, uAmb: c3(), uFrost: { value: 0 }, uZone: { value: new THREE.Vector4(0, 0, 999, 0) } };
THREE.Material.prototype.onBeforeCompile = function (s) {
  Object.assign(s.uniforms, ATM);
};
const HAZE = `
uniform vec3 uSun,uHA,uHB,uHG;
vec3 haze(vec3 d){float s=max(dot(normalize(vec3(d.x,max(d.y,0.),d.z)),uSun),0.);
 return mix(uHA,uHB,pow(s,2.2)*.92+.06)+uHG*pow(s,14.)*.55;}`;
Object.assign(THREE.ShaderChunk, {
  fog_pars_vertex: '#ifdef USE_FOG\nvarying vec3 vFogP;\n#endif',
  fog_vertex: '#ifdef USE_FOG\nvFogP=mvPosition.xyz;\n#endif',
  fog_pars_fragment:
    '#ifdef USE_FOG\nvarying vec3 vFogP;uniform float uFD;uniform vec4 uZone;\n' +
    HAZE +
    `
 vec3 applyHaze(vec3 c,vec3 vp){vec3 w=vp*mat3(viewMatrix);float L=length(w);vec3 d=w/L;
  float b=.012,k=.0019*uFD*exp(-max(cameraPosition.y-10.,0.)*.006);
  float t=d.y*b*L;float f=k*L*(abs(t)>.001?(1.-exp(-t))/t:1.);
  vec3 p=cameraPosition+w;
  // mist lies in the hollows
  f+=(1.-exp(-L*.035))*.55*exp(-max(p.y+4.2,0.)*.62)*(.75+.25*sin(p.x*.11+uZone.w*.12)*sin(p.z*.09-uZone.w*.09));
  f=1.-exp(-min(f,2.6+uFD));c=mix(c,haze(d),f);
  // Fadeout: past the circle, colour drains away into pale fog
  float o=distance(p.xz,uZone.xy)-uZone.z;
  float wob=sin(p.x*.9+uZone.w)*.35+sin(p.z*1.1-uZone.w*.7)*.35;
  float g=smoothstep(-.4,5.,o+wob);float lum=dot(c,vec3(.3,.59,.11));
  c=mix(c,vec3(lum)*vec3(.92,.96,1.04),g*.96);
  c=mix(c,vec3(.50,.53,.58),g*(1.-exp(-L*.022))*.72);
  c+=vec3(.75,.8,.9)*smoothstep(.42,.0,abs(o+wob))*.5;
  return c;}
 #endif`,
  fog_fragment: '#ifdef USE_FOG\ngl_FragColor.rgb=applyHaze(gl_FragColor.rgb,vFogP);\n#endif',
});
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xffffff, 0.001);
const camera = new THREE.PerspectiveCamera(62, 1, 0.08, 2600);
const sun = new THREE.DirectionalLight(0xffffff, 5);
sun.castShadow = true;
scene.add(sun, sun.target);
/* Shadows come in two layers. The camp never moves, so its shadows are drawn once for the whole map.
   People get a small map of their own, drawn every frame, so no frame costs more than another. */
export const STILL = 1, MOVING = 2; // which layer a shadow caster belongs to
Object.assign(sun.shadow.camera, { left: -132, right: 132, top: 66, bottom: -50, near: 1, far: 420 });
sun.shadow.mapSize.set(4096, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.09; sun.shadow.autoUpdate = false; sun.shadow.camera.layers.set(STILL);
const sun2 = new THREE.DirectionalLight(0xffffff, 0);
sun2.castShadow = true; scene.add(sun2, sun2.target);
Object.assign(sun2.shadow.camera, { left: -26, right: 26, top: 13, bottom: -13, near: 1, far: 140 });
sun2.shadow.mapSize.set(1024, 512); sun2.shadow.bias = -0.0008; sun2.shadow.normalBias = 0.03; sun2.shadow.camera.layers.set(MOVING);
export function bakeShadows() { sun.target.position.set(0, 0, 0); sun.position.copy(SUN).multiplyScalar(200); sun.target.updateMatrixWorld(); sun.shadow.needsUpdate = true; }
export function aimShadows(x, z) { // whole-pixel steps, so edges never crawl
  const st = 0.4, X = Math.round(x / st) * st, Z = Math.round(z / st) * st;
  sun2.target.position.set(X, 0, Z); sun2.position.copy(SUN).multiplyScalar(70).add(sun2.target.position); sun2.target.updateMatrixWorld();
}
{ // one sun lights everything; both shadow layers darken it
  const C = THREE.ShaderChunk, a = C.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), end = '#pragma unroll_loop_end', b = C.lights_fragment_begin.indexOf(end, a) + end.length;
  if (a < 0) throw new Error('Three.js changed its light shader');
  const one = (i) => `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, a) + `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
    getDirectionalLightInfo( directionalLights[ 0 ], directLight );
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
    if ( receiveShadow ) { directLight.color *= ${one(0)}; directLight.color *= ${one(1)}; }
    #endif
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );` + C.lights_fragment_begin.slice(b);
}
const GN = `
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}`;
/* The sky is painted once per hill into a cube, then used as background, light source and water reflection. */
const skyRT = new THREE.WebGLCubeRenderTarget(1024, {
  type: THREE.HalfFloatType,
  generateMipmaps: true,
  minFilter: THREE.LinearMipmapLinearFilter,
});
const skyU = { zen: c3(), zenS: c3(), cd: c3(), cl: c3(), disc: c3(), cov: { value: 0.5 }, st: { value: 0 }, off: { value: 0 } };
const skyScene = new THREE.Scene(),
  skyCam = new THREE.CubeCamera(1, 100, skyRT);
let envRT = null, pm = null;
skyScene.add(
  new THREE.Mesh(
    new THREE.SphereGeometry(50, 64, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyU,
      vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec3 d;uniform vec3 zen,zenS,cd,cl,disc;uniform float cov,st,off;' +
        HAZE +
        GN +
        `
 void main(){vec3 v=normalize(d);float h=max(v.y,0.),s=max(dot(v,uSun),0.);
  vec3 c=mix(haze(v),mix(zen,zenS,pow(s,2.)),smoothstep(0.,.62,pow(h,.62)));
  c+=uHG*(pow(s,24.)*.5+pow(s,220.)*2.);
  if(st>.5){vec3 q=v*215.,i=floor(q);float r=h2(i.xy+i.z*7.31),r2=h2(i.yz+i.x*3.17);c+=vec3(.8,.9,1.)*step(.99,r)*smoothstep(.45,.05,length(fract(q)-.5))*(.25+r2*1.5)*smoothstep(.02,.3,h);
   float m=fb(v.xz*2.4+4.);c+=vec3(.05,.06,.10)*smoothstep(.45,.8,m)*exp(-pow((v.x*.8+v.z*.35-.1)*3.2,2.))*h;}
  if(st>1.5){vec2 q=v.xz/(h+.22);float w=fb(q*.55+3.)*2.2,au=0.;for(int i=0;i<3;i++){float fi=float(i);float g=fb(vec2(q.x*.75+w+fi*2.7,q.y*.32-fi*1.9));au+=pow(1.-min(abs(g*2.-1.)*3.4,1.),3.)*(1.-fi*.25);}
   au*=.45+1.1*fb(vec2(q.x*7.+w*3.,q.y*.6));vec3 ac=mix(vec3(.10,1.,.46),vec3(.20,.55,1.),smoothstep(.25,.6,h));ac=mix(ac,vec3(.38,.34,.85),smoothstep(.55,1.,h)*.6);c+=ac*au*.34*smoothstep(.05,.24,h);}
  vec2 p=v.xz/(h+.16)*1.15+off;p+=.5*vec2(fb(p*.9),fb(p*.9+7.));
  float f=fb(p*1.3+2.),g=fb((p+uSun.xz*.22)*1.3+2.);
  float a=smoothstep(cov,cov+.27,f)*smoothstep(.015,.16,h);
  float l=clamp((f-g)*4.+.45,0.,1.);
  vec3 k=mix(cd,cl,l*(.45+.55*s))+uHG*2.*pow(s,10.)*(1.-a)*1.2;
  c=mix(c,k,a*.9);
  float ds=st>.5?smoothstep(.9988,.99905,s)*(4.+3.*fb(v.xy*60.)):smoothstep(.99925,.9997,s)*26.;
  c+=disc*ds*(1.-a*.7);
  gl_FragColor=vec4(c,1.);}`,
    }),
  ),
);
function setSky(renderer, H) {
  pm ??= new THREE.PMREMGenerator(renderer);
  const k = H.sky,
    S3 = (u, a) => u.value.fromArray(a);
  SUN.fromArray(k.dir).normalize();
  S3(ATM.uHA, k.hA);
  S3(ATM.uHB, k.hB);
  S3(ATM.uHG, k.hG);
  S3(ATM.uAmb, k.amb);
  ATM.uFD.value = k.fd;
  ATM.uFrost.value = H.frost || 0;
  for (const n of ['zen', 'zenS', 'cd', 'cl', 'disc']) S3(skyU[n], k[n]);
  skyU.cov.value = k.cov;
  skyU.st.value = k.stars;
  skyU.off.value = H.seed * 0.37;
  skyCam.update(renderer, skyScene);
  scene.background = skyRT.texture;
  envRT?.dispose();
  envRT = pm.fromCubemap(skyRT.texture);
  scene.environment = envRT.texture;
  sun.color.setRGB(...k.sun);
  sun.intensity = k.int;
}

export const SUNSET = {
  seed: 11,
  sky: {
    dir: [0.62, 0.3, -0.72], sun: [1, 0.68, 0.4], int: 7.2,
    zen: [0.15, 0.25, 0.46], zenS: [0.5, 0.44, 0.46], hA: [0.44, 0.42, 0.52], hB: [1.35, 0.74, 0.38], hG: [0.85, 0.4, 0.13],
    cov: 0.47, cd: [0.42, 0.36, 0.45], cl: [1.75, 1.05, 0.66], disc: [1, 0.72, 0.42], stars: 0, fd: 1.15, amb: [0.5, 0.47, 0.52], ex: 0.8, tint: [1.02, 1, 0.98],
  },
};
export { SUN, ATM, HAZE, GN, scene, camera, sun, skyRT, setSky, uT, c3 };
