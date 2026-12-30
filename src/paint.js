// Paint in flight, on the scenery, and in the air as droplets.
import * as THREE from 'three';
import { max, min, exp, PI } from './util.js';
import { scene } from './sky.js';
import { splatTex, dripTex } from './textures.js';
import { uH } from './flecks.js';

const O = new THREE.Object3D(), C = new THREE.Color(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), S = new THREE.Vector3();
const N = 420;
const layer = (map) => {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, roughness: 0.2, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.DoubleSide, envMapIntensity: 0.9 }), N);
  m.setColorAt(0, C.set('#fff')); m.count = 0; m.frustumCulled = false; m.receiveShadow = true; m.userData.n = 0;
  scene.add(m); return m;
};
const flat = layer(splatTex), drips = layer(dripTex);
export function stain(at, n, color, size) {
  const side = Math.abs(n[1]) < 0.6, m = side ? drips : flat, i = m.userData.n++ % N;
  Z.set(...n).normalize();
  if (side) Y.set(0, 1, 0); else Y.set(Math.random() - 0.5, 0, Math.random() - 0.5);
  Y.addScaledVector(Z, -Y.dot(Z)).normalize(); X.crossVectors(Y, Z);
  M.makeBasis(X, Y, Z); M.scale(S.set(size, size, 1)); M.setPosition(at[0] + n[0] * 0.012, at[1] + n[1] * 0.012 - (side ? size * 0.14 : 0), at[2] + n[2] * 0.012);
  m.setMatrixAt(i, M); m.setColorAt(i, C.set(color));
  m.count = min(N, m.userData.n); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
}
export function clearPaint() { for (const m of [flat, drips]) { m.count = 0; m.userData.n = 0; } parts.forEach((p) => (p.l = 0)); }

/* shots */
const B = 180, balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.15, emissive: 0xffffff, emissiveIntensity: 0.0 }), B);
balls.material.onBeforeCompile = ((f) => function (s) { f.call(this, s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vColor.rgb*.9;'); })(THREE.Material.prototype.onBeforeCompile);
balls.setColorAt(0, C); balls.frustumCulled = false; balls.count = 0; scene.add(balls);
export function drawShots(shots, lag) {
  const n = min(B, shots.length);
  for (let i = 0; i < n; i++) {
    const q = shots[i];
    O.position.set(q.x - q.vx * lag, q.y - q.vy * lag, q.z - q.vz * lag);
    O.lookAt(O.position.x + q.vx, O.position.y + q.vy, O.position.z + q.vz);
    q.balloon ? O.scale.set(0.13, 0.13, 0.16) : q.k === 'sniper' ? O.scale.set(0.03, 0.03, 1.1) : q.k === 'shotgun' ? O.scale.set(0.022, 0.022, 0.13) : O.scale.set(0.027, 0.027, 0.36);
    O.updateMatrix(); balls.setMatrixAt(i, O.matrix); balls.setColorAt(i, C.set(q.color));
  }
  balls.count = n; balls.instanceMatrix.needsUpdate = true; balls.instanceColor.needsUpdate = true;
}

/* droplets, dust and flames */
const PN = 420, pp = new Float32Array(PN * 3), pc = new Float32Array(PN * 4), ps = new Float32Array(PN), parts = Array.from({ length: PN }, () => ({ l: 0, m: 1, k: [0, 0, 0] }));
let pi = 0;
const pg = new THREE.BufferGeometry();
pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('aC', new THREE.BufferAttribute(pc, 4)); pg.setAttribute('aS', new THREE.BufferAttribute(ps, 1));
const pts = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH },
  vertexShader: 'attribute vec4 aC;attribute float aS;varying vec4 c;uniform float uH;void main(){c=aC;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(aS*uH/-p.z,uH*.3);}',
  fragmentShader: 'varying vec4 c;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c.rgb,c.a*(c.a>1.?smoothstep(1.,.75,r)/c.a:pow(max(1.-r,0.),1.4)));}' }));
pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
const r = Math.random;
export const puff = (x, y, z, a, b, c, s, l, k, o, g) => Object.assign(parts[(pi = (pi + 1) % PN)], { x, y, z, a, b, c, s, l, m: l, k, o, g });
export function spray(at, n, color, count, force) {
  C.set(color); const k = [C.r * 1.25, C.g * 1.25, C.b * 1.25];
  for (let i = 0; i < count; i++) puff(at[0], at[1], at[2], (n[0] + (r() - 0.5) * 1.7) * force * r(), (n[1] + (r() - 0.3) * 1.5) * force * r(), (n[2] + (r() - 0.5) * 1.7) * force * r(), 0.03 + r() * 0.06, 0.35 + r() * 0.4, k, 1.5, 9);
  for (let i = 0; i < 3; i++) puff(at[0], at[1], at[2], n[0] + (r() - 0.5), n[1] + (r() - 0.5), n[2] + (r() - 0.5), 0.22, 0.4, k, 0.35, 0);
}
export const dust = (p, k) => { for (let i = 0; i < 2; i++) puff(p.x + (r() - 0.5) * 0.3, p.y + 0.06, p.z + (r() - 0.5) * 0.3, (r() - 0.5) * 0.7, 0.25 + r() * 0.5, (r() - 0.5) * 0.7, 0.16 + r() * 0.16, 0.5 + r() * 0.4, [0.62, 0.47, 0.34], 0.13 * k, 0); };
export function tickParticles(dt, fire) {
  if (r() < dt * 34) puff(fire[0] + (r() - 0.5) * 0.34, fire[1], fire[2] + (r() - 0.5) * 0.34, (r() - 0.5) * 0.35, 0.9 + r() * 1.1, (r() - 0.5) * 0.35, 0.18 + r() * 0.2, 0.4 + r() * 0.45, [5, 1.7, 0.35], 0.6, -0.4);
  if (r() < dt * 5) puff(fire[0], fire[1] + 0.3, fire[2], (r() - 0.5) * 0.9, 1.4 + r() * 1.4, (r() - 0.5) * 0.9, 0.025, 1.2 + r(), [7, 2.4, 0.5], 1.5, -0.3);
  if (r() < dt * 4) puff(fire[0], fire[1] + 1.1, fire[2], 0.25 + (r() - 0.5) * 0.2, 0.9, 0.1, 0.5, 2.6, [0.42, 0.38, 0.38], 0.12, -0.05);
  parts.forEach((p, i) => {
    if (p.l > 0) {
      p.l -= dt; p.b -= p.g * dt; const f = exp(-dt * (p.g ? 0.6 : 2)); p.a *= f; p.c *= f;
      p.x += p.a * dt; p.y += p.b * dt; p.z += p.c * dt;
      const q = max(p.l / p.m, 0);
      pp[i * 3] = p.x; pp[i * 3 + 1] = p.y; pp[i * 3 + 2] = p.z; pc[i * 4] = p.k[0]; pc[i * 4 + 1] = p.k[1]; pc[i * 4 + 2] = p.k[2]; pc[i * 4 + 3] = p.o > 1 ? 1.01 : p.o * q;
      ps[i] = p.o > 1 ? p.s * (0.4 + 0.6 * q) : p.s * (1 + (1 - q) * (p.g < 0 ? 0.3 : 2.4));
    } else { pc[i * 4 + 3] = 0; ps[i] = 0; }
  });
  for (const k in pg.attributes) pg.attributes[k].needsUpdate = true;
}
