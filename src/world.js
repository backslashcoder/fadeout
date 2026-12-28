// Turns the map data into the scenery you see.
import * as THREE from 'three';
import { sin, cos, PI, floor, min, max, hypot, sm, fbm, rng, abs, atan2 } from './util.js';
import { groundHeight, rockShape } from './map.js';
import { MAP_R } from './config.js';
import { scene, ATM, c3 } from './sky.js';
import * as T from './textures.js';
import { merge, paint, leafy, pineGeo, pineFar, broadGeo, bushGeo, grassGeo } from './plants.js';

const O = new THREE.Object3D(), col = (h, s, l) => new THREE.Color().setHSL(h, s, l);
export const uPeople = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 0)) }; // who is standing in the grass

/* ---------- ground and rock share one shader, lit and textured in world space ---------- */
const TU = { dA: { value: T.dirtA }, dN: { value: T.dirtN }, rA: { value: T.rockA }, rN: { value: T.rockN }, gA: { value: T.grasA }, gN: { value: T.grasN } };
function earth(kind) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.7 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, TU, ATM);
    s.vertexShader = `${kind === 'ground' ? 'attribute float aD;' : ''}varying float vD;varying vec3 vW,vWN;\n` + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      {vec4 q=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      q=instanceMatrix*q;
      #endif
      vW=(modelMatrix*q).xyz;vWN=normalize((vec4(transformedNormal,0.)*viewMatrix).xyz);vD=${kind === 'ground' ? 'aD' : '0.'};}`);
    s.fragmentShader = `uniform sampler2D dA,dN,rA,rN,gA,gN;varying float vD;varying vec3 vW,vWN;vec3 gW;float gR;\n` + s.fragmentShader
      .replace('#include <map_fragment>', `{
      vec3 wn=normalize(vWN);vec2 p=vW.xz;
      float mac=texture2D(gN,p*.0061).b*.5+texture2D(gN,p*.021).b*.5;
      vec3 w=pow(abs(wn),vec3(4.));w/=w.x+w.y+w.z;
      float sc=${kind === 'ground' ? '.09' : '.22'};
      vec2 px=vW.zy*sc,pz=vW.xy*sc,py=p*sc;
      vec3 rk=texture2D(rA,px).rgb*w.x+texture2D(rA,pz).rgb*w.z+texture2D(rA,py).rgb*w.y;
      rk*=.5+1.*(texture2D(rN,px*.21).b*w.x+texture2D(rN,pz*.21).b*w.z+texture2D(rN,py*.21).b*w.y);
      vec3 nx=texture2D(rN,px).xyz*2.-1.,nz=texture2D(rN,pz).xyz*2.-1.,ny=texture2D(rN,py).xyz*2.-1.;
      vec3 rn=vec3(0.,nx.y,nx.x)*w.x+vec3(nz.x,nz.y,0.)*w.z+vec3(ny.x,0.,ny.y)*w.y;
      vec3 g=texture2D(gA,p*.21).rgb*mix(vec3(.55,.82,.5),vec3(1.32,1.1,.6),smoothstep(.36,.62,mac))*.9;vec3 gn=texture2D(gN,p*.21).xyz*2.-1.;
      ${kind === 'ground' ? `
      vec4 d1=texture2D(dA,p*.23);vec3 dn=texture2D(dN,p*.23).xyz*2.-1.;float dh=texture2D(dN,p*.23).b;
      vec3 dt=mix(d1.rgb,texture2D(dA,p.yx*.071+.3).rgb,.38)*vec3(1.05,.96,.86);
      float far=smoothstep(90.,170.,length(p));
      float rs=smoothstep(.24,.46,1.-wn.y+(mac-.5)*.35);
      vec3 col=mix(g,rk,rs);vec3 pn=mix(vec3(gn.x,0.,gn.y)*.7,rn*.95,rs);
      col=mix(col,mix(vec3(.075,.085,.045),rk*.8,rs),far);
      float tr=smoothstep(.35,.65,vD+(mac-.5)*.9+(dh-.4)*.35)*(1.-rs);
      col=mix(col,dt,tr);pn=mix(pn,vec3(dn.x,0.,dn.y)*1.1,tr);gR=mix(.96,.84,tr);`
      : `
      rk*=vec3(1.02,1.,.97)*1.12;
      float ms=smoothstep(.5,.85,wn.y+(texture2D(gN,p*.16).b-.5)*1.1)*.85;
      vec3 col=mix(rk,g*vec3(.72,.85,.5),ms);vec3 pn=mix(rn*1.25,vec3(gn.x,0.,gn.y)*.8,ms);gR=mix(.82,.97,ms);`}
      diffuseColor.rgb=col;gW=normalize(wn+pn);}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
      .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gW,0.)).xyz);');
  };
  m.customProgramCacheKey = () => 'earth-' + kind;
  return m;
}

