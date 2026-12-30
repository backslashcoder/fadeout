// Computer players. They only know what they can see and hear, the same as you.
import { hypot, atan2, wrapAngle, clamp, min, max, cos, sin, sm, PI, rng } from './util.js';
import { BODY, GUNS } from './config.js';
import { held } from './sim.js';

// how good each gun is at a distance; bots use it to choose what to hold and what to fetch
const WORTH = { pistol: () => 1, smg: (d) => (d < 22 ? 3 : 1.4), rifle: (d) => (d < 45 ? 2.8 : 2), shotgun: (d) => (d < 11 ? 4 : 0.5), marksman: (d) => (d < 12 ? 1.2 : 2.9), sniper: (d) => (d < 16 ? 0.8 : 3.1) };

export class Bot {
  constructor(id, seed) {
    this.id = id; this.r = rng(seed * 131 + id * 17 + 5);
    this.see = {}; this.target = null; this.last = null; this.goal = null; this.mood = 'roam';
    this.wait = 0; this.think = this.r() * 0.2; this.strafe = 1; this.burst = 0; this.pause = 0; this.stuck = 0; this.errX = 0; this.errY = 0; this.lobT = 4 + this.r() * 6;
  }
  forget() { this.goal = this.last = this.target = null; this.see = {}; }
  // hide on the far side of a rock, tree or tent from whatever worries us
  cover(m, p, from) {
    const z = m.zone, c = z.next && z.next.r > 3 ? z.next : z;
    let best = null, s = 1e9;
    const opts = [...m.map.rocks.filter((r) => d0(r, p) < 75).map((r) => ({ x: r.x, z: r.z, r: r.R * 0.85 + 0.55 })), ...m.map.bushes.map((b) => ({ x: b.x, z: b.z, r: 0, soft: 1 })), ...m.map.tents.map((t) => ({ x: t.x, z: t.z, r: 0, soft: 1, tent: t }))];
    for (const o of opts) {
      if (hypot(o.x - c.x, o.z - c.z) > max(c.r - 1, 1)) continue;
      const a = from ? atan2(o.z - from.z, o.x - from.x) : this.r() * 6.283;
      const g = { x: o.x + cos(a) * o.r, z: o.z + sin(a) * o.r, hide: true, tent: o.tent };
      const d = hypot(g.x - p.x, g.z - p.z) + this.r() * 22 + (from && o.soft ? 14 : 0) + (o.tent ? 8 : 0) + (d0(g, this.old) < 4 ? 30 : 0);
      if (d < s) { s = d; best = g; }
    }
    return best;
  }
  decide(m, p, dt) {
    const near = [];
    for (const o of m.players) {
      if (o === p || o.state !== 'alive') continue;
      const d = hypot(o.x - p.x, o.z - p.z), a = Math.abs(wrapAngle(atan2(-(o.x - p.x), -(o.z - p.z)) - p.yaw));
      const soft = m.hidden(o), range = (46 + (GUNS[held(p).k].scope ? 28 : 0)) * (1 - 0.87 * soft) * (o.crouch > 0.5 ? 0.85 : 1);
      const looks = d < range && (a < 1.05 || d < 3) && o.protect <= 0.4 && m.canSee(p, o);
      let k = this.see[o.id] || 0;
      k = looks ? min(1, k + dt * (0.8 + p.skill * 1.6) * clamp(1.7 - d / 38, 0.45, 1.6)) : max(0, k - dt * 0.9);
      this.see[o.id] = k;
      if (k >= 1 && looks) near.push([d, o]);
      else if (!looks && o.noise > 0 && d < o.noise && (!this.last || this.last.t < m.time - 1.5)) this.last = { x: o.x + (this.r() - 0.5) * d * 0.35, z: o.z + (this.r() - 0.5) * d * 0.35, t: m.time };
    }
    near.sort((a, b) => a[0] - b[0]);
    const was = this.target;
    this.target = near[0] ? near[0][1] : null;
    if (this.target) {
      this.last = { x: this.target.x, z: this.target.z, t: m.time };
      if (was !== this.target) { { const k = 1.5 - p.skill; this.errX = (this.r() < 0.5 ? -1 : 1) * (0.05 + this.r() * 0.13) * k; this.errY = (this.r() - 0.5) * 0.12 * k; } this.pause = 0.3 + (1 - p.skill) * 0.9; }
    }
    if (this.last && m.time - this.last.t > 9) this.last = null;
  }
  update(m, dt) {
    const p = m.players[this.id], I = p.input;
    I.jump = I.balloon = I.reload = I.take = false; I.slot = 0;
    const gun = held(p), G = GUNS[gun.k], ammo = gun.mag + gun.res;
    if (p.state !== 'alive') { I.fire = I.scope = false; I.mx = I.mz = 0; if (p.state === 'down') this.forget(); return; }
    this.think -= dt;
    if (this.think <= 0) { this.decide(m, p, 0.14 - this.think); this.think = 0.14; }
    const z = m.zone, safe = z.next && (z.shrinking || z.t < 14) ? z.next : z;
    const out = hypot(p.x - safe.x, p.z - safe.z) > max(safe.r - 1.5, 0.5);

    let look = null, run = 1, wantFire = false;
    this.lobT -= dt;
    if (this.swapT === undefined || (this.swapT -= dt) < 0) { // hold the gun that suits the distance
      this.swapT = 1.2; const d = this.target ? d0(this.target, p) : 30; let best = p.slot, w = -1;
      p.guns.forEach((g, i) => { if (!g || g.mag + g.res <= 0) return; const v = WORTH[g.k](d) + (i === p.slot ? 0.5 : 0); if (v > w) { w = v; best = i; } });
      if (best !== p.slot) I.slot = best + 1;
    }
    if (this.target && this.target.state === 'alive') {
      const o = this.target, d = hypot(o.x - p.x, o.z - p.z), e = m.eye(p), t = d / G.speed;
      const ax = o.x + o.vx * t, az = o.z + o.vz * t, ay = o.y + (o.crouch > 0.5 ? BODY.crouch : BODY.stand) * 0.66;
      // aim starts off and settles
      this.errX += (-this.errX * 0.24 + (this.r() - 0.5) * (2.1 - 1.5 * p.skill)) * dt * 7;
      this.errY += (-this.errY * 0.24 + (this.r() - 0.5) * (0.9 - 0.5 * p.skill)) * dt * 7;
      look = [atan2(-(ax - p.x), -(az - p.z)) + this.errX, Math.atan2(ay - e[1], d) + this.errY, 7 + p.skill * 5];
      I.aim = [p.x - sin(p.yaw) * d, e[1] + Math.tan(p.pitch) * d, p.z - cos(p.yaw) * d];
      this.pause -= dt;
      if (this.pause <= 0) {
        this.burst -= dt;
        if (this.burst < -0.55 - (1 - p.skill) * 0.7) { this.burst = (G.rate > 0.3 ? G.rate : 0.3 + this.r() * 0.6); if (this.r() < 0.45) this.strafe *= -1; }
        wantFire = this.burst > 0 && Math.abs(wrapAngle(look[0] - p.yaw)) < 0.12;
      }
      if (!this.goal || !this.goal.fight || d0(this.goal, p) < 1 || this.goal.till < m.time) {
        const a = atan2(p.z - o.z, p.x - o.x) + this.strafe * (0.35 + this.r() * 0.3), near = G.pellets ? 6 : G.scope ? 28 : 16, D = clamp(d - (d > near ? 5 : -2), G.pellets ? 4 : 7, G.scope ? 60 : 30);
        this.goal = { x: o.x + cos(a) * D, z: o.z + sin(a) * D, fight: true, till: m.time + 1.6 };
      }
      run = 0.7;
    } else {
      I.aim = null;
      if (this.last && !out && gun.mag > 0) {
        look = [atan2(-(this.last.x - p.x), -(this.last.z - p.z)), 0, 4];
        if (!this.goal?.hunt || d0(this.goal, this.last) > 6) this.goal = { x: this.last.x, z: this.last.z, hunt: true };
        const d = d0(p, this.last);
        run = d < 14 ? 0.5 : 0.95;
        if (this.lobT < 0 && d > 7 && d < 15 && p.balloons && Math.abs(wrapAngle(look[0] - p.yaw)) < 0.15) { I.balloon = true; this.lobT = 12 + this.r() * 10; }
        if (d < 2) this.last = this.goal = null;
      } else if (this.goal?.fight || this.goal?.hunt) this.goal = null;
      if (gun.mag < G.mag * 0.45 && gun.res > 0) I.reload = true;
    }
    if (out && !(this.goal && d0(this.goal, safe) < safe.r - 1)) {
      const a = this.r() * 6.283, D = Math.sqrt(this.r()) * max(safe.r - 3, 0) * 0.8;
      this.goal = { x: safe.x + cos(a) * D, z: safe.z + sin(a) * D };
    }
    if (!this.goal) {
      // unarmed bots go for a gun first; short of paint, for a crate
      const poor = p.guns.filter(Boolean).length < 2 || (p.guns.filter(Boolean).length < 3 && this.r() < 0.4);
      const find = poor && m.loot.filter((s) => s.gun && !p.guns.some((g) => g?.k === s.gun.k) && d0(s, safe) < safe.r && d0(s, p) < 60).sort((a, b) => d0(a, p) - d0(b, p))[(this.r() * 2) | 0];
      const low = find || (ammo < G.mag * 1.2 && Number.isFinite(gun.res)) && m.crates.filter((c) => !c.back && d0(c, safe) < safe.r).sort((a, b) => d0(a, p) - d0(b, p))[0];
      this.goal = low ? { x: low.x, z: low.z, till: m.time + 24 } : this.cover(m, p, this.last) || { x: safe.x, z: safe.z };
      this.goal.till ??= m.time + 28; this.wait = 0;
    }
    if (!this.goal.fight && this.goal.till < m.time && !this.goal.hide2) { this.goal.till = m.time + 28; if (d0(this.goal, p) > 2) { this.goal = { x: p.x + (this.r() - 0.5) * 30, z: p.z + (this.r() - 0.5) * 30, till: m.time + 7 }; } }
    const g = this.goal, dx = g.x - p.x, dz = g.z - p.z, d = hypot(dx, dz), arrived = d < 0.8 && !g.fight;
    let wx = 0, wz = 0;
    if (arrived) {
      this.wait += dt;
      I.crouch = true;
      const t = this.time = (this.time || 0) + dt;
      look ||= [atan2(p.x - safe.x, p.z - safe.z) + sin(t * 0.7) * 1.1, 0, 2.2];
      if (this.wait > (g.hide ? 9 + (this.id * 5) % 13 : 0.4)) { this.old = g; this.goal = null; }
    } else {
      I.crouch = false;
      wx = dx / d; wz = dz / d;
      // steer round trunks, rocks, tents and logs
      const f = Math.min(d, 3.2), avoid = (ox, oz, r) => {
        const ex = ox - p.x, ez = oz - p.z, al = ex * wx + ez * wz, si = ex * wz - ez * wx;
        if (al < -0.2 || al > f + r || Math.abs(si) > r + 0.45) return;
        const s = (si >= 0 ? -1 : 1) * (this.flip || 1), k = sm(f + r, r * 0.7, al) * 1.7;
        const nx = wx + s * wz * k, nz = wz - s * wx * k, l = hypot(nx, nz);
        wx = nx / l; wz = nz / l;
      };
      const tent = m.map.inTent(p.x, p.z), seen = this.around ??= new Set(); seen.clear();
      for (const [ax, az] of [[0, 0], [wx * 3, wz * 3], [wx * 6, wz * 6]]) for (const e of m.map.here(p.x + ax, p.z + az)) {
        if (seen.has(e)) continue; seen.add(e);
        if (e.type === 'rock') avoid(e.o.x, e.o.z, e.o.R * 0.85); else if (e.type === 'tree') avoid(e.o.x, e.o.z, e.o.r + 0.1); else if (e.type === 'tent' && e.o !== tent && g.tent !== e.o) avoid(e.o.x, e.o.z, 2.2);
      }
      // a cliff ahead: follow it until there is a way up or down that is walkable
      const h0 = m.map.height(p.x, p.z), wall = (x, z) => { const a = m.map.height(p.x + x * 1.3, p.z + z * 1.3) - h0, b = m.map.height(p.x + x * 2.6, p.z + z * 2.6) - h0; return a > 1.35 || b - a > 1.5; };
      if (wall(wx, wz) || (this.hug > 0 && (this.hug -= dt) > 0)) {
        if (!(this.hug > 0)) { this.hug = 0.5; if (!this.way || this.r() < 0.12) this.way = this.r() < 0.5 ? 1 : -1; }
        const a0 = atan2(wz, wx); let ok = false;
        for (let k = 1; k <= 8 && !ok; k++) { const a = a0 + this.way * k * 0.35, x = cos(a), z = sin(a); if (!wall(x, z)) { wx = x; wz = z; ok = true; } }
        if (!ok) this.way *= -1;
      }
      const door = tent || g.tent;
      if (door) { // tents are entered and left through the open end
        const ex = p.x - door.x, ez = p.z - door.z, lz = ex * door.s + ez * door.c, lx = ex * door.c - ez * door.s;
        const at = (l) => [door.x + door.s * l - p.x, door.z + door.c * l - p.z];
        let v = null;
        if (tent && g.tent !== tent) v = at(3.4);
        else if (!tent && hypot(ex, ez) < 6) v = lz > 1.8 && Math.abs(lx) < 0.8 ? at(0) : lz > 1.9 ? at(3) : [door.x + door.s * 3.2 + door.c * 3 * Math.sign(lx || 1) - p.x, door.z + door.c * 3.2 - door.s * 3 * Math.sign(lx || 1) - p.z];
        if (v) { const l = hypot(...v) || 1; wx = v[0] / l; wz = v[1] / l; }
      }
      for (const { type, o: l } of m.map.here(p.x, p.z)) if (type === 'log' && d0(l, p) < l.l + 0.9 && l.r > 0.3 && p.grounded && (p.speed || 0) < 1.2) I.jump = true;
      this.stuck = (p.speed || 0) < 0.5 ? this.stuck + dt : max(0, this.stuck - dt * 2);
      if (this.stuck > 0.7) { this.stuck = 0; this.flip = -(this.flip || 1); I.jump = true; this.way = -(this.way || 1); if (this.r() < 0.5) this.goal = null; }
      look ||= [atan2(-wx, -wz) + sin(m.time * 0.9 + this.id * 2) * 0.35, 0, 5];
      if (d < 7 && g.hide) run = 0.6;
    }
    p.input.yaw = p.yaw + clamp(wrapAngle(look[0] - p.yaw), -look[2] * dt, look[2] * dt);
    p.input.pitch = p.pitch + clamp(look[1] - p.pitch, -4 * dt, 4 * dt);
    const c = cos(p.input.yaw), s = sin(p.input.yaw);
    I.mx = (wx * c - wz * s) * run; I.mz = (wx * s + wz * c) * run;
    I.scope = !!this.target && G.scope && this.pause < 0.2; I.fire = wantFire && gun.mag > 0;
  }
}
const d0 = (a, b) => (a && b ? hypot(a.x - b.x, a.z - b.z) : 1e9);
