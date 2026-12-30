// The hill camp: ground height, where everything stands, and what blocks people, shots and sight.
import { sin, cos, abs, min, max, sqrt, hypot, PI, clamp, sm, fbm, ridge, rng, atan2 } from './util.js';
import { MAP_R } from './config.js';

const bump = (x, z, cx, cz, r, h) => {
  const d = hypot(x - cx, z - cz) / r;
  return d >= 1 ? 0 : h * (1 - d * d) * (1 - d * d);
};

// Flat-topped hills: sheer rock on most sides, with a walkable slope facing `way`.
const MESAS = [
  { x: -60, z: -46, r: 19, h: 9.5, way: 0.75, wide: 0.75 }, // the Lookout
  { x: 52, z: -62, r: 23, h: 5.5, way: 2.35, wide: 0.7 }, // the Steps, lower
  { x: 57, z: -67, r: 11, h: 5, way: 1.2, wide: 0.8 }, // the Steps, upper
  { x: -54, z: 60, r: 13, h: 7, way: -0.6, wide: 0.8 }, // Anvil rock
  { x: 74, z: 38, r: 17, h: 8, way: -2.9, wide: 0.7 }, // Sunset table
  { x: 3, z: -88, r: 12, h: 7.5, way: 1.6, wide: 0.8 }, // north stack
];
// Cuts in the ground with rock walls; they start and end at ground level, so you can walk in and out.
const GULLIES = [
  { pts: [[-22, 84], [2, 66], [26, 62], [52, 78]], w: 4.6, d: 5.6 },
  { pts: [[-92, 6], [-72, 10], [-52, 2]], w: 4, d: 4.6 },
];
const turn = (a) => a - 2 * PI * Math.round(a / (2 * PI));
function shape(x, z) {
  const d = hypot(x, z);
  let h = (fbm(x * 0.024 + 5, z * 0.024 + 9, 3) - 0.5) * 15 + (fbm(x * 0.11, z * 0.11, 2) - 0.5) * 1.1;
  h += bump(x, z, -27, -25, 26, 6.5) + bump(x, z, 34, 20, 24, 5.5) + bump(x, z, 20, 96, 34, 9) + bump(x, z, -92, -10, 30, 7) + bump(x, z, 96, -12, 30, 8);
  h -= bump(x, z, 24, -30, 22, 4) + bump(x, z, -30, 27, 20, 3.4) + bump(x, z, -10, -62, 24, 3.5) + bump(x, z, 44, 48, 20, 3);
  h = h * sm(3, 19, d) + 0.25 * (1 - sm(3, 19, d)); // the camp sits on level ground
  const rough = d < MAP_R + 20 ? (fbm(x * 0.16 + 50, z * 0.16 + 20, 2) - 0.5) * 5 : 0; // makes cliff lines wander
  for (const m of MESAS) {
    const q = hypot(x - m.x, z - m.z);
    if (q > m.r + 26) continue;
    const off = abs(turn(atan2(z - m.z, x - m.x) - m.way)), slope = 1 - sm(m.wide * 0.6, m.wide, off);
    const cliff = 1 - sm(m.r - 0.9, m.r + 0.9, q + rough), ramp = 1 - sm(m.r - 3, m.r + m.h * 2.1, q);
    h += m.h * (cliff + (max(ramp, cliff) - cliff) * slope);
  }
  for (const g of GULLIES) {
    let best = 1e9, along = 0, len = 0; const P = g.pts;
    for (let i = 0; i < P.length - 1; i++) {
      const [ax, az] = P[i], [bx, bz] = P[i + 1], ex = bx - ax, ez = bz - az, l = hypot(ex, ez), t = clamp(((x - ax) * ex + (z - az) * ez) / (l * l), 0, 1), q = hypot(x - ax - ex * t, z - az - ez * t);
      if (q < best) { best = q; along = len + l * t; }
      len += l;
    }
    if (best > g.w + 6) continue;
    h -= g.d * (1 - sm(g.w - 0.8, g.w + 0.8, best + rough * 0.45)) * sm(0, 15, along) * sm(0, 15, len - along);
  }
  h += sm(MAP_R + 1, MAP_R + 46, d) * 22; // slopes close the valley in
  if (d > MAP_R + 36) {
    const k = sm(MAP_R + 36, 560, d);
    h += k * (ridge(x * 0.0021 + 3, z * 0.0021 + 7, 6) * 330 - 30);
  }
  return h;
}
// The playable ground is worked out once on a one-metre grid. Looking a height up is then almost free,
// and it is exactly the surface that gets drawn, so feet and paint sit right on it.
export const HALF = 128, SIDE = HALF * 2 + 1;
let grid = null;
export function heightGrid() {
  if (grid) return grid;
  grid = new Float32Array(SIDE * SIDE);
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) grid[j * SIDE + i] = shape(i - HALF, j - HALF);
  // a cliff's edge crosses the grid in steps; easing only the steep parts turns the saw-teeth into a clean face
  for (let pass = 0; pass < 2; pass++) {
    const g = grid.slice();
    for (let j = 1; j < SIDE - 1; j++) for (let i = 1; i < SIDE - 1; i++) {
      const n = j * SIDE + i, a = g[n - 1], b = g[n + 1], c = g[n - SIDE], d = g[n + SIDE], w = Math.min(1, Math.max(0, (hypot(a - b, c - d) / 2 - 0.7) * 2));
      if (w > 0) grid[n] += w * ((2 * (a + b + c + d) + g[n - SIDE - 1] + g[n - SIDE + 1] + g[n + SIDE - 1] + g[n + SIDE + 1] + 4 * g[n]) / 16 - g[n]);
    }
  }
  return grid;
}
export function groundHeight(x, z) {
  const u = x + HALF, v = z + HALF;
  if (!(u >= 0 && v >= 0 && u < SIDE - 1 && v < SIDE - 1)) return shape(x, z);
  const g = grid || heightGrid(), i = u | 0, j = v | 0, f = u - i, k = v - j, n = j * SIDE + i;
  const b = g[n + 1], c = g[n + SIDE];
  if (f + k <= 1) { const a = g[n]; return a + (b - a) * f + (c - a) * k; }
  const e = g[n + SIDE + 1]; return e + (c - e) * (1 - f) + (b - e) * (1 - k);
}