function ground(map) {
  const half = [];
  for (let x = 0; x < 72; x += 1) half.push(x);
  for (let x = 72, s = 1.4; x < 1500; x += s, s *= 1.13) half.push(x);
  const cs = [...half.slice(1).map((x) => -x).reverse(), ...half], K = cs.length;
  const P = new Float32Array(K * K * 3), D = new Float32Array(K * K), ix = [];
  const paths = map.tents.map((t) => [t.x + t.s * 2.6, t.z + t.c * 2.6]);
  for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
    const x = cs[i], z = cs[j], n = j * K + i, d = hypot(x, z);
    P[n * 3] = x; P[n * 3 + 1] = groundHeight(x, z); P[n * 3 + 2] = z;
    let k = 1 - sm(6, 12, d);
    if (d < 60) for (const [a, b] of paths) { // worn paths from the fire to every tent
      const l = a * a + b * b, t = max(0, min(1, (x * a + z * b) / l)), w = sin(t * 9 + a) * 0.9;
      k = max(k, 0.95 - hypot(x - a * t + (w * b) / hypot(a, b), z - b * t - (w * a) / hypot(a, b)) * 0.42);
    }
    for (const r of map.rocks) { const q = hypot(x - r.x, z - r.z); if (q < r.R + 1.6) k = max(k, 0.62 * (1 - sm(r.R * 0.8, r.R + 1.6, q))); }
    D[n] = k;
    if (i < K - 1 && j < K - 1) ix.push(n, n + K, n + 1, n + 1, n + K, n + K + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('aD', new THREE.BufferAttribute(D, 1));
  g.setIndex(ix);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, earth('ground'));
  m.receiveShadow = true; m.frustumCulled = false;
  return m;
}

function rockGeo(kind) {
  const g = new THREE.IcosahedronGeometry(1, 11), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), q = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3();
  const at = (d, o) => { o.copy(d).normalize(); return o.multiplyScalar(rockShape(kind, o.x, o.y, o.z)); };
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    t.set(abs(v.y) > 0.9 ? 1 : 0, abs(v.y) > 0.9 ? 0 : 1, 0).cross(v).normalize();
    const e = 0.03, u = v.clone().cross(t);
    at(v, q);
    at(a.copy(v).addScaledVector(t, e), a).sub(q);
    at(b.copy(v).addScaledVector(u, e), b).sub(q);
    a.cross(b).normalize(); if (a.dot(v) < 0) a.negate();
    p.setXYZ(i, q.x, q.y, q.z); n.setXYZ(i, a.x, a.y, a.z);
  }
  return g;
}

function scatter(group, geo, mat, list, { cell = 1e9, cast = true } = {}) {
  const by = {}, out = [];
  for (const i of list) (by[floor(i.x / cell) + '_' + floor(i.z / cell)] ??= []).push(i);
  for (const k in by) {
    const Q = by[k], m = new THREE.InstancedMesh(geo, mat, Q.length);
    Q.forEach((i, n) => {
      O.position.set(i.x, i.y, i.z); O.rotation.set(i.rx || 0, i.yaw || 0, i.rz || 0, 'YXZ');
      O.scale.set(i.sx || i.s, i.sy || i.s, i.sz || i.s); O.updateMatrix();
      m.setMatrixAt(n, O.matrix); if (i.c?.isColor) m.setColorAt(n, i.c);
    });
    m.castShadow = cast; m.receiveShadow = true; m.computeBoundingSphere();
    m.boundingSphere.radius += 1;
    group.add(m); out.push(m);
  }
  return out;
}

