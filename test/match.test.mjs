// Plays whole matches between bots with no graphics, and checks that the rules hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMap, groundHeight } from '../src/map.js';
import { Match, blankInput } from '../src/sim.js';
import { Bot } from '../src/bots.js';
import { TICK, LIVES, ZONE, FOG_GRACE, COLORS } from '../src/config.js';

const map = createMap();
const roster = (n) => Array.from({ length: n }, (_, i) => ({ name: 'P' + i, color: COLORS[i].hex, bot: true, skill: 0.4 }));

test('the camp is laid out clear of overlaps', () => {
  assert.ok(map.trees.length > 150, 'trees ' + map.trees.length);
  assert.ok(map.rocks.length > 40 && map.tents.length === 8 && map.crates.length > 12);
  for (const c of map.crates) { const p = { ...c }; assert.ok(!(map.collide(p, 0.1) && Math.hypot(p.x - c.x, p.z - c.z) > 0.6), 'crate buried ' + c.id); }
});

test('bots play full matches to one winner', () => {
  const limit = ZONE.reduce((s, z) => s + z.wait + z.shrink, 0) + FOG_GRACE + 25;
  let total = 0, paint = 0, fog = 0, stuck = 0, walked = 0;
  for (let g = 1; g <= 16; g++) {
    const m = new Match(map, roster(4), g), bots = m.players.map((p) => new Bot(p.id, g));
    while (!m.over && m.time < limit) {
      bots.forEach((b) => b.update(m, TICK));
      m.step(TICK);
      for (const p of m.players) {
        assert.ok(Number.isFinite(p.x + p.y + p.z + p.yaw), 'position');
        assert.ok(p.lives >= 0 && p.lives <= LIVES);
        if (p.state !== 'out') { assert.ok(p.y > groundHeight(p.x, p.z) - 0.05); if (Math.hypot(p.input.mx, p.input.mz) > 0.4 && p.state === 'alive') { walked++; if (p.speed < 0.3) stuck++; } }
      }
      for (const e of m.events) if (e.type === 'hit') e.how === 'fog' ? fog++ : paint++;
      m.events.length = 0;
    }
    assert.ok(m.over, `match ${g} never ended`);
    assert.equal(m.players.filter((p) => p.place === 1).length, 1);
    assert.ok(m.winner.lives > 0);
    total += m.time;
    console.log(`match ${g}: ${m.time.toFixed(0)}s, winner ${m.winner.name} with ${m.winner.lives} lives`);
  }
  console.log({ paint, fog, stuckShare: +(stuck / walked).toFixed(3) });
  assert.ok(total / 16 > 110, 'matches are over too soon');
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