export function groundNormal(x, z, out = [0, 1, 0]) {
  const e = 0.35;
  const dx = groundHeight(x - e, z) - groundHeight(x + e, z);
  const dz = groundHeight(x, z - e) - groundHeight(x, z + e);
  const l = 1 / hypot(dx, 2 * e, dz);
  out[0] = dx * l; out[1] = 2 * e * l; out[2] = dz * l;
  return out;
}

// How far a rock's surface is from its middle in a given direction (unit vector, before scaling).
// The 3D model and the collisions both use this, so paint lands exactly on what you see.
export function rockShape(kind, x, y, z) {
  const s = kind * 7.3;
  let r = 0.9 + 0.2 * (fbm(x * 1.7 + s, y * 1.7 + z * 1.3 + s, 3) - 0.5) * 2;
  r += 0.12 * (fbm(z * 2.6 + s * 2, x * 2.2 - y * 2.4 + s, 2) - 0.5) * 2;
  // flat broken faces
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4 + s, t = 0.75 * sin(i * 1.7 + s), c = sqrt(1 - t * t);
    const k = x * cos(a) * c + y * t + z * sin(a) * c;
    if (k > 0.2) r = min(r, (0.72 + 0.1 * sin(i * 3.1 + s)) / k);
  }
  return r;
}