// blades lean away from anyone walking through
const bend = (mat, tall) => {
  const f = mat.onBeforeCompile;
  mat.onBeforeCompile = (s) => {
    f(s); s.uniforms.uPeople = uPeople;
    s.vertexShader = 'uniform vec4 uPeople[8];\n' + s.vertexShader.replace('#include <project_vertex>', `
      {${tall ? 'transformed*=smoothstep(.7,2.1,distance((instanceMatrix*vec4(transformed,1.)).xyz,cameraPosition));' : ''}vec4 wp=instanceMatrix*vec4(transformed,1.);float up=max(position.y,0.);
       for(int i=0;i<8;i++){vec3 d=wp.xyz-uPeople[i].xyz;if(abs(d.y)<2.){float l=length(d.xz)+.001;float k=smoothstep(${tall ? '1.15' : '.75'},.1,l)*up;transformed.xz+=(d.xz/l)*k*${tall ? '.55' : '.9'};transformed.y-=k*.35;}}}
      #include <project_vertex>`);
  };
  mat.customProgramCacheKey = () => 'bend' + tall;
  return mat;
};
const swayGrass = `{vec3 ip=vec3(instanceMatrix[3]);float w=sin(uT*1.7+ip.x*.3+ip.z*.22)+.5*sin(uT*3.7+ip.x*1.1);transformed.x+=w*.05*position.y;transformed.z+=w*.03*position.y;}`;

function tentGeo(t) {
  const P = [], U = [], w = t.hw, h = t.h, l = t.hl, N = 6;
  const quad = (f) => { for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) { const u = (i + a) / N, v = (j + b) / N, q = f(u, v); P.push(...q); U.push(q[3] ?? u, q[4] ?? v); } };
  const sag = (u, v) => 0.09 * sin(u * PI) * sin(v * PI);
  for (const s of [-1, 1]) quad((u, v) => [s * (w * (1 - v) - sag(u, v)), h * v - sag(u, v) * 0.5 - (v < 0.02 ? 0.1 : 0), (u * 2 - 1) * l * (1 + 0.03 * v)]);
  quad((u, v) => [(u * 2 - 1) * w * (1 - v), h * v - (v < 0.02 ? 0.1 : 0), -l + 0.03]);
  // door flaps, tied back
  for (const s of [-1, 1]) quad((u, v) => [s * (w * (1 - v) - u * 0.42 * (1 - v)), h * v * 0.98, l + 0.02 + sin(u * PI) * 0.22 * (1 - v)]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.computeVertexNormals();
  return g;
}

