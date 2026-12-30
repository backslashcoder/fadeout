// The phone's half of an online match. You move at once; the server has the final say, and its
// corrections are blended in. Everyone else is shown a moment in the past, so they move smoothly.
import { Match } from './sim.js';
import { TICK } from './config.js';
import { lerp, wrapAngle, hypot, clamp, max, exp } from './util.js';
import { packCmd, readCmd, readMine, readBody, readZone, readLoot } from './wire.js';

const OWN = new Set(['shot', 'throw', 'step', 'jump', 'land', 'drip', 'reload', 'empty', 'swap']); // already shown when you did it
const token = () => { try { return (sessionStorage.fadeoutId ??= Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)); } catch { return (token.v ??= Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)); } };

export async function onlineHere() { // is there a room server behind this page?
  try { const r = await fetch(new URL('/api/ping', location.href), { cache: 'no-store' }); return r.ok && (await r.json()).fadeout === true; } catch { return false; }
}

export class Net {
  // on: {room(info), start(match, me), gone(why), link(ok)}
  constructor(map, on) { this.map = map; this.on = on; this.match = null; this.err = { x: 0, y: 0, z: 0 }; this.ms = 0; this.tries = 0; }
  connect(code, { name, color, create }) {
    this.code = code; this.who = { name, color }; this.done = false;
    const u = new URL(`/api/room/${code}`, location.href); u.protocol = u.protocol.replace('http', 'ws');
    u.search = new URLSearchParams({ name, color, token: token(), ...(create ? { create: 1 } : {}) });
    const ws = (this.ws = new WebSocket(u));
    const slow = setTimeout(() => ws.close(), 8000);
    ws.onopen = () => clearTimeout(slow);
    ws.onmessage = (e) => { if (ws === this.ws) this.read(JSON.parse(e.data)); };
    ws.onclose = () => {
      clearTimeout(slow); if (ws !== this.ws || this.done) return;
      clearInterval(this.beat);
      if (this.joined && document.hidden) return; // wake() picks it up when they come back
      if (this.joined && this.tries < 8) { this.tries++; this.on.link(false); this.again = setTimeout(() => this.connect(code, this.who), 400 + this.tries * 500); } else this.end('lost');
    };
  }
  wake() { if (!this.done && this.joined && this.ws?.readyState !== 1) { this.tries = 0; clearTimeout(this.again); this.on.link(false); const w = this.ws; this.connect(this.code, this.who); try { w?.close(); } catch { /* closed */ } } }
  end(why) { this.done = true; clearInterval(this.beat); clearTimeout(this.again); const w = this.ws; this.ws = null; this.match = null; try { w?.close(); } catch { /* closed */ } this.on.gone(why); }
  leave() { this.send({ k: 'bye' }); this.done = true; clearInterval(this.beat); clearTimeout(this.again); this.match = null; const w = this.ws; this.ws = null; setTimeout(() => w?.close(), 200); }
  send(m) { if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m)); }
  read(m) {
    if (m.k === 's') return this.snapshot(m);
    if (m.k === 'pong') { const d = performance.now() - m.t; this.ms = this.ms ? lerp(this.ms, d, 0.3) : d; }
    else if (m.k === 'hi') { this.joined = true; this.tries = 0; this.on.link(true); clearInterval(this.beat); this.beat = setInterval(() => this.send({ k: 'ping', t: performance.now() }), 2000); this.send({ k: 'ping', t: performance.now() }); }
    else if (m.k === 'room') this.on.room(m);
    else if (m.k === 'start') this.begin(m);
    else if (m.k === 'no') this.end(m.why);
  }
  begin(m) {
    const g = (this.match = new Match(this.map, m.players, m.seed));
    g.replica = true; g.time = m.t; this.id = m.you; this.me = g.players[m.you]; this.me.bot = false; this.me.online = true;
    readLoot(g.loot, m.loot);
    this.pend = []; this.out = []; this.n = 0; this.snaps = []; this.later = []; this.off = null; this.jit = 0; this.seen = m.t; this.err = { x: 0, y: 0, z: 0 }; this.first = true;
    this.on.start(g, this.me);
  }
  get now() { return performance.now() / 1000; }
  snapshot(m) {
    const g = this.match; if (!g) return;
    const o = m.t - this.now; // the quickest messages tell us the server's clock best
    if (this.off === null) this.off = o; else { this.jit = lerp(this.jit, Math.abs(o - this.off), 0.08); this.off = o > this.off ? o : lerp(this.off, o, 0.015); }
    this.snaps.push({ t: m.t, p: m.p.map(readBody) }); if (this.snaps.length > 30) this.snaps.shift();
    for (const e of m.e) {
      if (e.id === this.id && OWN.has(e.type)) continue;
      const mine = e.id === this.id || e.by === this.id || e.target === this.id || e.type === 'zone' || e.type === 'over' || e.type === 'loot';
      this.later.push({ e, t: mine ? 0 : e.at_t });
    }
    readZone(g.zone, m.z); g.time = m.t;
    g.crates.forEach((c) => { c.back = m.c.includes(c.id) ? 1 : 0; });
    const b = m.p[this.id]; this.me.lives = b[14]; this.me.hits = b[15]; this.me.place = b[16];
    // back to the server's word for us, then replay what it has not seen yet
    const p = this.me, was = { x: p.x, y: p.y, z: p.z }, yaw = p.yaw, pitch = p.pitch;
    readMine(p, m.m);
    this.pend = this.pend.filter((c) => c[0] > m.a);
    g.quiet = true;
    for (const c of this.pend) { p.input = readCmd(c); g.playerTick(p, TICK); }
    g.quiet = false; p.yaw = yaw; p.pitch = pitch;
    const e = this.err, d = hypot(was.x - p.x, was.z - p.z);
    if (this.first || d > 2.5) { e.x = e.y = e.z = 0; this.first = false; } else { e.x += was.x - p.x; e.y += was.y - p.y; e.z += was.z - p.z; }
    this.on.fix(p.x - was.x, p.y - was.y, p.z - was.z);
  }
  // one tick of our own play
  tick(I) {
    const g = this.match, p = this.me; if (!g) return;
    if (!g.over && this.snaps.length) {
      const c = packCmd(++this.n, I, this.seen); // use exactly what the server will read
      this.pend.push(c); this.out.push(c); if (this.pend.length > 90) this.pend.shift();
      p.input = readCmd(c); g.playerTick(p, TICK);
      if (this.out.length >= 3) { if (this.ws?.readyState === 1 && this.ws.bufferedAmount < 20000) this.send({ k: 'c', c: this.out }); this.out = []; }
    }
    g.flyShots(TICK);
  }
  // place everyone else for this frame
  frame(dt) {
    const g = this.match; if (!g || !this.snaps.length) return;
    const lag = clamp(0.075 + this.jit * 2.5, 0.075, 0.25), want = this.now + this.off - lag;
    this.seen = Math.abs(want - this.seen) > 0.6 ? want : max(this.seen, this.seen + dt + (want - this.seen - dt) * 0.1);
    const S = this.snaps; let i = S.length - 1; while (i > 0 && S[i].t > this.seen) i--;
    const a = S[i], b = S[i + 1], k = b ? clamp((this.seen - a.t) / (b.t - a.t), 0, 1) : 0, on = b ? 0 : clamp(this.seen - a.t, 0, 0.12);
    g.players.forEach((p, j) => {
      const q = a.p[j], w = b ? b.p[j] : q;
      if (j === this.id) return;
      const jump = hypot(w.x - q.x, w.z - q.z) > 3, f = jump ? 0 : k;
      p.x = lerp(q.x, w.x, f) + (q.state === 'alive' ? q.vx * on : 0); p.y = lerp(q.y, w.y, f); p.z = lerp(q.z, w.z, f) + (q.state === 'alive' ? q.vz * on : 0);
      for (const n of ['vx', 'vz', 'pitch', 'crouch', 'lean', 'speed']) p[n] = lerp(q[n], w[n], f);
      p.yaw = q.yaw + wrapAngle(w.yaw - q.yaw) * f;
      for (const n of ['side', 'protect', 'state', 'grounded', 'reload', 'lives', 'hits', 'place', 'scope']) p[n] = q[n];
      if (p.guns[0].k !== q.gun) p.guns = [{ k: q.gun, mag: 1, res: 0 }, null, null];
      p.input.fire = q.fire;
    });
    this.later = this.later.filter(({ e, t }) => {
      if (t > this.seen) return true;
      if (e.q) { e.at = [e.q.x, e.q.y, e.q.z]; g.shots.push({ ...e.q, id: g.nextShot++ }); }
      if (e.qs) { e.at = [e.qs[0].x, e.qs[0].y, e.qs[0].z]; for (const q of e.qs) g.shots.push({ ...q, id: g.nextShot++ }); }
      if (e.type === 'loot') g.loot[e.spot].gun = e.k ? { k: e.k } : null;
      if (e.type === 'over') { g.over = true; g.winner = g.players[e.id]; const last = S.at(-1).p; g.players.forEach((p, j) => { p.place = last[j].place; p.lives = last[j].lives; p.hits = last[j].hits; }); }
      if (e.type === 'hit') { const p = g.players[e.id]; p.lives = e.lives; if (e.id !== this.id) p.state = 'down'; }
      g.events.push(e);
      return false;
    });
    const f = exp(-dt * 12); this.err.x *= f; this.err.y *= f; this.err.z *= f;
  }
}
