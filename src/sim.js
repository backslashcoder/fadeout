// The rules of a match. No graphics and no browser code: a game server can run this same file.
import { sin, cos, hypot, min, max, clamp, lerp, sm, rng, atan2, PI, sqrt } from './util.js';
import { groundNormal } from './map.js';
import { MAP_R, LIVES, MOVE, BODY, GUNS, LOOT, LOOT_BACK, SWAP, BALLOON, HIT, FOG_GRACE, ZONE, FINAL_STEP } from './config.js';

export const forward = (yaw, pitch) => [-sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch)];
export const blankInput = () => ({ mx: 0, mz: 0, yaw: 0, pitch: 0, fire: false, jump: false, crouch: false, balloon: false, reload: false, scope: false, take: false, slot: 0, aim: null }); // slot: 1 to 3 asks for that gun
export const newGun = (k) => ({ k, mag: GUNS[k].mag, res: GUNS[k].reserve });
export const held = (p) => p.guns[p.slot];
export const spec = (p) => GUNS[p.guns[p.slot].k];

export class Match {
  constructor(map, list, seed = 1) {
    this.map = map;
    this.rand = rng(seed * 7919 + 3);
    this.time = 0;
    this.over = false;
    this.replica = false; // true on a phone in an online match: it shows and predicts, the server decides
    this.quiet = false; // true while past moves are being replayed
    this.winner = null;
    this.events = []; // read and emptied by whoever is drawing or broadcasting
    this.shots = [];
    this.nextShot = 1;
    this.crates = map.crates.map((c) => ({ ...c, back: 0 }));
    this.loot = this.layGuns();
    this.zone = { x: 0, z: 0, r: MAP_R, step: 0, t: ZONE[0].wait, shrinking: false, from: { x: 0, z: 0, r: MAP_R }, next: null };
    this.pickNext();
    const a0 = this.rand() * 6.28;
    this.players = list.map((p, i) => {
      const s = this.findSpot(a0 + (i / list.length) * 2 * PI, 0.62);
      return {
        id: i, name: p.name, color: p.color, bot: !!p.bot, skill: p.skill ?? 0.5, input: blankInput(),
        x: s.x, y: map.height(s.x, s.z), z: s.z, vx: 0, vy: 0, vz: 0, yaw: atan2(s.x, s.z), pitch: 0, grounded: true,
        crouch: 0, side: 1, lean: 0, lives: LIVES, state: 'alive', t: 0, protect: 2, fog: 0,
        guns: [newGun('pistol'), null, null], slot: 0, swap: 0, scope: false, cool: 0, reload: 0, balloons: BALLOON.count, throwCool: 0, step: 0, noise: 0,
        n: i, hits: 0, fired: 0, place: 0, lastHitBy: null, drip: 0,
      };
    });
    this.players.forEach((p) => { p.input.yaw = p.yaw; });
  }
  emit(type, data) { if (!this.quiet) this.events.push({ type, ...data }); }
  get alive() { return this.players.filter((p) => p.state !== 'out'); }

  // Which gun lies where is decided afresh each match. High ground favours the long guns.
  layGuns() {
    const deck = Object.entries(LOOT).flatMap(([k, n]) => Array(n).fill(k)), long = ['sniper', 'marksman', 'rifle'];
    return this.map.loot.map((s) => {
      const k = s.high && this.rand() < 0.6 ? long[(this.rand() * 3) | 0] : deck[(this.rand() * deck.length) | 0], full = s.high || this.rand() < 0.8;
      return { id: s.id, x: s.x, y: s.y, z: s.z, gun: full ? newGun(k) : null, back: full ? 0 : LOOT_BACK };
    });
  }
  // walk over a gun to pick it up if there is room; with both hands full, ask to trade
  loots(p) {
    for (const s of this.loot) {
      if (!s.gun || hypot(s.x - p.x, s.z - p.z) > 1.3) continue;
      const same = p.guns.find((g) => g?.k === s.gun.k), room = p.guns.indexOf(null), G = GUNS[s.gun.k];
      if (same) {
        if (same.res >= G.reserve * 1.5) continue;
        same.res = min(G.reserve * 1.5, same.res + s.gun.mag + s.gun.res); this.setLoot(s, null); this.emit('ammo', { id: p.id, k: same.k });
      } else if (room > 0) { p.guns[room] = s.gun; p.slot = room; p.swap = SWAP; p.reload = 0; this.setLoot(s, null); this.emit('gun', { id: p.id, k: p.guns[room].k }); }
      else if (p.input.take) { const i = p.slot || 1, old = p.guns[i]; p.guns[i] = s.gun; p.slot = i; p.swap = SWAP; p.reload = 0; this.setLoot(s, old); this.emit('gun', { id: p.id, k: p.guns[i].k }); }
    }
  }
  setLoot(s, gun) { s.gun = gun; s.back = gun ? 0 : LOOT_BACK; this.emit('loot', { spot: s.id, k: gun ? gun.k : null }); }

