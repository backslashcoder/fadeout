// Paintball players, built from shapes and posed by maths: feet find the ground, hands hold the marker.
import * as THREE from 'three';
import { sin, cos, PI, max, min, clamp, lerp, sm, sqrt, rng } from './util.js';
import { scene, MOVING } from './sky.js';
import { merge, paint } from './plants.js';
import { camoTex, splatTex, clothN } from './textures.js';
import { HIT } from './config.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), R = rng(5);
const tube = (pts, seg = 14, sx = 1, sz = 1) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(max(r, 0.0001), y)), seg); g.scale(sx, 1, sz); return g; };
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 16, 12); g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2), p = g.attributes.position; // softened corners
  for (let i = 0; i < p.count; i++) { const a = Math.abs(p.getX(i) / w) > 0.4, b = Math.abs(p.getY(i) / h) > 0.4, c = Math.abs(p.getZ(i) / d) > 0.4, k = a + b + c > 2 ? 0.86 : a + b + c > 1 ? 0.95 : 1; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  g.computeVertexNormals(); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
const cyl = (r, h, x, y, z, rx = 0, rz = 0, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, h, 14); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); return g; };
const DARK = 0x17181a, GREY = 0x2c2e31, MID = 0x46484a, TAN = 0x6f6248;

// lengths of the skeleton, in metres
const L = { thigh: 0.44, shin: 0.43, upper: 0.285, fore: 0.265 };
const G = {}; // geometry: c = camouflage cloth, g = gear, t = team colour
const part = (name, c, g, t) => { G[name] = { c: c && merge(c), g: g && merge(g.map(([q, k]) => paint(q, k))), t: t && merge(t) }; };
part('pelvis', [tube([[0.0, -0.12], [0.12, -0.11], [0.165, -0.02], [0.16, 0.1], [0.15, 0.14]], 18, 1, 0.76)], [[tube([[0.158, 0.06], [0.17, 0.07], [0.17, 0.115], [0.158, 0.125]], 18, 1, 0.78), DARK], [box(0.07, 0.13, 0.06, 0.16, 0.02, 0.02), GREY], [box(0.07, 0.13, 0.06, -0.16, 0.02, 0.02), GREY]]);
part('torso', [tube([[0.145, -0.06], [0.155, 0.05], [0.172, 0.2], [0.185, 0.32], [0.165, 0.41], [0.09, 0.47], [0.062, 0.5]], 20, 1.08, 0.74), ball(0.085, 0.185, 0.375, 0, 1, 1, 1), ball(0.085, -0.185, 0.375, 0, 1, 1, 1)],
  [[tube([[0.166, -0.01], [0.18, 0.02], [0.196, 0.18], [0.205, 0.3], [0.19, 0.38], [0.14, 0.44]], 20, 1.02, 0.8), GREY],
   [box(0.1, 0.13, 0.05, -0.075, 0.08, -0.165), DARK], [box(0.1, 0.13, 0.05, 0.075, 0.08, -0.165), DARK], [box(0.24, 0.03, 0.03, 0, 0.17, -0.165), MID],
   [cyl(0.045, 0.24, -0.06, 0.14, 0.19), MID], [cyl(0.045, 0.24, 0.06, 0.14, 0.19), MID], [box(0.045, 0.2, 0.03, -0.115, 0.36, -0.1, 0.5), DARK], [box(0.045, 0.2, 0.03, 0.115, 0.36, -0.1, 0.5), DARK]],
  [box(0.15, 0.075, 0.02, 0, 0.265, -0.166, 0.03), box(0.26, 0.1, 0.02, 0, 0.32, 0.158)]);
part('head', [ball(0.122, 0, 0.13, 0.012, 0.95, 1.08, 1.05)],
  [[ball(0.118, 0, 0.1, -0.022, 0.93, 1.0, 1.02), DARK], [box(0.13, 0.085, 0.09, 0, 0.035, -0.105, -0.2), GREY], [box(0.05, 0.035, 0.03, 0, 0.03, -0.155), DARK],
   [tube([[0.055, -0.08], [0.06, 0], [0.07, 0.04]], 12), DARK], [box(0.245, 0.03, 0.2, 0, 0.13, 0.0), DARK], ...[-1, 1].flatMap((s) => [0, 1, 2].map((i) => [box(0.02, 0.012, 0.05, s * 0.06, 0.02 + i * 0.024, -0.128, 0, s * 0.5), MID]))],
  [tube([[0.121, 0.205], [0.127, 0.21], [0.112, 0.24], [0.106, 0.24]], 20, 0.96, 1.07)]);