export function buildWorld(map) {
  const W = new THREE.Group(), R = rng(77);
  scene.add(W);
  W.add(ground(map));

  /* rocks */
  const rock = earth('rock');
  for (let k = 0; k < 5; k++) { const L = map.rocks.filter((r) => r.kind === k); if (L.length) scatter(W, rockGeo(k), rock, L); }
  const pebbles = [];
  for (let i = 0; i < 420; i++) {
    const big = map.rocks[floor(R() * map.rocks.length)], a = R() * 6.28, d = big.R * (0.75 + R() * 0.8), x = big.x + cos(a) * d, z = big.z + sin(a) * d, s = 0.05 + R() * R() * 0.2;
    pebbles.push({ x, z, y: groundHeight(x, z) + s * 0.2, sx: s * 1.4, sy: s * 0.8, sz: s, yaw: R() * 6 });
  }
  scatter(W, (() => { const g = new THREE.IcosahedronGeometry(1, 2); return g; })(), rock, pebbles, { cast: false });

  /* trees */
  const bark = new THREE.MeshStandardMaterial({ map: T.barkA, normalMap: T.barkN, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.95, envMapIntensity: 0.5 });
  const trunk = (r, h, flare) => {
    const g = new THREE.CylinderGeometry(0.02, r, h, 12, 9, true), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + h / 2, t = y / h, a = atan2(p.getZ(i), p.getX(i)), root = Math.exp(-max(0, y - 0.55) * 3.2) * flare;
      const rr = r * (1 - t * 0.85) * (1 + root * (0.55 + 0.45 * sin(a * 5 + 1)));
      p.setXYZ(i, cos(a) * rr, y - 0.6, sin(a) * rr); uv.setXY(i, uv.getX(i) * 3, y * 0.13);
    }
    g.computeVertexNormals();
    return g;
  };
  const pines = map.trees.filter((t) => t.pine), broad = map.trees.filter((t) => !t.pine);
  const needles = leafy({ map: T.pineTex, alphaTest: 0.42 }, 'max(position.y-2.,0.)*.0075', 2.6), leaves = leafy({ map: T.leafTex, alphaTest: 0.45 }, 'max(position.y-2.,0.)*.012', 3.2);
  scatter(W, trunk(0.35, 12.3, 0.9), bark, pines.map((t) => ({ ...t, c: null })), { cell: 40 });
  scatter(W, pineGeo, needles, pines.map((t) => ({ ...t, c: col(0.2 + t.hue * 0.09, 0.32, 0.5) })), { cell: 40 });
  scatter(W, trunk(0.36, 7.2, 0.9), bark, broad.map((t) => ({ ...t, c: null })), { cell: 40 });
  scatter(W, broadGeo, leaves, broad.map((t) => ({ ...t, c: t.hue > 0.72 ? col(0.075 + t.hue * 0.03, 0.72, 0.52) : col(0.15 + t.hue * 0.12, 0.5, 0.5) })), { cell: 40 });
  // far forest on the valley sides: scenery only
  const back = [];
  for (let i = 0; i < 2600 && back.length < 620; i++) {
    const a = R() * 6.283, d = MAP_R + 28 + R() * R() * 170, x = cos(a) * d, z = sin(a) * d;
    if (fbm(x * 0.02 + 4, z * 0.02, 2) > 0.42) back.push({ x, z, y: groundHeight(x, z) - 3, s: 1.1 + R() * 0.8, yaw: R() * 6, c: col(0.21 + R() * 0.07, 0.3, 0.42) });
  }
  scatter(W, pineFar, needles, back, { cell: 90, cast: false });

  /* bushes you can crouch in */
  const bushMat = bend(leafy({ map: T.leafTex, alphaTest: 0.45 }, 'position.y*.03', 2.4), true);
  scatter(W, bushGeo, bushMat, map.bushes.flatMap((b) => [0, 1, 2].map((k) => ({ x: b.x + cos(b.yaw + k * 2.1) * 0.3 * b.s, z: b.z + sin(b.yaw + k * 2.1) * 0.3 * b.s, y: b.y - 0.1, s: b.s * (1.25 - k * 0.14), sy: b.s * 1.45, yaw: b.yaw + k * 2, c: col(0.19 + b.hue * 0.1, 0.46, 0.46) }))), { cell: 40 });

  /* grass: short tufts for looks, tall stands for cover (never thinned, so it is fair) */
  const tuftMat = bend(leafy({}, '0.', 1.6), false), tallMat = bend(leafy({}, '0.', 2.2), true);
  for (const m of [tuftMat, tallMat]) { const f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + swayGrass); }; }
  const tufts = [], tone = (x, z, k = 1) => { const m = fbm(x * 0.09, z * 0.09, 2); return new THREE.Color().setRGB((0.17 + m * 0.3) * k, (0.24 + m * 0.17) * k, 0.055 * k); };
  const bare = (x, z) => hypot(x, z) < 10.5 || map.inTent(x, z) || map.tents.some((t) => { const a = t.x + t.s * 2.6, b = t.z + t.c * 2.6, l = a * a + b * b, q = max(0, min(1, (x * a + z * b) / l)); return hypot(x - a * q, z - b * q) < 1.3; });
  for (let i = 0; i < 17000; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * (MAP_R + 6), x = cos(a) * d, z = sin(a) * d;
    if (R() > 0.35 + fbm(x * 0.12 + 3, z * 0.12, 2) || bare(x, z)) continue;
    tufts.push({ x, z, y: groundHeight(x, z) - 0.03, s: 0.7 + R() * 0.6, yaw: R() * 6, c: tone(x, z) });
  }
  const cells = scatter(W, grassGeo, tuftMat, tufts, { cell: 14, cast: false });
  const stand = [];
  for (const g of map.tall) for (let i = 0; i < g.r * g.r * 15; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * g.r, x = g.x + cos(a) * d, z = g.z + sin(a) * d, e = 1 - (d / g.r) ** 4 * 0.4;
    if (!map.rocks.some((r) => hypot(r.x - x, r.z - z) < r.R * 0.7)) stand.push({ x, z, y: groundHeight(x, z) - 0.05, sx: 1.0, sz: 1.0, sy: (2.3 + R() * 0.9) * e, yaw: R() * 6, c: new THREE.Color().setRGB(0.4 + R() * 0.12, 0.33 + R() * 0.07, 0.12) });
  }
  scatter(W, grassGeo, tallMat, stand, { cell: 14, cast: false });

  /* tents */
  const tones = ['#6f7550', '#a98a5c', '#6b7a86'];
  map.tents.forEach((t, i) => {
    const m = new THREE.Mesh(tentGeo(t), new THREE.MeshStandardMaterial({ map: T.clothA, normalMap: T.clothN, normalScale: new THREE.Vector2(0.4, 0.4), color: tones[t.tone], side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.6, emissive: new THREE.Color(tones[t.tone]).multiply(new THREE.Color(1, 0.55, 0.25)), emissiveIntensity: i % 2 ? 0.05 : 0.3 }));
    const G = new THREE.Group();
    m.castShadow = m.receiveShadow = true;
    const wood = [], c = (r, h, x, y, z, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(r, r, h, 6); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); wood.push(paint(g, r > 0.02 ? 0x7a5a3a : 0xc9bfa6)); };
    c(0.035, t.h + 0.25, 0, t.h / 2, t.hl + 0.03); c(0.035, t.h + 0.1, 0, t.h / 2, -t.hl + 0.08); c(0.03, t.hl * 2 + 0.2, 0, t.h - 0.02, 0, PI / 2);
    for (const s of [-1, 1]) { const L = hypot(t.h, 1.9); c(0.009, L, 0, t.h / 2, s * (t.hl + 0.95), s * -Math.atan(1.9 / t.h)); for (const e of [-1, 1]) c(0.03, 0.3, e * (t.hw + 0.05), 0.08, s * t.hl * 0.8, 0, e * 0.4); }
    const mat = new THREE.Mesh(paint(new THREE.BoxGeometry(t.hw * 1.5, 0.05, t.hl * 1.7), i % 2 ? 0x5a3b34 : 0x3c4a4a).translate(0, 0.02, 0), propMat);
    mat.receiveShadow = true;
    const w = new THREE.Mesh(merge(wood), propMat); w.castShadow = true;
    G.add(m, w, mat); G.position.set(t.x, t.y, t.z); G.rotation.y = t.yaw; W.add(G);
  });

  /* fallen trunks */
  for (const l of map.logs) {
    const g = new THREE.CylinderGeometry(l.r * 0.9, l.r, l.l * 2, 14, 6), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.07 * sin(p.getY(i) * 3 + i); p.setX(i, p.getX(i) * k); if (i < p.count - 34) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * l.l * 0.3); }
    g.rotateX(PI / 2); g.computeVertexNormals();
    const m = new THREE.Mesh(g, bark);
    m.position.set(l.x, l.y + l.r * 0.7, l.z); m.rotation.y = l.a; m.castShadow = m.receiveShadow = true;
    m.rotation.x = -Math.atan((groundHeight(l.x + l.s * l.l, l.z + l.c * l.l) - groundHeight(l.x - l.s * l.l, l.z - l.c * l.l)) / (2 * l.l)); m.rotation.order = 'YXZ';
    W.add(m);
  }

  /* camp fire */
  const fire = new THREE.PointLight(0xff8a3c, 30, 22, 1.9), fy = groundHeight(0, 0);
  fire.position.set(0, fy + 1, 0); W.add(fire);
  const ring = [];
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283; ring.push({ x: cos(a) * 0.72, z: sin(a) * 0.72, y: fy + 0.06, sx: 0.2, sy: 0.15, sz: 0.17, yaw: a }); }
  scatter(W, rockGeo(2), rock, ring);
  const sticks = [];
  for (let i = 0; i < 6; i++) { const g = new THREE.CylinderGeometry(0.045, 0.06, 0.95, 7); g.rotateZ(0.95); g.rotateY(i * 1.05); g.translate(cos(i * 1.05) * -0.2, 0.24, sin(i * 1.05) * 0.2); sticks.push(paint(g, i % 2 ? 0x2a1b12 : 0x4a3020)); }
  const pile = new THREE.Mesh(merge(sticks), propMat); pile.position.y = fy; pile.castShadow = true; W.add(pile);

  /* supply crates */
  const crates = map.crates.map((c) => {
    const G = new THREE.Group(), g = [], b = (w, h, d, x, y, z, k) => { const q = new THREE.BoxGeometry(w, h, d); q.translate(x, y, z); g.push(paint(q, k)); };
    b(0.62, 0.36, 0.42, 0, 0.2, 0, 0x6d5233);
    for (const y of [0.08, 0.2, 0.32]) for (const s of [-1, 1]) { b(0.64, 0.1, 0.02, 0, y, s * 0.215, 0x8a6a43); b(0.02, 0.1, 0.42, s * 0.315, y, 0, 0x7f613d); }
    for (const x of [-0.27, 0.27]) for (const s of [-1, 1]) b(0.06, 0.38, 0.03, x, 0.2, s * 0.235, 0x55402a);
    ['#ff2e8a', '#12c8e6', '#ffd21c', '#7be01f'].forEach((k, i) => { const q = new THREE.CylinderGeometry(0.058, 0.058, 0.24, 12); q.translate(-0.2 + i * 0.133, 0.46, (i % 2) * 0.1 - 0.05); g.push(paint(q, k)); const t = new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8); t.translate(-0.2 + i * 0.133, 0.6, (i % 2) * 0.1 - 0.05); g.push(paint(t, 0x1b1b1b)); });
    const m = new THREE.Mesh(merge(g), propMat); m.castShadow = m.receiveShadow = true;
    G.add(m); G.position.set(c.x, c.y, c.z); G.rotation.y = c.id * 1.7; W.add(G);
    return G;
  });

  /* the wall of fog at the edge of the circle */
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...ATM, n: { value: T.rockN }, uR: { value: 60 } },
    vertexShader: 'varying vec2 v;varying vec3 w;void main(){v=uv;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: 'uniform sampler2D n;uniform float uT,uR;varying vec2 v;varying vec3 w;void main(){float a=v.x*6.2832*uR/16.;float f=texture2D(n,vec2(a+uT*.012,w.y*.05-uT*.02)).b*texture2D(n,vec2(a*.37-uT*.009,w.y*.03+uT*.008)).b*2.1;float h=1.-v.y;float d=distance(w,cameraPosition);gl_FragColor=vec4(vec3(.62,.66,.73),clamp(f*h*h*.95+pow(h,9.)*.25,0.,.8)*smoothstep(.6,5.,d));}',
  }));
  wall.renderOrder = 3; wall.frustumCulled = false; W.add(wall);
  return { group: W, cells, crates, fire, fireAt: [0, fy + 0.25, 0], wall };
}
export const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, envMapIntensity: 0.6 });
