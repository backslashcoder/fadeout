// The hill camp: ground height, where everything stands, and what blocks people, shots and sight.
import { sin, cos, abs, min, max, sqrt, hypot, PI, clamp, sm, fbm, ridge, rng, atan2 } from './util.js';
import { MAP_R } from './config.js';

const bump = (x, z, cx, cz, r, h) => {
  const d = hypot(x - cx, z - cz) / r;
  return d >= 1 ? 0 : h * (1 - d * d) * (1 - d * d);
};

export function groundHeight(x, z) {
  const d = hypot(x, z);
  let h = (fbm(x * 0.028 + 5, z * 0.028 + 9, 3) - 0.5) * 13 + (fbm(x * 0.11, z * 0.11, 2) - 0.5) * 1.1;
  h += bump(x, z, -27, -25, 26, 7.5); // lookout hill
  h += bump(x, z, 34, 20, 24, 5.5); // east shoulder
  h -= bump(x, z, 24, -30, 22, 4); // north-east hollow
  h -= bump(x, z, -30, 27, 20, 3.4);
  h = h * sm(3, 19, d) + 0.25 * (1 - sm(3, 19, d)); // the camp sits on level ground
  h += sm(MAP_R + 1, MAP_R + 46, d) * 20; // slopes close the valley in
  if (d > 100) {
    const k = sm(100, 520, d);
    h += k * (ridge(x * 0.0021 + 3, z * 0.0021 + 7, 6) * 330 - 30);
  }
  return h;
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
  const trees = [], rocks = [], tents = [], logs = [], bushes = [], tall = [], crates = [];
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

  for (const [x, z, a, l] of [[3.2, 1.6, 1.1, 1.3], [-3.1, 1.8, -1.0, 1.3], [0.3, -3.5, 1.57, 1.4], [17, -9, 0.4, 2.3], [-20, 6, 1.3, 2.5], [8, 26, 0.2, 2.4], [-13, -28, 2.0, 2.4], [30, 4, 2.6, 2.2], [-40, -4, 0.7, 2.4], [18, 42, 1.2, 2.4]])
    logs.push({ x, z, y: groundHeight(x, z), a, l, r: l > 2 ? 0.42 : 0.26, c: cos(a), s: sin(a) });

  // rocks: hand-placed giants, then a scatter
  const rockAt = (x, z, s, k) => {
    const sx = s * (0.9 + R() * 0.45), sy = s * (0.8 + R() * 0.45), sz = s * (0.9 + R() * 0.4), yaw = R() * 6.28;
    rocks.push({ x, z, y: groundHeight(x, z) + sy * 0.28, sx, sy, sz, yaw, c: cos(yaw), s: sin(yaw), kind: k % 5, R: max(sx, sy, sz) * 1.15 });
  };
  [[-27, -23, 3.1], [-22, -30, 2.2], [19, 12, 2.7], [-17, 17, 2.8], [5, -20, 2.5], [35, 17, 3], [24, -22, 2.4], [-44, 8, 3], [2, 38, 2.9], [48, -8, 2.8], [-12, -47, 3], [20, -48, 2.9], [-34, 42, 2.8], [40, 40, 2.6]].forEach(([x, z, s], i) => rockAt(x, z, s, i));
  for (let i = 0, n = 0; i < 900 && n < 36; i++) {
    const a = R() * 6.283, d = 15 + sqrt(R()) * 52, x = cos(a) * d, z = sin(a) * d, s = 0.8 + R() * R() * 1.5;
    if (free(x, z, s + 2.4)) { rockAt(x, z, s, i); n++; }
  }

  // trees gather into woods, with open ground between
  for (let i = 0; i < 6000 && trees.length < 270; i++) {
    const a = R() * 6.283, d = 14 + sqrt(R()) * 90, x = cos(a) * d, z = sin(a) * d;
    const wood = fbm(x * 0.045 + 31, z * 0.045 + 3, 2);
    if (R() > sm(0.4, 0.62, wood) + (d > MAP_R + 3 ? 0.5 : 0.1) || !free(x, z, d > MAP_R ? 1.6 : 2.0)) continue;
    const pine = fbm(x * 0.03 + 70, z * 0.03, 2) > 0.44, s = pine ? 1.0 + R() * 0.75 : 0.95 + R() * 0.5;
    trees.push({ x, z, y: groundHeight(x, z), pine, s, r: (pine ? 0.31 : 0.29) * s, h: (pine ? 9 : 5) * s, yaw: R() * 6.28, hue: R() });
  }
  for (let i = 0; i < 2500 && bushes.length < 95; i++) {
    const a = R() * 6.283, d = 13 + sqrt(R()) * 60, x = cos(a) * d, z = sin(a) * d;
    if (!free(x, z, 1.0)) continue;
    const s = 1.5 + R() * 0.9;
    bushes.push({ x, z, y: groundHeight(x, z), s, r: 0.62 * s, yaw: R() * 6.28, hue: R() });
  }
  for (let i = 0; i < 400 && tall.length < 17; i++) {
    const a = R() * 6.283, d = 18 + sqrt(R()) * 42, x = cos(a) * d, z = sin(a) * d, r = 3 + R() * 2.6;
    if (tall.every((o) => hypot(o.x - x, o.z - z) > o.r + r + 3) && free(x, z, 1)) tall.push({ x, z, r });
  }
  // supplies: one in every tent, a few hidden behind rocks
  tents.forEach((t) => crates.push({ x: t.x - t.s * 1.1, z: t.z - t.c * 1.1 }));
  rocks.slice(0, 14).filter((_, i) => i % 2).forEach((r) => {
    const a = atan2(r.z, r.x);
    crates.push({ x: r.x + cos(a) * (r.R + 0.7), z: r.z + sin(a) * (r.R + 0.7) });
  });
  crates.forEach((c, i) => { c.id = i; c.y = groundHeight(c.x, c.z); });

  const near = trees.filter((t) => hypot(t.x, t.z) < MAP_R + 4);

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
    for (const t of near) {
      const dx = p.x - t.x, dz = p.z - t.z, d = hypot(dx, dz), m = r + t.r;
      if (d < m && d > 1e-5) { p.x += (dx / d) * (m - d); p.z += (dz / d) * (m - d); hit = true; }
    }
    for (const o of rocks) {
      const dx = p.x - o.x, dz = p.z - o.z, d = hypot(dx, dz);
      if (d > o.R + r) continue;
      for (let i = 0; i < 6; i++) {
        const k = min(rockLocal(o, p.x, p.y + 0.35, p.z), rockLocal(o, p.x, p.y + 0.9, p.z)) * min(o.sx, o.sz) - r * 0.8;
        if (k >= 0) break;
        const ux = d > 0.01 ? dx / d : 1, uz = d > 0.01 ? dz / d : 0, s = max(0.03, -k * 0.7);
        p.x += ux * s; p.z += uz * s; hit = true;
      }
    }
    for (const l of logs) if (p.y < l.y + l.r * 1.5 && hypot(p.x - l.x, p.z - l.z) < l.l + 1) hit = pushSeg(p, r + l.r * 0.8, l.x - l.s * l.l, l.z - l.c * l.l, l.x + l.s * l.l, l.z + l.c * l.l) || hit;
    for (const t of tents) if (hypot(p.x - t.x, p.z - t.z) < 3.4) for (const w of wallsOf(t)) hit = pushSeg(p, r, ...w) || hit;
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
    for (const t of near) {
      if (!close(t.x, t.z, t.r + 0.05)) continue;
      const ex = ox - t.x, ez = oz - t.z, b = ex * dx + ez * dz, c = ex * ex + ez * ez - t.r * t.r, q = b * b - hl2 * c;
      if (q < 0 || hl2 < 1e-6 || c < 0) continue;
      const k = (-b - sqrt(q)) / hl2, y = oy + dy * k;
      if (k > 0 && y < t.y + t.h && y > t.y - 1) hit(k, 'tree', (ex + dx * k) / t.r, 0, (ez + dz * k) / t.r, t);
    }
    for (const r of rocks) {
      if (!close(r.x, r.z, r.R)) continue;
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
    for (const l of logs) {
      if (!close(l.x, l.z, l.l + l.r)) continue;
      // cylinder lying along (s, c)
      const ex = ox - l.x, ey = oy - l.y - l.r * 0.7, ez = oz - l.z, da = dx * l.s + dz * l.c, ea = ex * l.s + ez * l.c;
      const A = 1 - da * da, B = ex * dx + ey * dy + ez * dz - ea * da, C = ex * ex + ey * ey + ez * ez - ea * ea - l.r * l.r, q = B * B - A * C;
      if (q < 0 || A < 1e-6 || C < 0) continue;
      const t = (-B - sqrt(q)) / A, a = ea + da * t;
      if (t > 0 && abs(a) < l.l) hit(t, 'log', (ex + dx * t - l.s * a) / l.r, (ey + dy * t) / l.r, (ez + dz * t - l.c * a) / l.r, l);
    }
    if (opt.tents !== false)
      for (const t of tents) {
        if (!close(t.x, t.z, 2.9)) continue;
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
        if (y > 14 && dy >= 0) break;
      }
    }
    return res;
  }
  function clear(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = hypot(dx, dy, dz);
    return l < 0.05 || !raycast(a, [dx / l, dy / l, dz / l], l - 0.05);
  }
  const inTent = (x, z) => tents.find((t) => { const ex = x - t.x, ez = z - t.z; return abs(ex * t.c - ez * t.s) < t.hw && abs(ex * t.s + ez * t.c) < t.hl; });
  const inTall = (x, z) => tall.some((g) => hypot(x - g.x, z - g.z) < g.r);
  const inBush = (x, z) => bushes.some((g) => hypot(x - g.x, z - g.z) < g.r);
  // what your boots are on, for the sound
  const surface = (x, z) => (inTent(x, z) ? 'cloth' : hypot(x, z) < 9 ? 'dirt' : inTall(x, z) || inBush(x, z) ? 'brush' : rocks.some((r) => hypot(x - r.x, z - r.z) < r.R + 1.1) ? 'gravel' : 'grass');
  return { seed, trees, near, rocks, tents, logs, bushes, tall, crates, collide, raycast, clear, inTent, inTall, inBush, surface, height: groundHeight };
}