  /* ---------- the shrinking circle ---------- */
  pickNext() {
    const z = this.zone, s = ZONE[z.step];
    if (!s) { z.next = null; return; }
    const a = this.rand() * 6.283, d = sqrt(this.rand()) * (z.r - s.r) * 0.85;
    z.next = { x: z.x + cos(a) * d, z: z.z + sin(a) * d, r: s.r };
  }
  zoneTick(dt) {
    const z = this.zone;
    if (z.step >= ZONE.length) return;
    z.t -= dt;
    const s = ZONE[z.step];
    if (!z.shrinking) {
      if (z.t <= 0) { z.shrinking = true; z.t = s.shrink; z.from = { x: z.x, z: z.z, r: z.r }; this.emit('zone', { step: z.step }); }
      return;
    }
    const k = clamp(1 - z.t / s.shrink, 0, 1);
    z.x = lerp(z.from.x, z.next.x, k); z.z = lerp(z.from.z, z.next.z, k); z.r = lerp(z.from.r, z.next.r, k);
    if (z.t <= 0) {
      z.step++; z.shrinking = false; z.t = ZONE[z.step]?.wait ?? 0;
      this.pickNext();
      this.emit('zoneSet', { step: z.step });
    }
  }
  outside(p) { return hypot(p.x - this.zone.x, p.z - this.zone.z) > this.zone.r; }

  // a clear spot inside both circles, away from everyone still playing
  findSpot(a, d) {
    const z = this.zone, t = z.next && z.next.r > 4 ? z.next : z, free = a === undefined;
    let best = null, score = -1e9;
    for (let i = 0; i < 40; i++) {
      const A = free ? this.rand() * 6.283 : a + (this.rand() - 0.5) * 0.5, D = free ? sqrt(this.rand()) * t.r * 0.9 : MAP_R * (d + (this.rand() - 0.5) * 0.16);
      const p = { x: (free ? t.x : 0) + cos(A) * D, z: (free ? t.z : 0) + sin(A) * D };
      p.y = this.map.height(p.x, p.z);
      const q = { ...p };
      if (this.map.collide(q, 0.7)) continue;
      let s = this.rand() * 4;
      if (free) for (const o of this.alive) {
        const k = hypot(o.x - p.x, o.z - p.z);
        s += min(k, 30) * 0.5 - (k < 45 && this.map.clear([o.x, o.y + 1.6, o.z], [p.x, p.y + 1.2, p.z]) ? 12 : 0);
      }
      if (s > score) { score = s; best = p; }
    }
    return best || { x: t.x, z: t.z };
  }

  /* ---------- body ---------- */
  height(p) { return lerp(BODY.stand, BODY.crouch, p.crouch); }
  eye(p) { const r = p.lean * 0.42; return [p.x + cos(p.yaw) * r, p.y + this.height(p) - 0.14, p.z - sin(p.yaw) * r]; }
  muzzle(p) {
    const f = forward(p.yaw, p.pitch), s = p.side * 0.17 + p.lean * 0.42;
    return [p.x + cos(p.yaw) * s + f[0] * 0.55, p.y + this.height(p) - 0.36 + f[1] * 0.55, p.z - sin(p.yaw) * s + f[2] * 0.55];
  }
  // spheres that paint can hit
  parts(p) {
    const h = this.height(p), c = cos(p.yaw), s = sin(p.yaw), f = p.crouch * 0.1, l = p.lean;
    const at = (y, k, r, n) => [p.x + c * l * k - s * f, p.y + y, p.z - s * l * k - c * f, r, n];
    return [at(h - 0.16, 0.42, 0.17, 'head'), at(h - 0.48, 0.34, 0.25, 'chest'), at(h - 0.78, 0.2, 0.23, 'chest'), at((h - 0.8) * 0.62, 0.08, 0.2, 'legs'), at(0.2, 0, 0.19, 'legs')];
  }
  hidden(p) { // how much cover soft plants give: 0 none, 1 well hidden
    const still = hypot(p.vx, p.vz) < 0.6;
    if (this.map.inBush(p.x, p.z)) return p.crouch > 0.5 ? (still ? 1 : 0.5) : 0.35;
    if (this.map.inTall(p.x, p.z)) return p.crouch > 0.5 ? (still ? 0.95 : 0.5) : 0.15;
    return 0;
  }
  canSee(a, b) {
    const e = this.eye(a);
    return this.parts(b).some((q, i) => i !== 2 && this.map.clear(e, [q[0], q[1], q[2]]));
  }

