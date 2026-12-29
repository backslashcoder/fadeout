// Leaves, needles and grass, from Skidrush, now wearing photo sprigs from EZ-Tree.
import * as THREE from 'three';
import { sin, cos, sqrt, pow, PI, sm, rng } from './util.js';
import { ATM } from './sky.js';
const rnd = rng(7), V3 = THREE.Vector3, v = (x, y, z) => new V3(x, y, z);
const merge = (gs) => {
  gs = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  const o = {};
  for (const k of Object.keys(gs[0].attributes)) {
    const n = gs[0].attributes[k].itemSize,
      a = new Float32Array(gs.reduce((s, g) => s + g.attributes[k].array.length, 0));
    let p = 0;
    for (const g of gs) {
      a.set(g.attributes[k].array, p);
      p += g.attributes[k].array.length;
    }
    o[k] = new THREE.BufferAttribute(a, n);
  }
  const r = new THREE.BufferGeometry();
  for (const k in o) r.setAttribute(k, o[k]);
  return r;
};
const paint = (g, c) => {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count,
    a = new Float32Array(n * 3);
  c = new THREE.Color(c);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};
const geoOf = (o) => {
  const g = new THREE.BufferGeometry();
  for (const k in o) g.setAttribute(k, new THREE.Float32BufferAttribute(o[k], k === 'uv' ? 2 : 3));
  g.userData.keep = true;
  return g;
};
/* leaves sway in the vertex shader and let sunlight through in the fragment shader */
const leafy = (o, wind, glow, frost) => {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true, ...o });
  m.alphaToCoverage = !!o.alphaTest; // smooth leaf edges for free where there is anti-aliasing
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, ATM);
    s.vertexShader =
      'uniform float uT;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
   {vec3 ip=vec3(instanceMatrix[3]);float k=${wind};float w=sin(uT*1.7+ip.x*.16+ip.z*.11)+.5*sin(uT*3.9+ip.x*.7+position.x*3.);transformed.x+=w*k;transformed.z+=w*k*.5;}`,
      );
    s.fragmentShader =
      'uniform vec3 uAmb;uniform float uFrost;\n' +
      s.fragmentShader
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
        .replace('#include <alphatest_fragment>', `#ifdef USE_MAP
          {vec2 q=vMapUv*512.;float l=.5*log2(max(max(dot(dFdx(q),dFdx(q)),dot(dFdy(q),dFdy(q))),1.));diffuseColor.a*=1.+l*.22;} // keep far leaves from thinning out
          #endif
          #include <alphatest_fragment>`)
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n' +
            (frost
              ? 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.84,.92),uFrost*smoothstep(.30,.62,vMapUv.x+.35*fract(sin(dot(floor(vMapUv*34.),vec2(12.9,78.2)))*437.5)));'
              : ''),
        )
        .replace(
          '#include <lights_fragment_end>',
          `#include <lights_fragment_end>
   reflectedLight.indirectDiffuse+=diffuseColor.rgb*uAmb;reflectedLight.directDiffuse*=1.+${glow}*pow(max(dot(normalize(-vViewPosition),normalize((viewMatrix*vec4(uSun,0.)).xyz)),0.),3.);`,
        );
  };
  m.customProgramCacheKey = () => 'leaf' + wind + glow + !!frost;
  return m;
};
const cards = (P, Nn, U, K) => (a0, e, o, nn, k) => {
  for (const [p, s, uu, vv] of [
    [a0, -1, 0, 1],
    [a0, 1, 0, 0],
    [e, 1, 1, 0],
    [a0, -1, 0, 1],
    [e, 1, 1, 0],
    [e, -1, 1, 1],
  ]) {
    P.push(p[0] + o[0] * s, p[1] + o[1] * s, p[2] + o[2] * s);
    Nn.push(...nn);
    U.push(vv, uu); // the sprig pictures grow upwards
    const q = k(uu);
    K.push(q, q, q);
  }
};
const trunk = (P, Nn, U, K, r, h, uv) => {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 2 * PI,
      b = ((i + 1) / 6) * 2 * PI;
    for (const [q, t] of [
      [a, 0],
      [b, 0],
      [b, 1],
      [a, 0],
      [b, 1],
      [a, 1],
    ]) {
      P.push(cos(q) * r * (1 - t * 0.7), t * h - 0.5, sin(q) * r * (1 - t * 0.7));
      Nn.push(cos(q), 0.2, sin(q));
      U.push(uv[0] + t * uv[2], uv[1]);
      K.push(0.7, 0.6, 0.5);
    }
  }
};
// N rings of B0 branches, each branch W times as wide as it is long; the plain one is for the far hills
const makePine = (N, B0, W, sides) => {
  const P = [],
    Nn = [],
    U = [],
    K = [],
    q = cards(P, Nn, U, K);
  for (let l = 0; l < N; l++) {
    const t = l / N,
      y = 3.1 + t * 8.6,
      r = 2.35 * pow(1 - t, 0.8) + 0.18,
      B = l > N * 0.78 ? 4 : B0;
    for (let b = 0; b < B; b++) {
      const a = (b / B) * 2 * PI + l * 1.1 + rnd() * 0.5,
        ca = cos(a),
        sa = sin(a),
        R = r * (0.8 + rnd() * 0.35),
        dr = R * (0.38 - 0.2 * t),
        w = R * W,
        n = v(ca * 0.8, 0.75, sa * 0.8)
          .normalize()
          .toArray();
      for (const up of sides)
        q([0, y, 0], [ca * R, y - dr, sa * R], [-sa * w, up ? w * 0.6 : 0, ca * w], n, (u) => 0.5 + 0.5 * u * (0.6 + t * 0.5));
    }
  }
  return geoOf({ position: P, normal: Nn, uv: U, color: K });
};
const pineGeo = makePine(18, 7, 0.44, [1]), pineFar = makePine(9, 5, 0.62, [1]);
/* a ball of leaf cards on a trunk; also used flat as tea bushes and desert scrub */
const leafGeo = (n, rx, ry, cy, size, tr) => {
  const P = [],
    Nn = [],
    U = [],
    K = [],
    q = cards(P, Nn, U, K);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n,
      a = i * 2.4,
      r = sqrt(1 - y * y),
      k = 0.72 + rnd() * 0.34,
      d = v(cos(a) * r, y, sin(a) * r),
      c = [d.x * rx * k, cy + d.y * ry * k, d.z * rx * k],
      b = v(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
      t = new V3().crossVectors(b, d).normalize(),
      s = size * (0.8 + rnd() * 0.5);
    b.crossVectors(d, t);
    q(
      [c[0] - t.x * s, c[1] - t.y * s, c[2] - t.z * s],
      [c[0] + t.x * s, c[1] + t.y * s, c[2] + t.z * s],
      [b.x * s, b.y * s, b.z * s],
      [d.x * 0.8, d.y * 0.6 + 0.5, d.z * 0.8],
      () => 0.5 + 0.55 * sm(-1, 0.8, d.y),
    );
  }
  if (tr) trunk(P, Nn, U, K, 0.2, tr, [0.5, 0.5, 0.01]);
  return geoOf({ position: P, normal: Nn, uv: U, color: K });
};
/* a real-looking crown: several uneven clumps of leaves on branches */
const broadGeo = (() => {
    const P = [],
      Nn = [],
      U = [],
      K = [],
      q = cards(P, Nn, U, K),
      blobs = [
        [0, 5.4, 0, 1.5],
        [1.5, 4.3, 0.5, 1.25],
        [-1.3, 4.6, 0.8, 1.3],
        [0.4, 4.0, -1.5, 1.2],
        [-0.8, 3.5, -1.0, 1.05],
        [0.7, 3.4, 1.5, 1.0],
        [-0.3, 6.5, -0.3, 0.95],
        [1.0, 5.8, -0.7, 0.95],
      ];
    for (const [bx, by0, bz, R0] of blobs)
      for (let i = 0, by = by0 + 1, R = R0 * 1.25; i < 22; i++) {
        const y = 1 - (2 * (i + 0.5)) / 22,
          a = i * 2.4 + bx,
          r = sqrt(1 - y * y),
          k = R * (0.55 + rnd() * 0.6),
          d = v(cos(a) * r, y * 0.8, sin(a) * r),
          c = [bx + d.x * k, by + d.y * k, bz + d.z * k],
          t = v(rnd() - 0.5, (rnd() - 0.5) * 0.8, rnd() - 0.5).normalize(),
          b = new V3().crossVectors(t, d).normalize(),
          s = 0.62 + rnd() * 0.4,
          n = v(c[0] * 0.35, (c[1] - 4.2) * 0.4 + 0.5, c[2] * 0.35)
            .normalize()
            .toArray(),
          l = 0.42 + 0.6 * sm(2.6, 6.8, c[1]) * (0.6 + 0.4 * sm(-1, 0.6, d.y)) + rnd() * 0.08;
        q(
          [c[0] - t.x * s, c[1] - t.y * s, c[2] - t.z * s],
          [c[0] + t.x * s, c[1] + t.y * s, c[2] + t.z * s],
          [b.x * s, b.y * s, b.z * s],
          n,
          () => l,
        );
      }
    return geoOf({ position: P, normal: Nn, uv: U, color: K });
  })(),
  bushGeo = leafGeo(26, 0.46, 0.3, 0.34, 0.36, 0),
  scrubGeo = leafGeo(18, 0.6, 0.42, 0.36, 0.32, 0);