part('lens', null, [[(() => { const g = new THREE.SphereGeometry(0.124, 20, 8, PI + 0.55, PI - 1.1, 1.18, 0.5); g.scale(0.98, 1.05, 1.08); g.translate(0, 0.115, -0.014); return g; })(), 0xffffff]]);
part('upper', [tube([[0.0, -0.03], [0.062, -0.01], [0.072, 0.06], [0.064, 0.18], [0.05, L.upper], [0, L.upper + 0.03]])], [[tube([[0.052, L.upper - 0.05], [0.066, L.upper - 0.03], [0.066, L.upper + 0.02], [0.03, L.upper + 0.05]], 12), GREY]], [tube([[0.068, 0.085], [0.076, 0.09], [0.075, 0.155], [0.066, 0.16]], 16)]);
part('fore', [tube([[0.0, -0.03], [0.052, 0], [0.054, 0.06], [0.04, 0.19], [0.036, 0.2]])], [[tube([[0.038, 0.17], [0.046, 0.18], [0.04, L.fore - 0.03]], 12), DARK], [box(0.075, 0.1, 0.05, 0, L.fore + 0.02, 0), DARK], [box(0.07, 0.05, 0.055, 0, L.fore + 0.07, -0.02, 0.6), GREY]]);
part('thigh', [tube([[0.0, -0.05], [0.09, -0.02], [0.1, 0.08], [0.084, 0.26], [0.066, L.thigh], [0, L.thigh + 0.04]])], [[box(0.115, 0.15, 0.07, 0, L.thigh, -0.045), GREY], [box(0.09, 0.05, 0.03, 0, L.thigh, -0.085), DARK]]);
part('shin', [tube([[0.0, -0.04], [0.064, 0], [0.07, 0.1], [0.054, 0.28], [0.052, 0.33]])], [[tube([[0.052, 0.27], [0.066, 0.29], [0.06, L.shin - 0.02], [0.05, L.shin + 0.02]], 14), TAN]]);
part('boot', null, [[box(0.105, 0.1, 0.26, 0, 0.055, -0.055), TAN], [box(0.112, 0.035, 0.29, 0, 0.012, -0.06), DARK], [box(0.075, 0.05, 0.1, 0, 0.11, -0.03, 0.35), TAN]]);