  move(p, dt) {
    const I = p.input, busy = p.state !== 'alive';
    p.yaw = I.yaw; p.pitch = clamp(I.pitch, -1.2, 1.2);
    let mx = busy ? 0 : I.mx, mz = busy ? 0 : I.mz, m = hypot(mx, mz);
    if (m > 1) { mx /= m; mz /= m; m = 1; }
    const c = cos(p.yaw), s = sin(p.yaw);
    // near something solid and standing still: tuck in, and lean out to shoot
    const f = forward(p.yaw, 0);
    if (++p.n % 6 === 0) {
      const y = p.y + 0.7, w = this.map.raycast([p.x, y, p.z], f, 1.7, { tents: false, ground: false });
      p.cover = !!w;
      if (w) {
        const top = this.map.raycast([p.x, p.y + 1.45, p.z], f, 2, { tents: false, ground: false });
        p.low = !top;
        const gap = (k) => { const r = this.map.raycast([p.x + c * k, p.y + 1.3, p.z - s * k], f, 5, { tents: false, ground: false }); return r ? r.t : 5; };
        const R = gap(0.62), L = gap(-0.62);
        if (top && Math.abs(R - L) > 0.6) p.side = R > L ? 1 : -1;
      } else p.low = false;
    }
    const tuck = p.cover && p.low && m < 0.15 && !I.fire && !p.throwCool;
    const wantC = I.crouch || tuck ? 1 : 0;
    p.crouch += (((I.fire && p.cover && p.low) ? 0 : wantC) - p.crouch) * min(1, dt * 11);
    p.lean += ((I.fire && p.cover && !p.low ? p.side : 0) - p.lean) * min(1, dt * 12);

    let top = m > 0.75 ? MOVE.run : MOVE.walk * (m / 0.75);
    top = lerp(top, min(top, MOVE.crouch), p.crouch);
    if (I.fire) top = min(top, MOVE.walk * 1.6);
    if (p.scope) top = min(top, MOVE.walk * (spec(p).scope ? 0.7 : 1.1));
    if (p.state === 'alive' && mz > 0.3) top *= 0.75; // slower backwards
    const n = this.map.height(p.x + p.vx * 0.12, p.z + p.vz * 0.12) - this.map.height(p.x, p.z);
    top *= clamp(1 - n * 0.9, 0.55, 1.15);
    const tx = m > 0.05 ? ((mx * c + mz * s) / m) * top : 0, tz = m > 0.05 ? ((-mx * s + mz * c) / m) * top : 0;
    const k = min(1, dt * (p.grounded ? MOVE.accel : 2));
    p.vx += (tx - p.vx) * k; p.vz += (tz - p.vz) * k;
    if (I.jump && p.grounded && !busy) { p.vy = MOVE.jump; p.grounded = false; this.emit('jump', { id: p.id }); }
    const px = p.x, pz = p.z;
    p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt; p.vy -= MOVE.gravity * dt;
    // cliffs: too steep to walk up, so you go along them, and slide off if you land on one
    const g0 = this.map.height(px, pz), g1 = this.map.height(p.x, p.z);
    if (p.y < g1 + 0.35) {
      const N = groundNormal(p.x, p.z, this.nrm ??= [0, 1, 0]);
      if (N[1] < MOVE.steep) {
        const l = hypot(N[0], N[2]) || 1, ux = N[0] / l, uz = N[2] / l, into = p.vx * ux + p.vz * uz; // u points downhill
        if (into < 0 && g1 > g0) {
          p.vx -= into * ux; p.vz -= into * uz; p.x = px + p.vx * dt; p.z = pz + p.vz * dt;
          if (this.map.height(p.x, p.z) > max(g0, p.y) + 0.06) { p.x = px; p.z = pz; }
        }
        if (p.grounded || p.vy < 0) { p.x += ux * 3.4 * dt; p.z += uz * 3.4 * dt; }
      }
    }
    this.map.collide(p, MOVE.radius);
    for (const o of this.players) if (o !== p && o.state !== 'out') {
      const dx = p.x - o.x, dz = p.z - o.z, d = hypot(dx, dz);
      if (d < 0.6 && d > 1e-4) { p.x += (dx / d) * (0.6 - d) * 0.5; p.z += (dz / d) * (0.6 - d) * 0.5; }
    }
    const R = hypot(p.x, p.z);
    if (R > MAP_R + 5) { p.x *= (MAP_R + 5) / R; p.z *= (MAP_R + 5) / R; }
    const g = this.map.height(p.x, p.z);
    if (p.y <= g + (p.grounded && p.vy <= 0 ? 0.35 : 0)) {
      if (!p.grounded && p.vy < -4) this.emit('land', { id: p.id });
      p.y = g; p.vy = 0; p.grounded = true;
    } else p.grounded = false;
    const sp = hypot(p.x - px, p.z - pz) / dt;
    p.speed = sp;
    if (p.grounded && sp > 0.5) {
      p.step += (sp * dt) / (sp > 3.4 ? 1.55 : 0.95);
      if (p.step >= 1) { p.step -= 1; this.emit('step', { id: p.id, loud: sp > 3.4 ? 1 : p.crouch > 0.5 ? 0.12 : 0.35, surface: this.map.surface(p.x, p.z) }); if (p.lives < LIVES) this.emit('drip', { id: p.id }); }
    }
    p.noise = max(0, p.noise - dt * 1.5, sp > 3.4 ? 14 : 0);
  }

