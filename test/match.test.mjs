// Plays whole matches between bots with no graphics, and checks that the rules hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMap, groundHeight } from '../src/map.js';
import { Match, blankInput, newGun, held } from '../src/sim.js';
import { Bot } from '../src/bots.js';
import { TICK, LIVES, ZONE, FOG_GRACE, COLORS, GUNS } from '../src/config.js';

const map = createMap();
const roster = (n) => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, color: COLORS[i].hex, bot: true, skill: 0.4 }));

test('the camp is laid out clear of overlaps', () => {
  assert.ok(map.near.length > 350, 'trees ' + map.trees.length);
  assert.ok(map.rocks.length > 40 && map.tents.length === 19 && map.crates.length > 12);
  for (const c of map.crates) { const p = { ...c }; assert.ok(!(map.collide(p, 0.1) && Math.hypot(p.x - c.x, p.z - c.z) > 0.6), 'crate buried ' + c.id); }
});

test('bots play full matches to one winner', () => {
  const limit = ZONE.reduce((s, z) => s + z.wait + z.shrink, 0) + FOG_GRACE + 25;
  const used = {}, armed = [0, 0]; let total = 0, paint = 0, fog = 0, stuck = 0, walked = 0;
  for (let g = 1; g <= 16; g++) {
    const m = new Match(map, roster(6), g), bots = m.players.map((p) => new Bot(p.id, g));
    while (!m.over && m.time < limit) {
      bots.forEach((b) => b.update(m, TICK));
      m.step(TICK);
      for (const p of m.players) {
        assert.ok(Number.isFinite(p.x + p.y + p.z + p.yaw), 'position');
        assert.ok(p.lives >= 0 && p.lives <= LIVES);
        if (p.state !== 'out') { assert.ok(p.y > groundHeight(p.x, p.z) - 0.05); if (Math.hypot(p.input.mx, p.input.mz) > 0.4 && p.state === 'alive') { walked++; if (p.speed < 0.3) stuck++; } }
      }
      for (const e of m.events) if (e.type === 'shot') used[e.k] = (used[e.k] || 0) + 1; else if (e.type === 'hit') e.how === 'fog' ? fog++ : paint++;
      m.events.length = 0;
    }
    armed[0] += m.players.filter((p) => p.guns[1]).length; armed[1] += m.players.length;
    assert.ok(m.over, `match ${g} never ended`);
    assert.equal(m.players.filter((p) => p.place === 1).length, 1);
    assert.ok(m.winner.lives > 0);
    total += m.time;
    console.log(`match ${g}: ${m.time.toFixed(0)}s, winner ${m.winner.name} with ${m.winner.lives} lives`);
  }
  console.log(JSON.stringify(used), 'armed', armed.join('/')); console.log({ paint, fog, stuckShare: +(stuck / walked).toFixed(3) });
  assert.ok(total / 16 > 130, 'matches are over too soon');
  assert.ok(paint > fog, 'most lives should be lost to paint');
  assert.ok(stuck / walked < 0.06, 'bots get stuck');
});

test('one hit costs one life, then protection', () => {
  const m = new Match(map, roster(2), 3), [a, b] = m.players;
  m.players.forEach((p) => { p.input = blankInput(); p.protect = 0; });
  m.hit(b, a.id, 'paint'); m.hit(b, a.id, 'paint');
  assert.equal(b.lives, LIVES - 1);
  for (let i = 0; i < 90; i++) m.step(TICK);
  assert.equal(b.state, 'alive'); assert.ok(b.protect > 1);
  m.hit(b, a.id, 'paint');
  assert.equal(b.lives, LIVES - 1);
});

test('cliffs cannot be walked or jumped up, and ramps can', () => {
  const m = new Match(map, roster(2), 3), p = m.players[0]; m.players[1].x = 90; m.zone.t = 1e9;
  const climb = (a) => { p.input = blankInput(); p.guns = [newGun('pistol'), null, null]; p.x = -60 + Math.cos(a) * 45; p.z = -46 + Math.sin(a) * 45; p.y = map.height(p.x, p.z); let top = p.y;
    for (let i = 0; i < 60 * 22; i++) { p.input.yaw = Math.atan2(p.x + 60, p.z + 46); p.input.mz = -1; p.input.jump = i % 40 === 0; m.playerTick(p, TICK); top = Math.max(top, p.grounded ? p.y : top); if (Math.hypot(p.x + 60, p.z + 46) < 6) return true; } return false; };
  assert.ok(climb(0.75), 'the slope side leads up');
  const blocked = [2.4, 3.2, 4.2, 5.2].filter((a) => !climb(a)).length; assert.ok(blocked >= 3, 'cliff sides that stop you: ' + blocked);
});

test('guns: start with a pistol, pick up, trade, switch and headshots', () => {
  const m = new Match(map, roster(2), 5), [a, b] = m.players; a.input = blankInput(); b.input = blankInput(); b.x = 80; b.z = 0;
  assert.deepEqual(a.guns.map((g) => g?.k), ['pistol', undefined, undefined]);
  const s = m.loot[0], put = (k) => { s.gun = newGun(k); a.x = s.x; a.z = s.z; a.y = s.y; m.step(TICK); };
  put('rifle'); assert.equal(held(a).k, 'rifle'); assert.equal(s.gun, null);
  put('sniper'); assert.equal(held(a).k, 'sniper');
  put('smg'); assert.equal(held(a).k, 'sniper', 'full hands do not trade by themselves');
  a.input.take = true; m.step(TICK); a.input.take = false; assert.equal(held(a).k, 'smg'); assert.equal(s.gun.k, 'sniper', 'the old gun is left behind');
  a.input.slot = 1; m.step(TICK); assert.equal(held(a).k, 'pistol');
  b.protect = 0; m.hit(b, a.id, 'head', GUNS.sniper.head); assert.equal(b.lives, LIVES - 2);
});

test('rocks stop paint and tents do not', () => {
  const r = map.rocks[0], t = map.tents[0];
  assert.equal(map.raycast([r.x - 8, r.y + 0.3, r.z], [1, 0, 0], 16, { ground: false }).kind, 'rock');
  const m = new Match(map, roster(2), 3), [a, b] = m.players;
  m.players.forEach((p) => { p.input = blankInput(); p.protect = 0; });
  b.x = t.x; b.z = t.z; b.y = map.height(b.x, b.z);
  a.x = t.x + t.c * 5; a.z = t.z - t.s * 5; a.y = map.height(a.x, a.z);
  a.input.yaw = Math.atan2(a.x - b.x, a.z - b.z); a.input.fire = true; a.input.aim = [b.x, b.y + 1.2, b.z];
  for (let i = 0; i < 30; i++) m.step(TICK);
  assert.equal(b.lives, LIVES - 1);
});