/* the guns: each points along -z, with the trigger hand at the origin's rear. `fore` is where the other hand goes. */
const WOOD = 0x6b4527, OLIVE = 0x4b5138, SAND = 0x8a7a58;
const hop = (y, z, k) => [ball(0.068 * k, 0, y, z, 0.85, 0.78, 1.35), cyl(0.02 * k, 0.05, 0, y - 0.055 * k, z)];
const grip = (z = 0.06) => [box(0.032, 0.115, 0.045, 0, -0.085, z, -0.25), DARK];
const tube2 = (r, h, y, z, k) => [cyl(r, h, 0, y, z, PI / 2), k];
const scopeOn = (y, z, l, r) => [tube2(r, l, y, z, DARK), tube2(r * 1.35, l * 0.22, y, z - l * 0.46, DARK), tube2(r * 1.2, l * 0.16, y, z + l * 0.46, DARK), [box(0.014, 0.03, 0.03, 0, y - r - 0.01, z - l * 0.2), GREY], [box(0.014, 0.03, 0.03, 0, y - r - 0.01, z + l * 0.2), GREY], [cyl(r * 0.5, 0.02, 0, y + r, z), GREY]];
const MODELS = {
  pistol: { fore: [0.012, -0.1, 0.07], g: [[box(0.034, 0.046, 0.2, 0, 0.014, -0.05), MID], tube2(0.011, 0.06, 0.016, -0.17, DARK), [box(0.03, 0.03, 0.15, 0, -0.022, -0.03), DARK], grip(0.04), [box(0.012, 0.03, 0.05, 0, -0.045, -0.02), DARK]], t: [cyl(0.016, 0.1, 0, 0.052, -0.05, PI / 2), box(0.036, 0.02, 0.03, 0, 0.014, 0.03)] },
  smg: { fore: [0, -0.09, -0.12], g: [[box(0.05, 0.085, 0.25, 0, 0, -0.03), GREY], tube2(0.014, 0.12, 0.01, -0.21, DARK), tube2(0.024, 0.08, 0.01, -0.2, MID), grip(), [box(0.03, 0.09, 0.035, 0, -0.075, -0.12), DARK], tube2(0.026, 0.15, -0.02, 0.17, 0x3a3f45), [box(0.02, 0.05, 0.02, 0, -0.03, 0.26), DARK]], t: [...hop(0.11, -0.01, 0.85), box(0.053, 0.016, 0.12, 0, 0.02, -0.05)] },
  rifle: { fore: [0, -0.09, -0.15], g: [[box(0.045, 0.075, 0.26, 0, 0, -0.02), GREY], tube2(0.0125, 0.36, 0.018, -0.32, DARK), tube2(0.022, 0.18, 0.018, -0.22, OLIVE), tube2(0.016, 0.05, 0.018, -0.49, DARK), grip(), [box(0.03, 0.1, 0.045, 0, -0.08, -0.07, 0.2), DARK], tube2(0.04, 0.2, -0.045, 0.21, 0x3a3f45), [box(0.02, 0.03, 0.1, 0, 0.05, -0.04), DARK]], t: [...hop(0.125, 0.02, 1), cyl(0.024, 0.03, 0, 0.018, -0.33, PI / 2)] },
  shotgun: { fore: [0, -0.05, -0.27], g: [[box(0.05, 0.075, 0.22, 0, 0, 0), GREY], tube2(0.021, 0.5, 0.024, -0.34, DARK), tube2(0.016, 0.42, -0.02, -0.3, MID), [box(0.052, 0.05, 0.15, 0, -0.018, -0.29), WOOD], grip(), [box(0.04, 0.085, 0.24, 0, -0.045, 0.21, 0.16), WOOD], [box(0.042, 0.1, 0.02, 0, -0.065, 0.33, 0.16), DARK]], t: [cyl(0.026, 0.04, 0, 0.024, -0.55, PI / 2), box(0.054, 0.03, 0.1, 0, 0.012, 0.01)] },
  marksman: { fore: [0, -0.07, -0.18], g: [[box(0.044, 0.075, 0.3, 0, 0, -0.03), OLIVE], tube2(0.0125, 0.46, 0.016, -0.4, DARK), tube2(0.021, 0.2, 0.016, -0.26, OLIVE), tube2(0.018, 0.07, 0.016, -0.62, DARK), grip(), [box(0.032, 0.09, 0.05, 0, -0.075, -0.07), DARK], [box(0.034, 0.075, 0.2, 0, -0.03, 0.22), OLIVE], [box(0.036, 0.1, 0.02, 0, -0.035, 0.32), DARK], ...scopeOn(0.078, -0.02, 0.17, 0.018)], t: [cyl(0.024, 0.035, 0, 0.016, -0.4, PI / 2), box(0.047, 0.02, 0.09, 0, -0.005, 0.05)] },
  sniper: { fore: [0, -0.06, -0.22], g: [[box(0.046, 0.07, 0.36, 0, 0, -0.05), SAND], tube2(0.014, 0.66, 0.018, -0.54, DARK), tube2(0.022, 0.09, 0.018, -0.88, DARK), [box(0.04, 0.045, 0.26, 0, -0.012, -0.3), SAND], grip(), [box(0.034, 0.07, 0.055, 0, -0.065, -0.08), DARK], [box(0.038, 0.06, 0.24, 0, -0.012, 0.24), SAND], [box(0.036, 0.045, 0.14, 0, 0.035, 0.24), SAND], [box(0.04, 0.12, 0.022, 0, -0.025, 0.36), DARK], [cyl(0.008, 0.2, -0.02, -0.04, -0.38, PI / 2), DARK], [cyl(0.008, 0.2, 0.02, -0.04, -0.38, PI / 2), DARK], [box(0.05, 0.012, 0.012, 0.04, 0.01, 0.06), MID], ...scopeOn(0.09, -0.03, 0.27, 0.023)], t: [cyl(0.024, 0.05, 0, 0.018, -0.62, PI / 2), box(0.049, 0.02, 0.1, 0, 0.004, 0.1)] },
};
export const GUNGEO = Object.fromEntries(Object.entries(MODELS).map(([k, { g, t }]) => [k, merge([...g.map(([q, c]) => [paint(q, c), 1]), ...t.map((q) => [paint(q, 0xffffff), 2])].map(([q, kind]) => {
  q = q.index ? q.toNonIndexed() : q; q.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count).fill(kind), 1)); return q;
}))]));

/* A whole player is one model with a bone per part, so eight players cost eight draws, not two hundred.
   Each vertex knows what it is made of: 0 camouflage, 1 gear, 2 team colour, 3 goggle lens. */