  /* ---------- paint ---------- */
  weapon(p, dt) {
    const I = p.input;
    p.cool -= dt; p.throwCool = max(0, p.throwCool - dt); p.swap = max(0, p.swap - dt);
    if (I.slot && I.slot - 1 !== p.slot && p.guns[I.slot - 1] && p.state === 'alive') { p.slot = I.slot - 1; p.swap = SWAP; p.reload = 0; p.cool = 0; this.emit('swap', { id: p.id }); }
    const g = held(p), G = GUNS[g.k];
    if (p.reload > 0) {
      p.reload -= dt;
      if (p.reload <= 0) { const n = min(G.mag - g.mag, g.res); g.mag += n; g.res -= n; }
    }
    p.scope = I.scope && p.state === 'alive' && p.reload <= 0 && p.swap <= 0;
    if (p.state !== 'alive') return;
    if ((I.reload || g.mag === 0) && p.reload <= 0 && p.swap <= 0 && g.mag < G.mag && g.res > 0) { p.reload = G.reload; p.scope = false; this.emit('reload', { id: p.id, k: g.k }); }
    const ready = p.cover ? (p.low ? p.crouch < 0.35 : Math.abs(p.lean) > 0.6) : true; // finish the peek first
    if (I.fire && p.cool <= 0 && p.reload <= 0 && p.swap <= 0 && ready) {
      if (g.mag > 0) {
        g.mag--; p.cool = G.rate; p.noise = G.loud; p.protect = 0; p.fired++;
        const still = p.scope ? (G.scope ? 0.05 : 0.5) : 1;
        this.shoot(p, this.muzzle(p), G, G.spread * still + G.run * sm(2.6, 5, p.speed || 0) + (p.grounded ? 0 : 0.03));
      } else { p.cool = 0.4; this.emit('empty', { id: p.id }); }
    }
    if (I.balloon && p.balloons > 0 && !p.throwCool) {
      p.balloons--; p.throwCool = 0.8; p.noise = 12; p.protect = 0;
      const f = forward(p.yaw, clamp(p.pitch + 0.34, -0.6, 1.1)), e = this.eye(p);
      const q = { id: this.nextShot++, owner: p.id, lag: p.lag || 0, color: p.color, balloon: true, x: e[0] + f[0] * 0.5, y: e[1] + 0.1, z: e[2] + f[2] * 0.5, vx: f[0] * BALLOON.speed + p.vx * 0.5, vy: f[1] * BALLOON.speed, vz: f[2] * BALLOON.speed + p.vz * 0.5, life: 5 };
      if (!this.quiet) this.shots.push(q);
      this.emit('throw', { id: p.id, q });
    }
  }
  shoot(p, o, G, spread) {
    if (this.quiet) return;
    let d = forward(p.yaw, p.pitch);
    const a = p.input.aim;
    if (a) { // where the crosshair points in the world
      const v = [a[0] - o[0], a[1] - o[1], a[2] - o[2]], l = hypot(...v);
      if (l > 1) { const u = v.map((x) => x / l); if (u[0] * d[0] + u[1] * d[1] + u[2] * d[2] > 0.7) d = u; }
      // the gun is set up so paint is level with the crosshair out to `zero` metres, then drops
      const t = min(l, G.zero) / G.speed;
      d[1] += (0.5 * G.drop * t * t) / max(min(l, G.zero), 1);
    }
    const c = cos(p.yaw), s = sin(p.yaw), k = held(p).k, qs = [];
    for (let i = 0; i < (G.pellets || 1); i++) {
      const g = () => (this.rand() + this.rand() - 1) * spread * 1.6, r = g(), e = [d[0] + c * r, d[1] + g(), d[2] - s * r], l = hypot(...e);
      qs.push({ id: this.nextShot++, k, owner: p.id, lag: p.lag || 0, color: p.color, x: o[0], y: o[1], z: o[2], vx: (e[0] / l) * G.speed, vy: (e[1] / l) * G.speed, vz: (e[2] / l) * G.speed, life: G.life, through: 0 });
    }
    this.shots.push(...qs);
    this.emit('shot', { id: p.id, at: o, k, qs });
  }
  shotTick(q, dt) {
    q.life -= dt;
    if (q.life <= 0) return false;
    q.vy -= (q.balloon ? BALLOON.drop : GUNS[q.k].drop) * dt;
    const sp = hypot(q.vx, q.vy, q.vz), d = [q.vx / sp, q.vy / sp, q.vz / sp], o = [q.x, q.y, q.z], L = sp * dt;
    let w = this.map.raycast(o, d, L), hitP = null, part = '', pt = w ? w.t : L;
    for (const p of this.players) {
      if (p.id === q.owner || p.state !== 'alive') continue;
      const body = this.past(p, q.lag);
      if (hypot(body.x - q.x, body.z - q.z) > L + 1.5) continue;
      for (const [x, y, z, r0, n] of this.parts(body)) {
        const r = r0 + (q.balloon ? 0.12 : 0.02), ex = o[0] - x, ey = o[1] - y, ez = o[2] - z, b = ex * d[0] + ey * d[1] + ez * d[2], c = ex * ex + ey * ey + ez * ez - r * r, k = b * b - c;
        if (k < 0 || (c > 0 && b > 0)) continue;
        const t = max(0, -b - sqrt(k));
        if (t < pt) { pt = t; hitP = p; part = n; }
      }
    }
    const at = [o[0] + d[0] * pt, o[1] + d[1] * pt, o[2] + d[2] * pt];
    if (hitP) {
      if (this.replica) { if (q.balloon) this.burst(q, at, [0, 1, 0]); return false; } // the server says who was hit
      if (q.balloon) this.burst(q, at, [0, 1, 0]);
      else { this.emit('splat', { at, n: d.map((v) => -v), color: q.color, kind: 'player', target: hitP.id, part }); this.hit(hitP, q.owner, part === 'head' ? 'head' : 'paint', (part === 'head' && GUNS[q.k].head) || 1); }
      return false;
    }
    if (w) {
      if (q.balloon) { this.burst(q, at, w.n); return false; }
      this.emit('splat', { at, n: w.n, color: q.color, kind: w.kind });
      if (w.kind === 'tent' && q.through++ < 2) { // cloth lets paint through
        q.x = at[0] + d[0] * 0.06; q.y = at[1] + d[1] * 0.06; q.z = at[2] + d[2] * 0.06;
        return true;
      }
      return false;
    }
    q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    return true;
  }
  burst(q, at, n) {
    const o = [at[0] + n[0] * 0.25, at[1] + n[1] * 0.25, at[2] + n[2] * 0.25];
    this.emit('burst', { at: o, n, color: q.color });
    if (this.replica) return;
    for (const p of this.players) {
      if (p.state !== 'alive' || p.id === q.owner) continue;
      if (hypot(p.x - o[0], p.y + 0.8 - o[1], p.z - o[2]) < BALLOON.radius && this.parts(p).some((b) => this.map.clear(o, [b[0], b[1], b[2]]))) this.hit(p, q.owner, 'balloon');
    }
  }
  hit(p, by, how, lives = 1) {
    if (p.state !== 'alive' || p.protect > 50 || (p.protect > 0 && how !== 'fog') || this.over) return;
    const who = this.players[by];
    p.lives = max(0, p.lives - lives); p.scope = false; p.t = HIT.down; p.reload = 0; p.fog = 0; p.lastHitBy = by ?? null;
    if (who) who.hits++;
    p.state = 'down';
    if (p.lives <= 0) {
      p.place = this.alive.length;
      const left = this.players.filter((o) => o.lives > 0);
      if (left.length === 1) left[0].protect = 99; // the match is decided
    }
    this.emit('hit', { id: p.id, by, how, took: lives, lives: p.lives, color: who ? who.color : null });
  }
  finish(p) {
    if (p.lives <= 0) { p.state = 'out'; this.emit('out', { id: p.id, place: p.place }); this.checkEnd(); return; }
    p.state = 'alive'; p.protect = HIT.protect;
    if (this.zone.step < FINAL_STEP) {
      const s = this.findSpot();
      p.x = s.x; p.z = s.z; p.y = this.map.height(p.x, p.z); p.vx = p.vy = p.vz = 0;
      this.emit('move', { id: p.id });
    }
    for (const g of p.guns) if (g) g.mag = GUNS[g.k].mag;
    p.swap = 0; p.cool = 0;
    this.emit('back', { id: p.id });
  }
  checkEnd() {
    const a = this.players.filter((p) => p.lives > 0);
    if (a.length > 1 || this.over) return;
    this.over = true;
    this.winner = a[0] || this.players.find((p) => p.place === 1) || this.players[0];
    this.winner.place = 1;
    this.emit('over', { id: this.winner.id });
  }

