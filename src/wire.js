// What travels between a phone and the server, shared by both so they always agree.
import { clamp } from './util.js';
import { blankInput } from './sim.js';
import { GUN_KEYS } from './config.js';

export const CODE = /^[A-HJ-NP-Z2-9]{5}$/; // no letters or numbers that look alike
export const makeCode = () => Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const r = (v, k) => Math.round(v * k) / k, num = (v) => (Number.isFinite(v) ? v : 0);

// one tick of thumbs: [number, moveX, moveZ, yaw, pitch, buttons, seenTime, aimX, aimY, aimZ]
export function packCmd(n, I, seen) {
  const c = [n, r(I.mx, 100), r(I.mz, 100), r(I.yaw, 1e4), r(I.pitch, 1e4), (I.fire ? 1 : 0) | (I.jump ? 2 : 0) | (I.crouch ? 4 : 0) | (I.balloon ? 8 : 0) | (I.reload ? 16 : 0) | ((I.slot & 3) << 5) | (I.take ? 128 : 0) | (I.scope ? 256 : 0), r(seen, 1000)];
  if (I.fire && I.aim) c.push(r(I.aim[0], 100), r(I.aim[1], 100), r(I.aim[2], 100));
  return c;
}
export function readCmd(c) {
  const I = blankInput(), b = num(c[5]) | 0;
  I.mx = clamp(num(c[1]), -1, 1); I.mz = clamp(num(c[2]), -1, 1); I.yaw = clamp(num(c[3]), -7, 7); I.pitch = clamp(num(c[4]), -1.2, 1.2);
  I.fire = !!(b & 1); I.jump = !!(b & 2); I.crouch = !!(b & 4); I.balloon = !!(b & 8); I.reload = !!(b & 16); I.slot = (b >> 5) & 3; I.take = !!(b & 128); I.scope = !!(b & 256);
  if (c.length > 9) I.aim = [clamp(num(c[7]), -400, 400), clamp(num(c[8]), -400, 400), clamp(num(c[9]), -400, 400)];
  return I;
}

// everything your own phone needs to carry on predicting from the server's word
const MINE = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'crouch', 'lean', 'side', 'step', 'cool', 'throwCool', 'reload', 'slot', 'swap', 'balloons', 't', 'protect', 'fog', 'n', 'speed'];
const STATE = ['alive', 'down', 'out'];
// guns: [which, in the magazine, spare] each; -1 stands for none, or for endless paint
const packGuns = (p) => p.guns.flatMap((g) => (g ? [GUN_KEYS.indexOf(g.k), g.mag, Number.isFinite(g.res) ? g.res : -1] : [-1, 0, 0]));
const readGuns = (a) => [0, 3, 6].map((i) => (a[i] < 0 ? null : { k: GUN_KEYS[a[i]], mag: a[i + 1], res: a[i + 2] < 0 ? Infinity : a[i + 2] }));
export const packMine = (p) => [...MINE.map((k) => r(p[k] || 0, 1e4)), (p.grounded ? 1 : 0) | (p.cover ? 2 : 0) | (p.low ? 4 : 0) | (p.scope ? 8 : 0), STATE.indexOf(p.state), ...packGuns(p)];
export function readMine(p, a) {
  MINE.forEach((k, i) => { p[k] = a[i]; });
  const b = a[MINE.length]; p.grounded = !!(b & 1); p.cover = !!(b & 2); p.low = !!(b & 4); p.scope = !!(b & 8); p.state = STATE[a[MINE.length + 1]]; p.guns = readGuns(a.slice(MINE.length + 2));
}
// what everyone may know about a player
export const packBody = (p) => [r(p.x, 100), r(p.y, 100), r(p.z, 100), r(p.vx, 10), r(p.vz, 10), r(p.yaw, 1000), r(p.pitch, 100), r(p.crouch, 100), r(p.lean, 100), p.side, r(p.speed || 0, 10), r(p.protect, 10), STATE.indexOf(p.state), (p.grounded ? 1 : 0) | (p.input.fire ? 2 : 0) | (p.reload > 0 ? 4 : 0) | (p.scope ? 8 : 0), p.lives, p.hits, p.place, GUN_KEYS.indexOf(p.guns[p.slot].k)];
export const readBody = (a) => ({ x: a[0], y: a[1], z: a[2], vx: a[3], vz: a[4], yaw: a[5], pitch: a[6], crouch: a[7], lean: a[8], side: a[9], speed: a[10], protect: a[11], state: STATE[a[12]], grounded: !!(a[13] & 1), fire: !!(a[13] & 2), reload: a[13] & 4 ? 1 : 0, scope: !!(a[13] & 8), lives: a[14], hits: a[15], place: a[16], gun: GUN_KEYS[a[17]] || 'pistol' });
export const packLoot = (list) => list.map((s) => (s.gun ? GUN_KEYS.indexOf(s.gun.k) : -1));
export const readLoot = (list, a) => list.forEach((s, i) => { s.gun = a[i] >= 0 ? { k: GUN_KEYS[a[i]] } : null; s.back = 0; });
export const packZone = (z) => [r(z.x, 100), r(z.z, 100), r(z.r, 100), z.step, r(z.t, 100), z.shrinking ? 1 : 0, ...(z.next ? [r(z.next.x, 100), r(z.next.z, 100), z.next.r] : [])];
export const readZone = (z, a) => { z.x = a[0]; z.z = a[1]; z.r = a[2]; z.step = a[3]; z.t = a[4]; z.shrinking = !!a[5]; z.next = a.length > 6 ? { x: a[6], z: a[7], r: a[8] } : null; };

// Paint on scenery is worked out by each phone from the shot itself, so it is never sent.
export function packEvents(list, time) {
  const out = [];
  for (const e of list) {
    if (e.type === 'burst' || (e.type === 'splat' && e.kind !== 'player')) continue;
    const c = { ...e, at_t: r(time, 1000) };
    const slim = (q) => ({ ...q, x: r(q.x, 1000), y: r(q.y, 1000), z: r(q.z, 1000), vx: r(q.vx, 100), vy: r(q.vy, 100), vz: r(q.vz, 100), lag: 0 });
    if (e.q) { c.q = slim(e.q); delete c.at; }
    if (e.qs) { c.qs = e.qs.map(slim); delete c.at; }
    if (e.type === 'splat') { c.at = e.at.map((v) => r(v, 100)); c.n = e.n.map((v) => r(v, 100)); }
    out.push(c);
  }
  return out;
}
