// Turns the map data into the scenery you see.
import * as THREE from 'three';
import { sin, cos, PI, floor, min, max, hypot, sm, fbm, rng, abs, atan2 } from './util.js';
import { groundHeight, rockShape } from './map.js';
import { MAP_R } from './config.js';
import { scene, camera, ATM, STILL, MOVING } from './sky.js';
import { P } from './photos.js';
import * as T from './textures.js';
import { merge, paint, leafy, pineGeo, pineFar, broadGeo, bushGeo, grassGeo, fernGeo, flowerGeo } from './plants.js';

const O = new THREE.Object3D(), col = (h, s, l) => new THREE.Color().setHSL(h, s, l);
export const uPeople = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 0)) }; // who is standing in the grass

/* ---------- ground and rock share one shader, lit and textured in world space ---------- */
const TU = { dA: { value: T.dirtA }, dN: { value: T.dirtN }, rA: { value: T.rockA }, rN: { value: T.rockN }, gA: { value: T.grasA }, gN: { value: T.grasN }, pG: { value: P.grass }, pD: { value: P.dirt }, pN: { value: P.dirtN } };
function earth(kind) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.7 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, TU, ATM);
    s.vertexShader = `${kind === 'ground' ? 'attribute vec2 aD;' : ''}varying vec2 vD;varying vec3 vW,vWN;\n` + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      {vec4 q=vec4(transformed,1.);
      #ifdef USE_INSTANCING
      q=instanceMatrix*q;
      #endif
      vW=(modelMatrix*q).xyz;vWN=normalize((vec4(transformedNormal,0.)*viewMatrix).xyz);vD=${kind === 'ground' ? 'aD' : 'vec2(0.)'};}`);
    s.fragmentShader = `uniform sampler2D dA,dN,rA,rN,gA,gN,pG,pD,pN;varying vec2 vD;varying vec3 vW,vWN;vec3 gW;float gR;\n` + s.fragmentShader
      .replace('#include <map_fragment>', `{
      vec3 wn=normalize(vWN);vec2 p=vW.xz;
      float mac=texture2D(gN,p*.0061).b*.5+texture2D(gN,p*.021).b*.5;
${kind === 'ground' ? `
      // slopes are gentle here, so one flat projection of rock is enough
      vec3 rk=texture2D(rA,p*.09).rgb*(.5+texture2D(rN,p*.019).b);vec3 ny=texture2D(rN,p*.09).xyz*2.-1.;vec3 rn=vec3(ny.x,0.,ny.y);`
      : `
      vec3 w=pow(abs(wn),vec3(4.));w/=w.x+w.y+w.z;
      vec2 px=vW.zy*.22,pz=vW.xy*.22,py=p*.22;
      vec3 rk=texture2D(rA,px).rgb*w.x+texture2D(rA,pz).rgb*w.z+texture2D(rA,py).rgb*w.y;
      vec3 nx=texture2D(rN,px).xyz*2.-1.,nz=texture2D(rN,pz).xyz*2.-1.,ny=texture2D(rN,py).xyz*2.-1.;
      rk*=.72+.62*texture2D(rN,p*.05+vW.y*.05).b;
      vec3 rn=vec3(0.,nx.y,nx.x)*w.x+vec3(nz.x,nz.y,0.)*w.z+vec3(ny.x,0.,ny.y)*w.y;`}
      vec3 g=texture2D(pG,p*.31).rgb*1.35+texture2D(gA,p*.17).rgb*.3;g*=mix(vec3(.78,.92,.72),vec3(1.5,1.12,.72),smoothstep(.34,.64,mac));vec3 gn=texture2D(gN,p*.21).xyz*2.-1.;
      ${kind === 'ground' ? `
      vec3 dn=texture2D(pN,p*.4).xyz*2.-1.;float dh=texture2D(dN,p*.23).b;
      vec3 dt=mix(texture2D(pD,p*.4).rgb*1.9,texture2D(dA,p.yx*.071+.3).rgb,.42)*vec3(1.08,.98,.86);
      float far=smoothstep(90.,170.,length(p));
      float rs=smoothstep(.24,.46,1.-wn.y+(mac-.5)*.35);
      vec3 col=mix(g,rk,rs);vec3 pn=mix(vec3(gn.x,0.,gn.y)*.7,rn*.95,rs);
      col=mix(col,mix(vec3(.075,.085,.045),rk*.8,rs),far);
      float tr=smoothstep(.35,.65,vD.x+(mac-.5)*.9+(dh-.4)*.35)*(1.-rs);
      col=mix(col,dt,tr);pn=mix(pn,vec3(dn.x,0.,dn.y)*1.1,tr);gR=mix(.96,.84,tr);col*=1.-.62*vD.y;`
      : `
      rk=mix(vec3(dot(rk,vec3(.3,.59,.11))),rk,.4)*vec3(1.1,1.09,.98);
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
  const P = new Float32Array(K * K * 3), D = new Float32Array(K * K * 2), ix = [];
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
    let dark = 0; // soft shade and leaf litter around whatever stands here
    if (d < 84) {
      for (const r of map.rocks) { const q = hypot(x - r.x, z - r.z) - r.R * 0.72; if (q < 1.5) dark = max(dark, 0.8 * (1 - sm(-0.4, 1.5, q))); }
      for (const t of map.trees) { const q = abs(x - t.x) < 3 ? hypot(x - t.x, z - t.z) : 9; if (q < 2.6) { dark = max(dark, 0.62 * (1 - sm(0.2, 2.2, q))); k = max(k, 0.66 * (1 - sm(0.6, 2.6, q))); } }
      for (const t of map.bushes) { const q = hypot(x - t.x, z - t.z); if (q < 1.7) dark = max(dark, 0.6 * (1 - sm(0.3, 1.7, q))); }
      for (const t of map.tents) { const q = hypot(x - t.x, z - t.z); if (q < 3) dark = max(dark, 0.55 * (1 - sm(1.4, 3, q))); }
      for (const t of map.logs) { const e = max(-t.l, min(t.l, (x - t.x) * t.s + (z - t.z) * t.c)), q = hypot(x - t.x - t.s * e, z - t.z - t.c * e); if (q < 1.1) dark = max(dark, 0.6 * (1 - sm(0.2, 1.1, q))); }
    }
    D[n * 2] = k; D[n * 2 + 1] = dark;
    if (i < K - 1 && j < K - 1) ix.push(n, n + K, n + 1, n + 1, n + K, n + K + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('aD', new THREE.BufferAttribute(D, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, earth('ground'));
  m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 1; // after the solid things that hide most of it
  return m;
}

function rockGeo(kind, fine = 11) {
  const g = new THREE.IcosahedronGeometry(1, fine), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), q = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3();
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

function scatter(group, geo, mat, list, { cell = 1e9, cast = true, order = 0 } = {}) {
  const by = {}, out = [];
  for (const i of list) (by[floor(i.x / cell) + '_' + floor(i.z / cell)] ??= []).push(i);
  for (const k in by) {
    const Q = by[k], m = new THREE.InstancedMesh(geo, mat, Q.length);
    Q.forEach((i, n) => {
      O.position.set(i.x, i.y, i.z); O.rotation.set(i.rx || 0, i.yaw || 0, i.rz || 0, 'YXZ');
      O.scale.set(i.sx || i.s, i.sy || i.s, i.sz || i.s); O.updateMatrix();
      m.setMatrixAt(n, O.matrix); if (i.c?.isColor) m.setColorAt(n, i.c);
    });
    m.castShadow = cast; if (cast) m.layers.enable(STILL); m.receiveShadow = true; m.renderOrder = order; m.computeBoundingSphere();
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
      {${tall ? '' : 'transformed*=smoothstep(37.,29.,distance(vec3(instanceMatrix[3]),cameraPosition));'}${tall ? 'transformed*=smoothstep(.7,2.1,distance((instanceMatrix*vec4(transformed,1.)).xyz,cameraPosition));' : ''}vec4 wp=instanceMatrix*vec4(transformed,1.);float up=max(position.y,0.);
       for(int i=0;i<8;i++){vec3 d=wp.xyz-uPeople[i].xyz;if(abs(d.y)<2.){float l=length(d.xz)+.001;float k=smoothstep(${tall ? '1.15' : '.75'},.1,l)*up;transformed.xz+=(d.xz/l)*k*${tall ? '.55' : '.9'};transformed.y-=k*.35;}}}
      #include <project_vertex>`);
  };
  const key = mat.customProgramCacheKey; mat.customProgramCacheKey = () => key() + 'bend' + tall;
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
  for (let k = 0; k < 5; k++) { for (const [fine, big] of [[10, true], [5, false]]) { const L = map.rocks.filter((r) => r.kind === k && r.R > 2 === big); if (L.length) scatter(W, rockGeo(k, fine), rock, L, { cell: 48 }); } }
  const pebbles = [];
  for (let i = 0; i < 420; i++) {
    const big = map.rocks[floor(R() * map.rocks.length)], a = R() * 6.28, d = big.R * (0.75 + R() * 0.8), x = big.x + cos(a) * d, z = big.z + sin(a) * d, s = 0.05 + R() * R() * 0.2;
    pebbles.push({ x, z, y: groundHeight(x, z) + s * 0.2, sx: s * 1.4, sy: s * 0.8, sz: s, yaw: R() * 6 });
  }
  scatter(W, (() => { const g = new THREE.IcosahedronGeometry(1, 1); return g; })(), rock, pebbles, { cast: false, cell: 48 });

  /* trees */
  const wood = (map, normalMap, color) => new THREE.MeshStandardMaterial({ map, normalMap, color, normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.93, envMapIntensity: 0.55 });
  const barkPine = wood(P.barkPine, P.barkPineN, 0xd8cfc8), barkOak = wood(P.barkOak, P.barkOakN, 0xe6ded2);
  const trunk = (r, h, flare) => {
    const g = new THREE.CylinderGeometry(0.02, r, h, 12, 9, true), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + h / 2, t = y / h, a = atan2(p.getZ(i), p.getX(i)), root = Math.exp(-max(0, y - 0.55) * 3.2) * flare;
      const rr = r * (1 - t * 0.85) * (1 + root * (0.55 + 0.45 * sin(a * 5 + 1)));
      p.setXYZ(i, cos(a) * rr, y - 0.6, sin(a) * rr); uv.setXY(i, uv.getX(i) * 2, y * 0.42);
    }
    g.computeVertexNormals();
    return g;
  };
  const pines = map.trees.filter((t) => t.pine), broad = map.trees.filter((t) => !t.pine);
  // broad trees get real boughs reaching into the crown
  const boughs = (() => {
    const g = [trunk(0.36, 7.4, 0.9)];
    for (const [x, y, z] of [[1.5, 5.3, 0.5], [-1.3, 5.6, 0.8], [0.4, 5, -1.5], [-0.8, 4.6, -1], [0.7, 4.5, 1.5], [1, 6.7, -0.7]]) {
      const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, y - 1.9, 0), new THREE.Vector3(x * 0.45, y - 0.9, z * 0.45), new THREE.Vector3(x * 0.95, y, z * 0.95)), t = new THREE.TubeGeometry(c, 5, 0.085, 6), q = t.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < q.count; i++) { const k = floor(i / 7) / 5; c.getPoint(k, v); q.setXYZ(i, v.x + (q.getX(i) - v.x) * (1.25 - k), v.y + (q.getY(i) - v.y) * (1.25 - k), v.z + (q.getZ(i) - v.z) * (1.25 - k)); }
      g.push(t);
    }
    return merge(g);
  })();
  const leaf = (map, wind, glow) => leafy({ map, alphaTest: 0.4 }, wind, glow);
  const needles = leaf(P.pine, 'max(position.y-2.,0.)*.0075', 1.5), oak = leaf(P.oak, 'max(position.y-2.,0.)*.012', 1.7), aspen = leaf(P.aspen, 'max(position.y-2.,0.)*.013', 1.6);
  scatter(W, trunk(0.35, 12.3, 0.9), barkPine, pines.map((t) => ({ ...t, c: null })), { cell: 44 });
  const pineCells = scatter(W, pineGeo, needles, pines.map((t) => ({ ...t, c: col(0.24 + t.hue * 0.05, 0.2, 0.42 + t.hue * 0.1) })), { cell: 26, order: 2 });
  scatter(W, boughs, barkOak, broad.map((t) => ({ ...t, c: null })), { cell: 44 });
  scatter(W, broadGeo, oak, broad.filter((t) => t.hue <= 0.74).map((t) => ({ ...t, c: col(0.17 + t.hue * 0.1, 0.24, 0.5) })), { cell: 44, order: 2 });
  scatter(W, broadGeo, aspen, broad.filter((t) => t.hue > 0.74).map((t) => ({ ...t, c: col(0.09, 0.3, 0.55) })), { cell: 60, order: 2 });
  // far forest on the valley sides: scenery only
  const back = [];
  for (let i = 0; i < 2600 && back.length < 620; i++) {
    const a = R() * 6.283, d = MAP_R + 28 + R() * R() * 170, x = cos(a) * d, z = sin(a) * d;
    if (fbm(x * 0.02 + 4, z * 0.02, 2) > 0.42) back.push({ x, z, y: groundHeight(x, z) - 3, s: 1.1 + R() * 0.8, yaw: R() * 6, c: col(0.24 + R() * 0.05, 0.18, 0.36 + R() * 0.08) });
  }
  scatter(W, pineFar, needles, back, { cell: 90, cast: false, order: 2 });

  /* bushes you can crouch in */
  const bushMat = bend(leafy({ map: P.ash, alphaTest: 0.4 }, 'position.y*.03', 1.7), true);
  scatter(W, bushGeo, bushMat, map.bushes.flatMap((b) => [0, 1, 2].map((k) => ({ x: b.x + cos(b.yaw + k * 2.1) * 0.3 * b.s, z: b.z + sin(b.yaw + k * 2.1) * 0.3 * b.s, y: b.y - 0.1, s: b.s * (1.25 - k * 0.14), sy: b.s * 1.45, yaw: b.yaw + k * 2, c: col(0.17 + b.hue * 0.08, 0.3, 0.5) }))), { cell: 40, order: 2 });

  /* grass: short tufts for looks, tall stands for cover (never thinned, so it is fair) */
  const tuftMat = bend(leafy({}, '0.', 1.6), false), tallMat = bend(leafy({}, '0.', 2.2), true);
  for (const m of [tuftMat, tallMat]) { const f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + swayGrass); }; }
  const tufts = [], tone = (x, z, k = 1) => { const m = fbm(x * 0.09, z * 0.09, 2); return new THREE.Color().setRGB((0.13 + m * 0.24) * k, (0.22 + m * 0.17) * k, 0.06 * k); };
  const bare = (x, z) => hypot(x, z) < 10.5 || map.inTent(x, z) || map.tents.some((t) => { const a = t.x + t.s * 2.6, b = t.z + t.c * 2.6, l = a * a + b * b, q = max(0, min(1, (x * a + z * b) / l)); return hypot(x - a * q, z - b * q) < 1.3; });
  for (let i = 0; i < 17000; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * (MAP_R + 6), x = cos(a) * d, z = sin(a) * d;
    if (R() > 0.35 + fbm(x * 0.12 + 3, z * 0.12, 2) || bare(x, z)) continue;
    tufts.push({ x, z, y: groundHeight(x, z) - 0.03, s: 0.7 + R() * 0.6, yaw: R() * 6, c: tone(x, z) });
  }
  const cells = scatter(W, grassGeo, tuftMat, tufts, { cell: 18, cast: false, order: 2 });
  const stand = [];
  for (const g of map.tall) for (let i = 0; i < g.r * g.r * 15; i++) {
    const a = R() * 6.283, d = Math.sqrt(R()) * g.r, x = g.x + cos(a) * d, z = g.z + sin(a) * d, e = 1 - (d / g.r) ** 4 * 0.4;
    if (!map.rocks.some((r) => hypot(r.x - x, r.z - z) < r.R * 0.7)) stand.push({ x, z, y: groundHeight(x, z) - 0.05, sx: 1.0, sz: 1.0, sy: (2.3 + R() * 0.9) * e, yaw: R() * 6, c: new THREE.Color().setRGB(0.4 + R() * 0.12, 0.33 + R() * 0.07, 0.12) });
  }
  scatter(W, grassGeo, tallMat, stand, { cell: 18, cast: false, order: 2 });
  /* ferns at the foot of trees and rocks, flowers where the wood opens up */
  const fern = bend(leafy({ map: P.ash, alphaTest: 0.4 }, 'position.y*.06', 1.5), false), ferns = [], blooms = [];
  for (let i = 0; i < 520; i++) {
    const o = R() < 0.6 ? map.near[floor(R() * map.near.length)] : map.rocks[floor(R() * map.rocks.length)], a = R() * 6.28, d = (o.R ? o.R * 0.85 : 0.5) + R() * 1.3, x = o.x + cos(a) * d, z = o.z + sin(a) * d;
    if (!bare(x, z)) ferns.push({ x, z, y: groundHeight(x, z) - 0.02, s: 0.65 + R() * 0.6, yaw: R() * 6, c: col(0.22 + R() * 0.07, 0.25, 0.4) });
  }
  const petal = [[1, 1, 0.95], [1, 0.82, 0.22], [0.66, 0.5, 1], [1, 0.55, 0.62]];
  for (let i = 0; i < 2600; i++) {
    const a = R() * 6.283, d = 12 + Math.sqrt(R()) * 54, x = cos(a) * d, z = sin(a) * d, m = fbm(x * 0.07 + 40, z * 0.07 + 8, 2);
    if (m > 0.55 && !bare(x, z) && !map.rocks.some((r) => hypot(r.x - x, r.z - z) < r.R)) blooms.push({ x, z, y: groundHeight(x, z) - 0.02, s: 0.8 + R() * 0.6, yaw: R() * 6, c: new THREE.Color(...petal[floor(fbm(x * 0.05, z * 0.05 + 60, 1) * 3.99)]) });
  }
  const bloomMat = bend(leafy({}, '0.', 1.1), false); { const f = bloomMat.onBeforeCompile; bloomMat.onBeforeCompile = (s) => { f(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + swayGrass); }; }
  cells.push(...scatter(W, fernGeo, fern, ferns, { cell: 30, cast: false, order: 2 }), ...scatter(W, flowerGeo, bloomMat, blooms, { cell: 30, cast: false, order: 2 }));

  const props = [], still = (g, x, y, z, yaw) => props.push(g.applyMatrix4(O.matrix.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), new THREE.Vector3(1, 1, 1))));

  /* tents */
  const tones = ['#6f7550', '#a98a5c', '#6b7a86'];
  map.tents.forEach((t, i) => {
    const m = new THREE.Mesh(tentGeo(t), new THREE.MeshStandardMaterial({ map: T.clothA, normalMap: T.clothN, normalScale: new THREE.Vector2(0.4, 0.4), color: tones[t.tone], side: THREE.DoubleSide, roughness: 0.92, envMapIntensity: 0.6, emissive: new THREE.Color(tones[t.tone]).multiply(new THREE.Color(1, 0.55, 0.25)), emissiveIntensity: i % 2 ? 0.05 : 0.3 }));
    const G = new THREE.Group();
    m.castShadow = m.receiveShadow = true; m.layers.enable(STILL);
    const wood = [], c = (r, h, x, y, z, rx = 0, rz = 0) => { const g = new THREE.CylinderGeometry(r, r, h, 6); g.rotateX(rx); g.rotateZ(rz); g.translate(x, y, z); wood.push(paint(g, r > 0.02 ? 0x7a5a3a : 0xc9bfa6)); };
    c(0.035, t.h + 0.25, 0, t.h / 2, t.hl + 0.03); c(0.035, t.h + 0.1, 0, t.h / 2, -t.hl + 0.08); c(0.03, t.hl * 2 + 0.2, 0, t.h - 0.02, 0, PI / 2);
    for (const s of [-1, 1]) { const L = hypot(t.h, 1.9); c(0.009, L, 0, t.h / 2, s * (t.hl + 0.95), s * -Math.atan(1.9 / t.h)); for (const e of [-1, 1]) c(0.03, 0.3, e * (t.hw + 0.05), 0.08, s * t.hl * 0.8, 0, e * 0.4); }
    still(merge(wood), t.x, t.y, t.z, t.yaw); still(paint(new THREE.BoxGeometry(t.hw * 1.5, 0.05, t.hl * 1.7), i % 2 ? 0x5a3b34 : 0x3c4a4a).translate(0, 0.02, 0), t.x, t.y, t.z, t.yaw);
    G.add(m); G.position.set(t.x, t.y, t.z); G.rotation.y = t.yaw; W.add(G);
  });

  /* fallen trunks */
  for (const l of map.logs) {
    const g = new THREE.CylinderGeometry(l.r * 0.9, l.r, l.l * 2, 14, 6), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const k = 1 + 0.07 * sin(p.getY(i) * 3 + i); p.setX(i, p.getX(i) * k); if (i < p.count - 34) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * l.l * 0.85); }
    g.rotateX(PI / 2); g.computeVertexNormals();
    const m = new THREE.Mesh(g, barkOak); m.layers.enable(STILL);
    m.position.set(l.x, l.y + l.r * 0.7, l.z); m.rotation.y = l.a; m.castShadow = m.receiveShadow = true;
    m.rotation.x = -Math.atan((groundHeight(l.x + l.s * l.l, l.z + l.c * l.l) - groundHeight(l.x - l.s * l.l, l.z - l.c * l.l)) / (2 * l.l)); m.rotation.order = 'YXZ';
    W.add(m);
  }

  /* camp fire */
  const fire = new THREE.PointLight(0xff8a3c, 30, 22, 1.9), fy = groundHeight(0, 0);
  fire.position.set(0, fy + 1, 0); W.add(fire);
  const ring = [];
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283; ring.push({ x: cos(a) * 0.72, z: sin(a) * 0.72, y: fy + 0.06, sx: 0.2, sy: 0.15, sz: 0.17, yaw: a }); }
  scatter(W, rockGeo(2, 3), rock, ring);
  const sticks = [];
  for (let i = 0; i < 6; i++) { const g = new THREE.CylinderGeometry(0.045, 0.06, 0.95, 7); g.rotateZ(0.95); g.rotateY(i * 1.05); g.translate(cos(i * 1.05) * -0.2, 0.24, sin(i * 1.05) * 0.2); sticks.push(paint(g, i % 2 ? 0x2a1b12 : 0x4a3020)); }
  still(merge(sticks), 0, fy, 0, 0);
  const camp = new THREE.Mesh(merge(props), propMat); camp.castShadow = camp.receiveShadow = true; camp.layers.enable(STILL); camp.frustumCulled = false; W.add(camp);

  /* supply crates */
  const crateGeo = (() => {
    const g = [], b = (w, h, d, x, y, z, k) => { const q = new THREE.BoxGeometry(w, h, d); q.translate(x, y, z); g.push(paint(q, k)); };
    b(0.62, 0.36, 0.42, 0, 0.2, 0, 0x6d5233);
    for (const y of [0.08, 0.2, 0.32]) for (const s of [-1, 1]) { b(0.64, 0.1, 0.02, 0, y, s * 0.215, 0x8a6a43); b(0.02, 0.1, 0.42, s * 0.315, y, 0, 0x7f613d); }
    for (const x of [-0.27, 0.27]) for (const s of [-1, 1]) b(0.06, 0.38, 0.03, x, 0.2, s * 0.235, 0x55402a);
    ['#ff2e8a', '#12c8e6', '#ffd21c', '#7be01f'].forEach((k, i) => { const q = new THREE.CylinderGeometry(0.058, 0.058, 0.24, 12); q.translate(-0.2 + i * 0.133, 0.46, (i % 2) * 0.1 - 0.05); g.push(paint(q, k)); const t = new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8); t.translate(-0.2 + i * 0.133, 0.6, (i % 2) * 0.1 - 0.05); g.push(paint(t, 0x1b1b1b)); });
    return merge(g);
  })();
  const crates = map.crates.map((c) => {
    const m = new THREE.Mesh(crateGeo, propMat); m.castShadow = m.receiveShadow = true; m.layers.enable(MOVING); // it can be taken
    m.position.set(c.x, c.y, c.z); m.rotation.y = c.id * 1.7; W.add(m);
    return m;
  });

  /* the wall of fog at the edge of the circle */
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 96, 1, true), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...ATM, n: { value: T.rockN }, uR: { value: 60 } },
    vertexShader: 'varying vec2 v;varying vec3 w;void main(){v=uv;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: 'uniform sampler2D n;uniform float uT,uR;varying vec2 v;varying vec3 w;void main(){float a=v.x*6.2832*uR/16.;float f=texture2D(n,vec2(a+uT*.012,w.y*.05-uT*.02)).b*texture2D(n,vec2(a*.37-uT*.009,w.y*.03+uT*.008)).b*2.1;float h=1.-v.y;float d=distance(w,cameraPosition);gl_FragColor=vec4(vec3(.62,.66,.73),clamp(f*h*h*.95+pow(h,9.)*.25,0.,.8)*smoothstep(.6,5.,d));}',
  }));
  wall.renderOrder = 3; wall.frustumCulled = false; W.add(wall);
  W.updateMatrixWorld(true);
  W.traverse((o) => { if (o !== wall) o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; }); // nothing here moves, so never recompute it
  wall.matrixAutoUpdate = wall.matrixWorldAutoUpdate = true; W.matrixWorldAutoUpdate = true;
  const eye = camera.position, away = (m) => hypot(m.boundingSphere.center.x - eye.x, m.boundingSphere.center.z - eye.z) - m.boundingSphere.radius;
  // far pines use a lighter model, and small plants are skipped once they are too far to see
  const detail = () => {
    for (const m of pineCells) { const d = away(m), g = d > (m.geometry === pineFar ? 24 : 30) ? pineFar : pineGeo; if (m.geometry !== g) m.geometry = g; }
    for (const m of cells) m.visible = away(m) < 37;
  };
  return { group: W, detail, crates, fire, fireAt: [0, fy + 0.25, 0], wall };
}
export const propMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, envMapIntensity: 0.6 });