const BONES = ['pelvis', 'torso', 'head', 'upper', 'fore', 'upper', 'fore', 'thigh', 'shin', 'boot', 'thigh', 'shin', 'boot', 'gun'];
const skin = (g, bone) => {
  g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, I = new Float32Array(n * 4), W = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { I[i * 4] = bone; W[i * 4] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); return g;
};
const BODYGEO = merge(BONES.slice(0, 13).flatMap((n, bone) => [[G[n].c, 0], [G[n].g, 1], [G[n].t, 2], ...(n === 'head' ? [[G.lens.g, 3]] : [])].filter(([g]) => g).map(([g, kind]) => {
  g = skin(kind === 1 ? g.clone() : paint(g.clone(), 0xffffff), bone);
  g.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(kind), 1)); return g;
})));
export const cloth = (team, glow) => {
  const m = new THREE.MeshStandardMaterial({ map: camoTex, normalMap: clothN, normalScale: new THREE.Vector2(0.6, 0.6), vertexColors: true, roughness: 0.9, envMapIntensity: 0.75 }), base = m.onBeforeCompile;
  m.onBeforeCompile = function (s) {
    base.call(this, s); Object.assign(s.uniforms, { uTeam: { value: team }, uGlow: glow });
    s.vertexShader = 'attribute float aK;varying float vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvK=aK;');
    s.fragmentShader = 'varying float vK;uniform vec3 uTeam;uniform float uGlow;\n' + s.fragmentShader
      .replace('#include <map_fragment>', 'if(vK<.5)diffuseColor.rgb*=texture2D(map,vMapUv).rgb;else if(vK>2.5)diffuseColor.rgb=vec3(.05,.016,.004);else if(vK>1.5)diffuseColor.rgb=uTeam;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vK<.5?.93:vK<1.5?.5:vK<2.5?.45:.06;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vK>2.5?.85:0.;')
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale*(1.-min(vK,1.));'))
      .replace('#include <emissivemap_fragment>', 'if(vK>1.5&&vK<2.5)totalEmissiveRadiance+=uTeam*uGlow;');
  };
  m.customProgramCacheKey = () => 'player'; return m;
};
const MARKS = 30, wet = new THREE.MeshStandardMaterial({ map: splatTex, vertexColors: true, alphaTest: 0.45, roughness: 0.2, side: THREE.DoubleSide });
{ const f = wet.onBeforeCompile; wet.onBeforeCompile = function (s) { f.call(this, s); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*.2;'); }; wet.customProgramCacheKey = () => 'wet'; }

// bend a two-bone limb: returns the middle joint; `to` is pulled in if it is out of reach
const mid = V(), dirv = V(), pol = V();
function joint(from, to, a, b, pole) {
  dirv.subVectors(to, from);
  const d = clamp(dirv.length(), 0.05, a + b - 0.004);
  dirv.normalize(); to.copy(from).addScaledVector(dirv, d);
  const k = (a * a - b * b + d * d) / (2 * d), h = sqrt(max(0, a * a - k * k));
  pol.copy(pole).addScaledVector(dirv, -pole.dot(dirv)).normalize();
  return mid.copy(from).addScaledVector(dirv, k).addScaledVector(pol, h).clone();
}
const M = new THREE.Matrix4(), X = V(), Y = V(), Z = V();
function lay(o, a, b, back) { // put a limb from a to b, its rear side towards `back`
  Y.subVectors(b, a).normalize(); X.crossVectors(Y, back).normalize(); Z.crossVectors(X, Y);
  o.position.copy(a); o.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}

export class Person {
  constructor(color) {
    this.root = new THREE.Group(); this.root.rotation.order = 'YXZ';
    this.color = new THREE.Color(color); this.glow = { value: 0.16 };
    const B = BONES.map(() => new THREE.Bone()); this.root.add(...B);
    this.pelvis = B[0]; this.torso = B[1]; this.head = B[2]; this.arms = [[B[3], B[4]], [B[5], B[6]]]; this.legs = [[B[7], B[8], B[9]], [B[10], B[11], B[12]]]; this.gun = B[13];
    const bones = new THREE.Skeleton(B, B.map(() => new THREE.Matrix4())), wear = (g, m) => { const q = new THREE.SkinnedMesh(g, m); q.bind(bones, new THREE.Matrix4()); q.frustumCulled = false; q.receiveShadow = true; this.root.add(q); return q; };
    this.body = wear(BODYGEO, cloth(this.color, this.glow)); this.body.castShadow = true; this.body.layers.enable(MOVING);
    this.arm = new THREE.Mesh(GUNGEO.pistol, this.body.material); this.arm.castShadow = this.arm.receiveShadow = true; this.arm.layers.enable(MOVING); this.arm.frustumCulled = false; this.gun.add(this.arm); this.holds = 'pistol'; this.raise = 0;
    // room for paint marks, filled in as hits land
    const g = new THREE.BufferGeometry(), n = MARKS * 6;
    for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['skinIndex', 4], ['skinWeight', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * w), w));
    g.setDrawRange(0, 0); this.paint = wear(g, wet); this.marks = 0;
    this.phase = R() * 6; this.kick = 0; this.fall = 0; this.move = V(); this.hop = 0; this.breath = R() * 6;
    scene.add(this.root);
  }
  mark(color, where) { // wet paint stuck to clothes
    const A = this.paint.geometry.attributes, c = new THREE.Color(color), o = new THREE.Object3D(), v = V();
    for (let i = 0; i < 6; i++) {
      const head = where === 'head' ? i < 3 : i === 5, leg = !head && where === 'legs' && i < 3, bone = head ? 2 : leg ? (i % 2 ? 10 : 7) : 1;
      const a = -PI / 2 + (R() - 0.5) * (i < 3 ? 1.6 : 6), s = 0.06 + R() * 0.085;
      const [rx, rz, y] = head ? [0.132, 0.142, 0.06 + R() * 0.14] : leg ? [0.105, 0.105, 0.05 + R() * 0.3] : [0.215, 0.175, 0.04 + R() * 0.32];
      o.position.set(cos(a) * rx, y, sin(a) * rz); o.lookAt(cos(a) * rx * 2, y, sin(a) * rz * 2); o.rotateZ(R() * 6); o.updateMatrix();
      const at = (this.marks++ % MARKS) * 6;
      [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([x, z], j) => {
        const k = at + j; v.set(x * s, z * s, 0).applyMatrix4(o.matrix); A.position.setXYZ(k, v.x, v.y, v.z); A.normal.setXYZ(k, cos(a), 0, sin(a)); A.uv.setXY(k, x * 0.5 + 0.5, z * 0.5 + 0.5);
        A.color.setXYZ(k, c.r, c.g, c.b); A.skinIndex.setXYZW(k, bone, 0, 0, 0); A.skinWeight.setXYZW(k, 1, 0, 0, 0);
      });
    }
    for (const k in A) A[k].needsUpdate = true;
    this.paint.geometry.setDrawRange(0, min(this.marks, MARKS) * 6);
  }
  // p: interpolated state from the match
  pose(p, dt, height) {
    const c = p.crouch, sp = p.speed || 0, yaw = p.yaw, cy = cos(yaw), sy = sin(yaw);
    this.breath += dt * (1.6 + sp * 0.3);
    // how we travel, relative to where we face
    const lx = p.vx * cy - p.vz * sy, lz = p.vx * sy + p.vz * cy;
    this.move.lerp(V(lx, 0, lz), min(1, dt * 10));
    const v = this.move.length(), run = sm(2.8, 5, v), go = sm(0.15, 1.2, v);
    this.phase += (dt * v * PI) / lerp(0.78, 1.5, run);
    this.hop += ((p.grounded ? 0 : 1) - this.hop) * min(1, dt * 12);
    this.kick *= Math.exp(-dt * 16);
    const down = p.state !== 'alive';
    this.fall += ((down ? 1 : 0) - this.fall) * min(1, dt * (down ? 7 : 20));

    const bob = Math.abs(sin(this.phase)) * (0.035 + run * 0.035) * go, hipY = lerp(0.93, 0.54, c) - run * 0.05 * (1 - c) - bob + sin(this.breath) * 0.004;
    const lean = p.lean * 0.42, fwd = lerp(0.05, 0.42, c) + run * 0.2 * clamp(-lz / 4, -0.6, 1);
    const hip = V(lean * 0.35, hipY, 0.03 + c * 0.1), side = p.lean * 0.3 + clamp(lx * 0.015, -0.08, 0.08);
    this.pelvis.position.copy(hip); this.pelvis.rotation.set(-fwd * 0.4, sin(this.phase) * 0.12 * go, -side * 0.5);
    this.torso.position.copy(hip).add(V(0, 0.09, -0.01));
    this.torso.rotation.set(-fwd + p.pitch * 0.25, -0.22 * p.side - sin(this.phase) * 0.07 * go, -side);
    this.torso.updateMatrix(); // needed for the shoulders
    const at = (x, y, z) => V(x, y, z).applyMatrix4(this.torso.matrix);
    const neck = at(0, 0.5, 0);
    this.head.position.copy(neck); this.head.rotation.set(p.pitch * 0.75 - 0.04, 0, -p.lean * 0.16 - 0.1 * p.side * (1 - run));

    const kind = p.guns[p.slot]?.k || 'pistol';
    if (kind !== this.holds) { this.holds = kind; this.arm.geometry = GUNGEO[kind]; this.fresh = 1; }
    this.fresh = max(0, (this.fresh || 0) - dt * 2.6); this.raise += ((p.scope ? 1 : 0) - this.raise) * min(1, dt * 12);
    // marker held at the shoulder, lowered while sprinting or reloading
    const low = max(run * 0.75 * (p.input?.fire ? 0 : 1), p.reload > 0 ? 0.8 : 0, this.fresh), s = p.side, up = this.raise * (1 - low);
    const g = V(neck.x + s * (0.13 - up * 0.075), neck.y - 0.045 + up * 0.05 - low * 0.2, neck.z - 0.27 + this.kick * 0.05).add(V(0, sin(p.pitch) * 0.24, (1 - cos(p.pitch)) * 0.15));
    if (p.reload > 0) g.y += sin(this.breath * 5) * 0.012;
    this.gun.position.copy(g); this.gun.rotation.order = 'YXZ'; this.gun.rotation.set(p.pitch - low * 0.55 + this.kick * 0.05, low * 0.65 * s, 0); this.gun.updateMatrix();
    const grips = [V(0, -0.1, 0.09).applyMatrix4(this.gun.matrix), V(...MODELS[kind].fore).applyMatrix4(this.gun.matrix)];
    [-1, 1].forEach((k, i) => { // left, right
      const sh = at(k * 0.195, 0.375, 0), to = grips[k === s ? 0 : 1], u = this.arms[i];
      to.addScaledVector(V().subVectors(to, sh).normalize(), -0.06);
      const e = joint(sh, to, L.upper, L.fore, V(k * 0.55, -1, 0.15));
      lay(u[0], sh, e, V(0, 0, 1)); lay(u[1], e, to, V(0, 0, 1));
    });

    // feet: planted, swinging, or tucked in the air
    const dir = v > 0.05 ? V(this.move.x / v, 0, this.move.z / v) : V(0, 0, -1), stride = lerp(0.3, 0.52, run) * go * (1 - c * 0.35);
    [-1, 1].forEach((k, i) => {
      const f = this.phase + (k > 0 ? PI : 0), sw = sin(f), lift = max(0, cos(f)) * lerp(0.1, 0.24, run) * go;
      const hx = hip.x + k * 0.095, foot = V(hip.x * 0.4 + k * lerp(0.13, 0.17, c), 0, 0.02 + (k > 0 ? 0.13 : -0.1) * (1 - go) * (1 + c * 0.9));
      foot.addScaledVector(dir, sw * stride);
      const wx = p.x + foot.x * cy + foot.z * sy, wz = p.z - foot.x * sy + foot.z * cy;
      foot.y = 0.09 + lift + this.hop * 0.2 + (p.grounded && !down ? clamp(height(wx, wz) - p.y, -0.3, 0.35) : 0);
      const h = V(hx, hip.y - 0.03, hip.z), q = this.legs[i], n = joint(h, foot, L.thigh, L.shin, V(k * (0.12 + c * 0.35), 0.1, -1));
      lay(q[0], h, n, V(0, 0, 1)); lay(q[1], n, foot, V(0, 0, 1));
      q[2].position.copy(foot).add(V(0, -0.09, 0)); q[2].rotation.set(-lift * 2.2 + (go * run * max(0, -sw) * 0.5), -k * 0.12, 0);
    });

    this.root.position.set(p.x, p.y + sin(this.fall * PI) * 0.1 + this.fall * 0.14, p.z);
    this.root.rotation.set(this.fall * 1.42, yaw, this.fall * 0.12);
    const pr = p.state === 'alive' && p.protect > 0 && p.protect < 50;
    this.glow.value = pr ? 0.5 + 0.45 * sin(this.breath * 9) : 0.16;
  }
  dispose() { scene.remove(this.root); this.body.material.dispose(); this.body.skeleton.dispose(); this.paint.geometry.dispose(); }
}