  // where someone was a moment ago: a shot is judged against what its shooter could see
  past(p, lag) {
    if (!lag || !p.trail?.length) return p;
    const n = p.trail.length, i = n - Math.round(lag * 60);
    return i >= n ? p : p.trail[max(0, i)];
  }
  remember() {
    for (const p of this.players) {
      const t = (p.trail ??= []);
      t.push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, crouch: p.crouch, lean: p.lean });
      if (t.length > 24) t.shift();
    }
  }
  playerTick(p, dt) {
    if (p.state === 'out') return;
    if (p.state === 'down') { p.t -= dt; this.move(p, dt); if (p.t <= 0 && !this.replica) this.finish(p); return; }
    p.protect = max(0, p.protect - dt);
    this.move(p, dt);
    if (this.over) return;
    this.weapon(p, dt);
    if (this.outside(p)) {
      p.fog += dt;
      if (p.fog > FOG_GRACE && !this.replica) this.hit(p, null, 'fog');
    } else p.fog = max(0, p.fog - dt * 2);
    if (this.replica) return;
    this.loots(p);
    for (const c of this.crates) {
      if (c.back > 0 || hypot(c.x - p.x, c.z - p.z) > 1.1) continue;
      if (p.balloons >= BALLOON.max && p.guns.every((g) => !g || g.res >= GUNS[g.k].reserve * 1.5)) continue;
      for (const g of p.guns) if (g) g.res = min(GUNS[g.k].reserve * 1.5, g.res + GUNS[g.k].mag * 2);
      p.balloons = min(BALLOON.max, p.balloons + 1); c.back = 40;
      this.emit('pickup', { id: p.id, crate: c.id });
    }
  }
  // players marked `online` are moved by the server as their own commands arrive
  step(dt) {
    this.time += dt;
    if (!this.over) this.zoneTick(dt);
    for (const p of this.players) if (!p.online) this.playerTick(p, dt);
    for (const c of this.crates) c.back = max(0, c.back - dt);
    for (const s of this.loot) if (!s.gun && (s.back -= dt) <= 0) { if (this.outside(s)) s.back = LOOT_BACK; else { const k = Object.keys(LOOT)[(this.rand() * 5) | 0]; this.setLoot(s, newGun(k)); } }
    this.flyShots(dt);
  }
  flyShots(dt) { this.shots = this.shots.filter((q) => this.shotTick(q, dt)); }
}