const grassGeo = (() => {
  const P = [],
    Nn = [],
    K = [];
  for (let i = 0; i < 13; i++) {
    const a = rnd() * 2 * PI,
      ox = (rnd() - 0.5) * 0.8,
      oz = (rnd() - 0.5) * 0.8,
      h = 0.16 + rnd() * 0.34,
      w = 0.011 + rnd() * 0.009,
      l = 0.1 + rnd() * 0.24,
      dx = cos(a),
      dz = sin(a);
    const at = (t, s) => [ox + dx * l * t * t - dz * w * s * (1 - t), h * t, oz + dz * l * t * t + dx * w * s * (1 - t)];
    for (const [t, s] of [
      [0, -1],
      [0, 1],
      [0.55, 1],
      [0, -1],
      [0.55, 1],
      [0.55, -1],
      [0.55, -1],
      [0.55, 1],
      [1, 0],
    ]) {
      P.push(...at(t, s));
      Nn.push(dx * 0.25, 1, dz * 0.25);
      const k = 0.28 + t * 0.95;
      K.push(k, k, k * (1 - 0.15 * t));
    }
  }
  return geoOf({ position: P, normal: Nn, color: K });
})();
/* low ferns: sprigs fanned out from the middle */
const fernGeo = (() => {
  const P = [], Nn = [], U = [], K = [], q = cards(P, Nn, U, K);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4, c = cos(a), s = sin(a), l = 0.42 + rnd() * 0.25, h = 0.16 + rnd() * 0.2, w = l * 0.3;
    q([c * 0.03, 0, s * 0.03], [c * l, h, s * l], [-s * w, 0.03, c * w], [c * 0.4, 0.9, s * 0.4], (u) => 0.45 + 0.55 * u);
  }
  return geoOf({ position: P, normal: Nn, uv: U, color: K });
})();
/* meadow flowers: stem and petals, coloured per clump */
const flowerGeo = (() => {
  const P = [], Nn = [], K = [], t = (a, b, c, k) => { for (const p of [a, b, c]) { P.push(...p); Nn.push(0, 1, 0); K.push(...k); } };
  for (let f = 0; f < 4; f++) {
    const x = (rnd() - 0.5) * 0.5, z = (rnd() - 0.5) * 0.5, h = 0.22 + rnd() * 0.22, g = [0.22, 0.34, 0.1];
    t([x - 0.006, 0, z], [x + 0.006, 0, z], [x + 0.01, h, z], g); t([x, 0, z - 0.006], [x, 0, z + 0.006], [x, h, z + 0.01], g);
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + f, b = a + 0.8, r = 0.034; t([x, h, z], [x + cos(b) * r, h + 0.012, z + sin(b) * r], [x + cos(a) * r, h + 0.012, z + sin(a) * r], [1, 1, 1]); }
    for (let i = 0; i < 4; i++) { const a = i * 1.571, b = a + 1.571, r = 0.011; t([x, h + 0.016, z], [x + cos(b) * r, h + 0.012, z + sin(b) * r], [x + cos(a) * r, h + 0.012, z + sin(a) * r], [1, 0.62, 0.1]); }
  }
  return geoOf({ position: P, normal: Nn, color: K });
})();
export { fernGeo, flowerGeo, pineFar, merge, paint, geoOf, leafy, pineGeo, broadGeo, bushGeo, scrubGeo, grassGeo };
