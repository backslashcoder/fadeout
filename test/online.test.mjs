// Real phone-side code against the real room, over a pretend network with delay, jitter and pauses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomCore } from '../server/room.js';
import { Net } from '../src/net.js';
import { createMap } from '../src/map.js';
import { TICK, MAX_PLAYERS } from '../src/config.js';

const fake = () => { const got = []; return { got, open: true, send(t) { got.push(JSON.parse(t)); }, close() { this.open = false; }, last(k) { return got.filter((m) => m.k === k).at(-1); } }; };
const who = (n, o = {}) => ({ name: n, color: 0, token: 'tok' + n, ...o });

test('rooms: create, join, colours, host and limits', () => {
  const r = new RoomCore('ABCDE'), a = fake(), b = fake(), c = fake();
  assert.equal(r.join(fake(), who('x')), null, 'joining an empty room is refused');
  const A = r.join(a, who('Asha', { create: true })), B = r.join(b, who('Ravi'));
  assert.equal(r.join(c, who('Zed', { create: true })), null); assert.equal(c.last('no').why, 'taken');
  assert.notEqual(A.color, B.color); assert.equal(a.last('room').host, true); assert.equal(b.last('room').host, false);
  r.message(B, '{"k":"start"}'); assert.equal(r.playing, false, 'only the host starts');
  r.message(B, 'not json'); r.message(B, 'null'); r.message(B, '{"k":"c","c":[[1]]}');
  r.leave(A, a); assert.equal(b.last('room').host, true, 'the next person takes over'); assert.equal(r.people.length, 2, 'and the place is kept');
  const a2 = fake(); r.join(a2, who('Asha')); assert.equal(a2.last('room').host, true, 'the host gets the room back');
  for (let i = 0; i < 9; i++) r.join(fake(), who('p' + i)); assert.equal(r.people.length, MAX_PLAYERS);
  assert.equal(new Set(r.people.map((p) => p.color)).size, MAX_PLAYERS);
  r.message(A, '{"k":"start"}'); assert.equal(r.match.players.length, MAX_PLAYERS); assert.equal(r.bots.size, 0);
  r.message(B, '{"k":"bye"}'); assert.equal(r.bots.size, 1, 'a bot takes over for someone who leaves');
});

test('junk from a client cannot break a match', () => {
  const r = new RoomCore('ABCDE'), p = r.join(fake(), who('A', { create: true })); r.message(p, '{"k":"start"}');
  let n = 1;
  for (let i = 0; i < 900 && r.playing; i++) { r.message(p, JSON.stringify({ k: 'c', c: [[n++, 1e9, 'x', null, 1e99, 31, -5, {}, 1e12, []], ['a'], null, [n++], 7] })); r.tick(); const q = r.match.players[0]; assert.ok(Number.isFinite(q.x + q.y + q.z + q.yaw) && Math.hypot(q.x, q.z) < 72); }
});

const duel = (compensate) => {
  globalThis.location = { href: 'http://x/' }; let clock = 0; const real = performance.now; performance.now = () => clock * 1000;
  try {
    const r = new RoomCore('ABCDE', () => 4), wires = [], map = createMap(); let k = 7; const rnd = () => (k = (k * 16807) % 2147483647) / 2147483647;
    const client = (name, create) => {
      const up = [], down = []; let tU = 0, tD = 0; const late = () => clock + 0.045 + rnd() * 0.035 + (rnd() < 0.01 ? 0.15 : 0);
      const conn = { send: (t) => down.push([(tD = Math.max(tD, late())), t]), close() {} }, fixes = [];
      const net = new Net(map, { room() {}, start() {}, gone() {}, link() {}, fix: (x, y, z) => fixes.push(Math.hypot(x, z)) });
      net.ws = { readyState: 1, bufferedAmount: 0, send: (t) => up.push([(tU = Math.max(tU, late())), t]), close() {} };
      wires.push(() => { while (up[0]?.[0] <= clock) r.message(person, up.shift()[1]); while (down[0]?.[0] <= clock) net.read(JSON.parse(down.shift()[1])); });
      const person = r.join(conn, { name, color: 0, token: name, create }); return { net, fixes, person };
    };
    const a = client('A', true), b = client('B', false);
    r.opts.bots = 0; r.start(); const g = r.match; clock = 0.0001;
    const spot = (i, x, z) => { const p = g.players[i]; p.x = x; p.z = z; p.y = map.height(x, z); };
    spot(0, -4, 7); spot(1, 5, 7);
    const apart = []; // in the compensated run the target is revived by hand, which counts as a correction let hits = 0, shots = 0, total = 0;
    for (let i = 0; i < 60 * 25; i++) {
      clock += TICK; wires.forEach((f) => f());
      for (const c of [a, b]) {
        if (!c.net.match) continue; const t = i / 60, me = c.net.me, foe = c.net.match.players[1 - c.net.id];
        const I = { mx: 0, mz: 0, yaw: Math.atan2(me.x - foe.x, me.z - foe.z) || 0, pitch: 0, fire: false, jump: false, crouch: false, balloon: false, reload: false, aim: null };
        if (c === b) { I.mx = Math.sin(t * 1.1) > 0 ? 1 : -1; I.jump = i % 170 === 0; }
        else if (t > 3) { I.mx = Math.sin(t * 0.7) * 0.4; I.fire = true; I.aim = [foe.x + (foe.vx * 9) / 78, foe.y + 1.2, foe.z + (foe.vz * 9) / 78]; }
        c.net.tick(I); c.net.frame(TICK);
        for (const e of c.net.match.events) if (e.type === 'hit' && e.by === 0 && c === a) hits++;
        c.net.match.events.length = 0;
      }
      { const [p, q] = g.players; if (!compensate) Object.defineProperty(p, 'lag', { get: () => 0, set() {}, configurable: true }); p.reserve = 80; q.protect = 0; if (q.state !== 'alive') { q.state = 'alive'; q.lives = 3; total++; } } // a target that never leaves
      r.update(TICK + 1e-9); shots = g.players[0].fired;
      if (i > 120) { apart.push(Math.max(...[a, b].map((c) => c.fixes.at(-1) || 0))); }
    }
    apart.sort((x, y) => x - y);
    a.net.leave(); b.net.leave();
    return { typical: apart[apart.length >> 1], worst: apart[Math.floor(apart.length * 0.99)], rate: total / shots, hits, shots };
  } finally { performance.now = real; }
};
test('prediction and aim hold up over a rough connection', () => {
  const on = duel(true), off = duel(false);
  console.log(JSON.stringify({ on, off }));
  assert.ok(on.typical < 0.02 && off.worst < 0.05, 'corrections should be tiny');
  assert.ok(on.rate > 0.3 && on.rate > off.rate, 'aiming at what you see should hit');
});

test('a full online match ends and returns to the room', () => {
  const r = new RoomCore('ABCDE', () => 9), a = fake(), p = r.join(a, who('A', { create: true })); r.message(p, '{"k":"set","bots":7}'); r.message(p, '{"k":"start"}');
  for (let i = 0; i < 60 * 400 && r.playing; i++) r.tick();
  assert.equal(r.playing, false); assert.equal(a.last('room').playing, false); assert.equal(a.last('s').e.at(-1).type, 'over');
  r.message(p, '{"k":"start"}'); assert.equal(r.playing, true, 'and another round can start');
  r.leave(p, a); for (let i = 0; i < 400; i++) r.update(0.5); assert.equal(r.people.length, 0, 'empty rooms close');
});