export function createMap(seed = 11) {
  const R = rng(seed);
  const trees = [], rocks = [], tents = [], logs = [], bushes = [], tall = [], crates = [], loot = [];
  const n3 = [0, 1, 0], flat = (x, z) => groundNormal(x, z, n3)[1], cliff = (x, z) => flat(x, z) < 0.7;
  const free = (x, z, r) =>
    rocks.every((o) => hypot(o.x - x, o.z - z) > r + max(o.sx, o.sz)) &&
    tents.every((o) => hypot(o.x - x, o.z - z) > r + 2.9) &&
    trees.every((o) => hypot(o.x - x, o.z - z) > r + 0.5) &&
    logs.every((o) => hypot(o.x - x, o.z - z) > r + 2);

  // tents: a ring round the fire, and a few pitched further out
  const tentAt = (x, z, yaw, tone) => tents.push({ x, z, y: groundHeight(x, z), yaw, c: cos(yaw), s: sin(yaw), tone, hw: 1.45, hl: 2.0, h: 2.05 });
  for (const [a, d, k] of [[0.35, 11, 0], [1.55, 12, 1], [2.75, 10.5, 2], [4.1, 12, 0], [5.3, 11.5, 1]]) {
    const x = cos(a) * d, z = sin(a) * d;
    tentAt(x, z, atan2(-x, -z) + (k - 1) * 0.35, k);
  }
  tentAt(33, -29, 0.9, 1);
  tentAt(-36, 26, 2.4, 0);
  tentAt(39, 25, -1.2, 2);
  // outposts: two tents on each high place, one in each far corner
  for (const [x, z, y, k] of [[-61, -48, 0.9, 0], [-56, -53, 2.3, 1], [43, -59, 2.6, 2], [58, -68, 0.6, 0], [76, 40, -1.7, 1], [71, 34, 0.4, 2], [-55, 61, 1.0, 2], [2, -89, 0.2, 1], [22, 90, 3.0, 0], [-88, -12, 1.4, 1], [92, -14, -1.6, 0]]) tentAt(x, z, y, k);

  for (const [x, z, a, l] of [[3.2, 1.6, 1.1, 1.3], [-3.1, 1.8, -1.0, 1.3], [0.3, -3.5, 1.57, 1.4], [17, -9, 0.4, 2.3], [-20, 6, 1.3, 2.5], [8, 26, 0.2, 2.4], [-13, -28, 2.0, 2.4], [30, 4, 2.6, 2.2], [-40, -4, 0.7, 2.4], [18, 42, 1.2, 2.4], [-52, -20, 0.5, 2.5], [60, -28, 1.9, 2.4], [-70, 34, 1.1, 2.5], [48, 58, 2.3, 2.4], [-8, 70, 1.4, 2.2], [84, 8, 0.3, 2.4], [-28, -76, 2.6, 2.4], [30, -90, 0.9, 2.4]])
    logs.push({ x, z, y: groundHeight(x, z), a, l, r: l > 2 ? 0.42 : 0.26, c: cos(a), s: sin(a) });

  // rocks: hand-placed giants, then a scatter
  const rockAt = (x, z, s, k) => {
    const sx = s * (0.9 + R() * 0.45), sy = s * (0.8 + R() * 0.45), sz = s * (0.9 + R() * 0.4), yaw = R() * 6.28;
    rocks.push({ x, z, y: groundHeight(x, z) + sy * 0.28, sx, sy, sz, yaw, c: cos(yaw), s: sin(yaw), kind: k % 5, R: max(sx, sy, sz) * 1.15 });
  };
  [[-27, -23, 3.1], [-22, -30, 2.2], [19, 12, 2.7], [-17, 17, 2.8], [5, -20, 2.5], [35, 17, 3], [24, -22, 2.4], [-44, 8, 3], [2, 38, 2.9], [48, -8, 2.8], [-12, -47, 3], [20, -48, 2.9], [-34, 42, 2.8], [40, 40, 2.6], [-75, -20, 3.1], [70, -32, 3], [-78, 42, 3], [60, 66, 2.9], [-24, 62, 2.7], [94, 20, 3], [-36, -80, 2.9], [28, -74, 2.7], [6, 98, 3], [-66, 88, 2.8], [88, -52, 2.8]].forEach(([x, z, s], i) => rockAt(x, z, s, i));
  // slabs and boulders along the foot and lip of every cliff
  for (let i = 0, n = 0; i < 12000 && n < 78; i++) {
    const a = R() * 6.283, d = sqrt(R()) * MAP_R, x = cos(a) * d, z = sin(a) * d;
    if (!cliff(x, z)) continue;
    const s = 1.1 + R() * 1.6;
    if (rocks.every((o) => hypot(o.x - x, o.z - z) > (s + max(o.sx, o.sz)) * 0.85) && tents.every((o) => hypot(o.x - x, o.z - z) > s + 3)) { rockAt(x, z, s, i); n++; }
  }
  for (let i = 0, n = 0; i < 2500 && n < 74; i++) {
    const a = R() * 6.283, d = 15 + sqrt(R()) * (MAP_R - 14), x = cos(a) * d, z = sin(a) * d, s = 0.8 + R() * R() * 1.5;
    if (!cliff(x, z) && free(x, z, s + 2.4)) { rockAt(x, z, s, i); n++; }
  }

  // trees gather into woods, with open ground between
  for (let i = 0; i < 24000 && trees.length < 720; i++) {
    const a = R() * 6.283, d = 14 + sqrt(R()) * (MAP_R + 16), x = cos(a) * d, z = sin(a) * d;
    const wood = fbm(x * 0.04 + 31, z * 0.04 + 3, 2);
    if (R() > sm(0.4, 0.62, wood) + (d > MAP_R + 3 ? 0.18 : 0.12) || cliff(x, z) || !free(x, z, d > MAP_R ? 1.6 : 2.0)) continue;
    const pine = fbm(x * 0.026 + 70, z * 0.026, 2) > 0.46, s = pine ? 1.0 + R() * 0.75 : 0.95 + R() * 0.5;
    trees.push({ x, z, y: groundHeight(x, z), pine, s, r: (pine ? 0.31 : 0.29) * s, h: (pine ? 9 : 5) * s, yaw: R() * 6.28, hue: R() });
  }
  for (let i = 0; i < 6000 && bushes.length < 230; i++) {
    const a = R() * 6.283, d = 13 + sqrt(R()) * (MAP_R - 12), x = cos(a) * d, z = sin(a) * d;
    if (cliff(x, z) || !free(x, z, 1.0)) continue;
    const s = 1.5 + R() * 0.9;
    bushes.push({ x, z, y: groundHeight(x, z), s, r: 0.62 * s, yaw: R() * 6.28, hue: R() });
  }
  for (let i = 0; i < 1500 && tall.length < 40; i++) {
    const a = R() * 6.283, d = 18 + sqrt(R()) * (MAP_R - 24), x = cos(a) * d, z = sin(a) * d, r = 3 + R() * 2.8;
    if (tall.every((o) => hypot(o.x - x, o.z - z) > o.r + r + 3) && !cliff(x, z) && free(x, z, 1)) tall.push({ x, z, r });
  }
  // supplies: one in every tent, a few hidden behind rocks
  const clearAt = (x, z) => rocks.every((o) => hypot(o.x - x, o.z - z) > o.R + 0.3) && trees.every((o) => hypot(o.x - x, o.z - z) > o.r + 0.5) && !cliff(x, z);
  tents.forEach((t) => crates.push({ x: t.x - t.s * 1.1, z: t.z - t.c * 1.1 }));
  rocks.slice(0, 27).filter((_, i) => i % 2).forEach((r) => {
    const a = atan2(r.z, r.x), x = r.x + cos(a) * (r.R + 0.7), z = r.z + sin(a) * (r.R + 0.7);
    if (clearAt(x, z)) crates.push({ x, z });
  });
  // places where a gun may lie: beside tents, on high ground, and scattered so nobody starts far from one
  const spot = (x, z, high) => { if (hypot(x, z) < MAP_R - 4 && clearAt(x, z) && tents.every((t) => hypot(t.x - x, t.z - z) > 1.9) && loot.every((o) => hypot(o.x - x, o.z - z) > 5)) loot.push({ x, z, y: groundHeight(x, z), id: loot.length, high: !!high }); };
  tents.forEach((t) => spot(t.x + t.s * 2.9 + t.c * 0.9, t.z + t.c * 2.9 - t.s * 0.9));
  for (const q of MESAS) for (const a of [0.6, 2.7, 4.8]) spot(q.x + cos(a) * q.r * 0.6, q.z + sin(a) * q.r * 0.6, true);
  for (let i = 0; i < 700 && loot.length < 64; i++) { const a = R() * 6.283, d = 14 + sqrt(R()) * (MAP_R - 20); spot(cos(a) * d, sin(a) * d); }
  crates.forEach((c, i) => { c.id = i; c.y = groundHeight(c.x, c.z); });

  const near = trees.filter((t) => hypot(t.x, t.z) < MAP_R + 6);

  /* ---------- quick lookup: which things stand near a point or along a ray ---------- */
  const CELL = 8, N = 32, cells = Array.from({ length: N * N }, () => []), NONE = [], things = [];
  const cellOf = (v) => clamp(((v + HALF) / CELL) | 0, 0, N - 1);
  const add = (type, o, r) => {
    const e = { type, o, r, stamp: 0 }; things.push(e);
    for (let j = cellOf(o.z - r); j <= cellOf(o.z + r); j++) for (let i = cellOf(o.x - r); i <= cellOf(o.x + r); i++) cells[j * N + i].push(e);
  };
  near.forEach((o) => add('tree', o, o.r + 0.6)); rocks.forEach((o) => add('rock', o, o.R + 0.6)); logs.forEach((o) => add('log', o, o.l + 1)); tents.forEach((o) => add('tent', o, 3.6));
  bushes.forEach((o) => add('bush', o, o.r)); tall.forEach((o) => add('tall', o, o.r));
  const here = (x, z) => cells[cellOf(z) * N + cellOf(x)] || NONE;
  let stamp = 0;
  // everything whose cell the ray passes through, each once
  const along = [];
  function gather(ox, oz, dx, dz, far) {
    along.length = 0; stamp++;
    const l = hypot(dx, dz) * far, n = Math.ceil(l / (CELL * 0.5)) + 1; let last = -1;
    for (let k = 0; k <= n; k++) {
      const t = (far * k) / n, x = ox + dx * t, z = oz + dz * t;
      if (abs(x) > HALF || abs(z) > HALF) continue;
      const ci = cellOf(x), cj = cellOf(z), id = cj * N + ci;
      if (id === last) continue;
      // stepping diagonally can skip a corner cell, so take in the two beside it
      for (const c of last >= 0 && ci !== last % N && cj !== ((last / N) | 0) ? [cells[cj * N + (last % N)], cells[((last / N) | 0) * N + ci], cells[id]] : [cells[id]])
        for (const e of c) if (e.stamp !== stamp) { e.stamp = stamp; along.push(e); }
      last = id;
    }
    return along;
  }

  /* ---------- people against things ---------- */
  const pushSeg = (p, r, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, t = clamp(((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    const ox = p.x - ax - dx * t, oz = p.z - az - dz * t, d = hypot(ox, oz);
    if (d < r && d > 1e-5) { p.x += (ox / d) * (r - d); p.z += (oz / d) * (r - d); return true; }
    return false;
  };
  function rockLocal(o, x, y, z) {
    const dx = x - o.x, dz = z - o.z;
    const lx = (dx * o.c - dz * o.s) / o.sx, lz = (dx * o.s + dz * o.c) / o.sz, ly = (y - o.y) / o.sy;
    const l = hypot(lx, ly, lz) || 1e-6;
    return l - rockShape(o.kind, lx / l, ly / l, lz / l); // below zero means inside
  }
  const wallsOf = (t) => {
    const p = (lx, lz) => [t.x + lx * t.c + lz * t.s, t.z - lx * t.s + lz * t.c];
    return t.walls ??= (() => { const w = 1.18, a = p(-w, -t.hl), b = p(-w, t.hl), c = p(w, -t.hl), d = p(w, t.hl); return [[...a, ...b], [...c, ...d], [...a, ...c]]; })();
  };
  function collide(p, r) {
    let hit = false;
    for (const { type, o } of here(p.x, p.z)) {
      const dx = p.x - o.x, dz = p.z - o.z, d = hypot(dx, dz);
      if (type === 'tree') {
        const m = r + o.r;
        if (d < m && d > 1e-5) { p.x += (dx / d) * (m - d); p.z += (dz / d) * (m - d); hit = true; }
      } else if (type === 'rock') {
        if (d > o.R + r) continue;
        for (let i = 0; i < 6; i++) {
          const k = min(rockLocal(o, p.x, p.y + 0.35, p.z), rockLocal(o, p.x, p.y + 0.9, p.z)) * min(o.sx, o.sz) - r * 0.8;
          if (k >= 0) break;
          const ux = d > 0.01 ? dx / d : 1, uz = d > 0.01 ? dz / d : 0, s = max(0.03, -k * 0.7);
          p.x += ux * s; p.z += uz * s; hit = true;
        }
      } else if (type === 'log') {
        if (p.y < o.y + o.r * 1.5 && d < o.l + 1) hit = pushSeg(p, r + o.r * 0.8, o.x - o.s * o.l, o.z - o.c * o.l, o.x + o.s * o.l, o.z + o.c * o.l) || hit;
      } else if (type === 'tent' && d < 3.4) for (const w of wallsOf(o)) hit = pushSeg(p, r, ...w) || hit;
    }
    return hit;
  }

  /* ---------- rays: shots, sight and the camera ---------- */
  // dir must be a unit vector. Returns {t, kind, n:[x,y,z], obj} or null.
  function raycast(o, d, far, opt = {}) {
    let best = far, res = null;
    const hit = (t, kind, nx, ny, nz, obj) => { if (t < best && t >= 0) { best = t; res = { t, kind, n: [nx, ny, nz], obj }; } };
    const [ox, oy, oz] = o, [dx, dy, dz] = d, hl2 = dx * dx + dz * dz;
    const close = (x, z, r) => {
      const t = hl2 > 1e-6 ? clamp(((x - ox) * dx + (z - oz) * dz) / hl2, 0, best) : 0;
      return hypot(ox + dx * t - x, oz + dz * t - z) < r;
    };
    const list = gather(ox, oz, dx, dz, far);
    for (const { type, o: t } of list) {
      if (type !== 'tree' || !close(t.x, t.z, t.r + 0.05)) continue;
      const ex = ox - t.x, ez = oz - t.z, b = ex * dx + ez * dz, c = ex * ex + ez * ez - t.r * t.r, q = b * b - hl2 * c;
      if (q < 0 || hl2 < 1e-6 || c < 0) continue;
      const k = (-b - sqrt(q)) / hl2, y = oy + dy * k;
      if (k > 0 && y < t.y + t.h && y > t.y - 1) hit(k, 'tree', (ex + dx * k) / t.r, 0, (ez + dz * k) / t.r, t);
    }
    for (const { type, o: r } of list) {
      if (type !== 'rock' || !close(r.x, r.z, r.R)) continue;
      const ex = ox - r.x, ey = oy - r.y, ez = oz - r.z, b = ex * dx + ey * dy + ez * dz, q = b * b - (ex * ex + ey * ey + ez * ez - r.R * r.R);
      if (q < 0) continue;
      const t1 = min(-b + sqrt(q), best), st = 0.12;
      let t = max(-b - sqrt(q), 0);
      if (rockLocal(r, ox + dx * t, oy + dy * t, oz + dz * t) < 0) { if (t > 0) hit(t, 'rock', -dx, -dy, -dz, r); continue; }
      for (; t < t1; t += st)
        if (rockLocal(r, ox + dx * t, oy + dy * t, oz + dz * t) < 0) {
          let a = t - st, c = t;
          for (let i = 0; i < 6; i++) { const m = (a + c) / 2; rockLocal(r, ox + dx * m, oy + dy * m, oz + dz * m) < 0 ? (c = m) : (a = m); }
          const x = ox + dx * a, y = oy + dy * a, z = oz + dz * a, e = 0.12;
          const f = (i, j, k) => rockLocal(r, x + i, y + j, z + k);
          const nx = f(e, 0, 0) - f(-e, 0, 0), ny = f(0, e, 0) - f(0, -e, 0), nz = f(0, 0, e) - f(0, 0, -e), l = hypot(nx, ny, nz) || 1;
          hit(a, 'rock', nx / l, ny / l, nz / l, r);
          break;
        }
    }
    for (const { type, o: l } of list) {
      if (type !== 'log' || !close(l.x, l.z, l.l + l.r)) continue;
      // cylinder lying along (s, c)
      const ex = ox - l.x, ey = oy - l.y - l.r * 0.7, ez = oz - l.z, da = dx * l.s + dz * l.c, ea = ex * l.s + ez * l.c;
      const A = 1 - da * da, B = ex * dx + ey * dy + ez * dz - ea * da, C = ex * ex + ey * ey + ez * ez - ea * ea - l.r * l.r, q = B * B - A * C;
      if (q < 0 || A < 1e-6 || C < 0) continue;
      const t = (-B - sqrt(q)) / A, a = ea + da * t;
      if (t > 0 && abs(a) < l.l) hit(t, 'log', (ex + dx * t - l.s * a) / l.r, (ey + dy * t) / l.r, (ez + dz * t - l.c * a) / l.r, l);
    }
    if (opt.tents !== false)
      for (const { type, o: t } of list) {
        if (type !== 'tent' || !close(t.x, t.z, 2.9)) continue;
        // into tent space: x across, z along the ridge (door at +z)
        const ex = ox - t.x, ez = oz - t.z, lx = ex * t.c - ez * t.s, lz = ex * t.s + ez * t.c, ly = oy - t.y;
        const vx = dx * t.c - dz * t.s, vz = dx * t.s + dz * t.c, L = hypot(t.h, t.hw);
        for (const s of [-1, 1]) {
          const nx = (s * t.h) / L, ny = t.hw / L, den = vx * nx + dy * ny;
          if (abs(den) < 1e-6) continue;
          const k = ((t.h * t.hw) / L - lx * nx - ly * ny) / den, z = lz + vz * k, y = ly + dy * k, f = den > 0 ? -1 : 1;
          if (k > 0.02 && abs(z) < t.hl && y > -0.2 && y < t.h) hit(k, 'tent', f * nx * t.c, f * ny, -f * nx * t.s, t);
        }
        if (abs(vz) > 1e-6) {
          const k = (-t.hl - lz) / vz, x = lx + vx * k, y = ly + dy * k, f = vz > 0 ? -1 : 1;
          if (k > 0.02 && y > -0.2 && y < t.h * (1 - abs(x) / t.hw)) hit(k, 'tent', f * t.s, 0, f * t.c, t);
        }
      }
    if (opt.ground !== false) {
      let a = 0, st = 0.5;
      for (let t = 0; t < best + st; t += st) {
        const y = oy + dy * t - groundHeight(ox + dx * t, oz + dz * t);
        if (y < 0) {
          let c = t;
          for (let i = 0; i < 6; i++) { const m = (a + c) / 2; oy + dy * m < groundHeight(ox + dx * m, oz + dz * m) ? (c = m) : (a = m); }
          const n = groundNormal(ox + dx * a, oz + dz * a);
          hit(a, 'ground', n[0], n[1], n[2], null);
          break;
        }
        a = t;
        st = clamp(y * 0.55, 0.3, 4);
        if (y > 32 && dy >= 0) break;
      }
    }
    return res;
  }
  function clear(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = hypot(dx, dy, dz);
    return l < 0.05 || !raycast(a, [dx / l, dy / l, dz / l], l - 0.05);
  }
  const find = (type, x, z, f) => { for (const e of here(x, z)) if (e.type === type && f(e.o)) return e.o; };
  const inTent = (x, z) => find('tent', x, z, (t) => { const ex = x - t.x, ez = z - t.z; return abs(ex * t.c - ez * t.s) < t.hw && abs(ex * t.s + ez * t.c) < t.hl; });
  const inTall = (x, z) => !!find('tall', x, z, (g) => hypot(x - g.x, z - g.z) < g.r);
  const inBush = (x, z) => !!find('bush', x, z, (g) => hypot(x - g.x, z - g.z) < g.r);
  // what your boots are on, for the sound
  const surface = (x, z) => (inTent(x, z) ? 'cloth' : hypot(x, z) < 9 ? 'dirt' : inTall(x, z) || inBush(x, z) ? 'brush' : flat(x, z) < 0.8 || find('rock', x, z, (r) => hypot(x - r.x, z - r.z) < r.R + 1.1) ? 'gravel' : 'grass');
  return { seed, trees, near, rocks, tents, logs, bushes, tall, crates, loot, here, collide, raycast, clear, inTent, inTall, inBush, surface, height: groundHeight };
}
