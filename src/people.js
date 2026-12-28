// Paintball players, built from shapes and posed by maths: feet find the ground, hands hold the marker.
import * as THREE from 'three';
import { sin, cos, PI, max, min, clamp, lerp, sm, sqrt, rng } from './util.js';
import { scene } from './sky.js';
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
part('gun', null, [[box(0.045, 0.075, 0.26, 0, 0, -0.02), GREY], [cyl(0.0125, 0.36, 0, 0.018, -0.32, PI / 2), DARK], [cyl(0.019, 0.1, 0, 0.018, -0.18, PI / 2), MID], [cyl(0.016, 0.05, 0, 0.018, -0.49, PI / 2), DARK],
  [box(0.032, 0.115, 0.045, 0, -0.085, 0.06, -0.25), DARK], [box(0.03, 0.09, 0.035, 0, -0.07, -0.13), DARK], [cyl(0.04, 0.2, 0, -0.045, 0.21, PI / 2 + 0.12), 0x3a3f45], [box(0.02, 0.02, 0.1, 0, 0.05, 0), DARK]],
  [ball(0.068, 0, 0.125, 0.0, 0.85, 0.78, 1.35), cyl(0.02, 0.06, 0, 0.062, 0)]);

const camo = new THREE.MeshStandardMaterial({ map: camoTex, normalMap: clothN, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.93, envMapIntensity: 0.6 });
const gear = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, envMapIntensity: 0.8 });
const lens = new THREE.MeshStandardMaterial({ color: 0x3a1c08, roughness: 0.07, metalness: 0.85, envMapIntensity: 1.7 });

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
    this.color = new THREE.Color(color);
    this.team = new THREE.MeshStandardMaterial({ color: this.color, roughness: 0.55, emissive: this.color, emissiveIntensity: 0.16, envMapIntensity: 0.7 });
    const P = (n) => {
      const g = new THREE.Group();
      for (const [k, m] of [['c', camo], ['g', n === 'lens' ? lens : gear], ['t', this.team]]) if (G[n][k]) { const q = new THREE.Mesh(G[n][k], m); q.castShadow = n !== 'lens'; q.receiveShadow = true; g.add(q); }
      this.root.add(g); return g;
    };
    this.pelvis = P('pelvis'); this.torso = P('torso'); this.head = P('head'); this.head.add(P('lens'));
    this.arms = [0, 1].map(() => [P('upper'), P('fore')]); this.legs = [0, 1].map(() => [P('thigh'), P('shin'), P('boot')]); this.gun = P('gun');
    this.marks = []; this.phase = R() * 6; this.kick = 0; this.fall = 0; this.move = V(); this.hop = 0; this.breath = R() * 6;
    scene.add(this.root);
  }
  mark(color, where) { // wet paint stuck to clothes
    const mat = new THREE.MeshStandardMaterial({ map: splatTex, color, alphaTest: 0.45, roughness: 0.22, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.22 });
    for (let i = 0; i < 6; i++) {
      const head = where === 'head' ? i < 3 : i === 5, o = head ? this.head : where === 'legs' && i < 3 ? this.legs[i % 2][0] : this.torso;
      const a = -PI / 2 + (R() - 0.5) * (i < 3 ? 1.6 : 6), s = 0.12 + R() * 0.17, m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), mat);
      const [rx, rz, y] = head ? [0.132, 0.142, 0.06 + R() * 0.14] : o === this.torso ? [0.215, 0.175, 0.04 + R() * 0.32] : [0.105, 0.105, 0.05 + R() * 0.3];
      m.position.set(cos(a) * rx, y, sin(a) * rz); m.lookAt(cos(a) * rx * 2, y, sin(a) * rz * 2); m.rotateZ(R() * 6);
      o.add(m); this.marks.push(m);
    }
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
    this.root.updateMatrixWorld(); // needed for the shoulders
    this.torso.updateMatrix();
    const at = (x, y, z) => V(x, y, z).applyMatrix4(this.torso.matrix);
    const neck = at(0, 0.5, 0);
    this.head.position.copy(neck); this.head.rotation.set(p.pitch * 0.75 - 0.04, 0, -p.lean * 0.16 - 0.1 * p.side * (1 - run));

    // marker held at the shoulder, lowered while sprinting or reloading
    const low = max(run * 0.75 * (p.input?.fire ? 0 : 1), p.reload > 0 ? 0.8 : 0), s = p.side;
    const g = V(neck.x + s * 0.13, neck.y - 0.045 - low * 0.2, neck.z - 0.27 + this.kick * 0.05).add(V(0, sin(p.pitch) * 0.24, (1 - cos(p.pitch)) * 0.15));
    if (p.reload > 0) g.y += sin(this.breath * 5) * 0.012;
    this.gun.position.copy(g); this.gun.rotation.order = 'YXZ'; this.gun.rotation.set(p.pitch - low * 0.55 + this.kick * 0.05, low * 0.65 * s, 0); this.gun.updateMatrix();
    const grips = [V(0, -0.1, 0.09).applyMatrix4(this.gun.matrix), V(0, -0.09, -0.13).applyMatrix4(this.gun.matrix)];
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
    this.team.emissiveIntensity = pr ? 0.5 + 0.45 * sin(this.breath * 9) : 0.16;
  }
  dispose() { scene.remove(this.root); this.team.dispose(); this.marks.forEach((m) => { m.geometry.dispose(); m.material.dispose(); }); }
}
