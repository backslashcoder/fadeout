// One room of friends: the waiting list, and the match the server runs for them.
// Knows nothing about Cloudflare, so the tests can run it directly.
import { createMap } from '../src/map.js';
import { Match, blankInput } from '../src/sim.js';
import { Bot } from '../src/bots.js';
import { TICK, COLORS, BOT_NAMES, MAX_PLAYERS } from '../src/config.js';
import { readCmd, packMine, packBody, packZone, packEvents, packLoot } from '../src/wire.js';

let MAP = null;
const HOLD = 180; // seconds a place is kept for someone who dropped out
const SEND_EVERY = 3; // ticks between updates: 20 a second
const clean = (s) => String(s ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 12) || 'Player';
const whole = (v, lo, hi, or) => (Number.isFinite(+v) ? Math.min(hi, Math.max(lo, Math.round(+v))) : or);

export class RoomCore {
  constructor(code, seed = () => (Math.random() * 1e6) | 0) {
    this.code = code; this.seed = seed; this.people = []; this.match = null; this.bots = new Map();
    this.opts = { bots: 2, skill: 0.42 }; this.acc = 0; this.ticks = 0;
  }
  get playing() { return !!this.match && !this.match.over; }
  get here() { return this.people.filter((p) => p.conn); }
  send(p, m) { if (p.conn) try { p.conn.send(JSON.stringify(m)); } catch { /* the close event follows */ } }
  all(m) { const s = JSON.stringify(m); for (const p of this.here) try { p.conn.send(s); } catch { /* same */ } }

  // conn: {send(text), close(code, why)}. Returns the person, or null if they were turned away.
  join(conn, { name, color, token, create }) {
    token = String(token || '').slice(0, 40);
    const no = (why) => { try { conn.send(JSON.stringify({ k: 'no', why })); conn.close(4000, why); } catch { /* gone */ } return null; };
    if (!token) return no('bad');
    let p = this.people.find((q) => q.token === token);
    if (!p) {
      if (create && this.people.length) return no('taken');
      if (!create && !this.people.length) return no('missing');
      if (this.people.length >= MAX_PLAYERS) { const a = this.people.find((q) => !q.conn && !(this.playing && q.idx >= 0)); if (a) this.drop(a); else return no('full'); }
      p = { token, idx: -1, queue: [], ack: 0, starved: 0 };
      this.people.push(p);
    } else if (p.conn && p.conn !== conn) { const old = p.conn; p.conn = null; try { old.close(4001, 'replaced'); } catch { /* gone */ } }
    p.conn = conn; p.name = clean(name); p.gone = 0;
    const used = new Set(this.people.filter((q) => q !== p).map((q) => q.color)), want = whole(color, 0, COLORS.length - 1, 0);
    if (!(this.playing && p.idx >= 0)) p.color = used.has(want) ? COLORS.findIndex((_, i) => !used.has(i)) : want;
    this.send(p, { k: 'hi', code: this.code });
    if (this.playing && p.idx >= 0) { this.bots.delete(p.idx); this.match.players[p.idx].bot = false; this.match.players[p.idx].online = true; p.queue = []; p.ack = 0; p.starved = 0; this.send(p, this.startMsg(p)); }
    this.news();
    return p;
  }
  leave(p, conn, forGood) {
    if (conn && p.conn !== conn) return; // an older connection closing late
    p.conn = null; p.gone = 0;
    if (this.playing && p.idx >= 0) this.takeOver(p); // a bot plays on until they are back
    if (forGood) this.drop(p); // otherwise their place is kept, so they can pop out to send the link
    this.news();
  }
  drop(p) { this.people = this.people.filter((q) => q !== p); }
  takeOver(p) { const m = this.match.players[p.idx]; if (!m.online) return; m.online = false; m.bot = true; m.lag = 0; m.skill = 0.3; m.input = { ...blankInput(), yaw: m.yaw }; this.bots.set(p.idx, new Bot(p.idx, 9)); }
  get host() { return this.here[0]; }
  news() {
    const h = this.host;
    for (const p of this.here) this.send(p, { k: 'room', code: this.code, you: this.people.indexOf(p), host: p === h, hostName: h?.name, bots: Math.min(this.opts.bots, MAX_PLAYERS - this.people.length), skill: this.opts.skill, playing: this.playing, canStart: this.canStart(), people: this.people.map((q) => ({ name: q.name, color: q.color, host: q === h, away: !q.conn })) });
  }
  // a new round may start once every real player is out, even if bots are still at it
  canStart() { return !this.playing || !this.people.some((p) => p.conn && p.idx >= 0 && this.match.players[p.idx].lives > 0); }

  message(p, text) {
    if (typeof text !== 'string' || text.length > 6000) return;
    let m; try { m = JSON.parse(text); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.k === 'c' && Array.isArray(m.c)) {
      if (!this.playing || p.idx < 0) return;
      for (const c of m.c.slice(0, 40)) if (Array.isArray(c) && Number.isInteger(c[0]) && c[0] > (p.queue.at(-1)?.[0] ?? p.ack)) p.queue.push(c);
      if (p.queue.length > 45) p.queue.splice(0, p.queue.length - 45);
    } else if (m.k === 'ping') this.send(p, { k: 'pong', t: m.t });
    else if (m.k === 'set' && p === this.host) {
      if ('bots' in m) this.opts.bots = whole(m.bots, 0, MAX_PLAYERS - 1, 2);
      if ('skill' in m) this.opts.skill = Math.min(0.9, Math.max(0.1, +m.skill || 0.42));
      this.news();
    } else if (m.k === 'start' && p === this.host) this.start();
    else if (m.k === 'bye') { const c = p.conn; this.leave(p, c, true); try { c?.close(1000, 'bye'); } catch { /* gone */ } }
  }

  start() {
    if (!this.canStart()) return;
    const going = this.here.slice(0, MAX_PLAYERS), n = Math.min(this.opts.bots, MAX_PLAYERS - going.length);
    if (going.length + n < 2) return;
    MAP ??= createMap();
    for (const p of this.people) p.idx = -1;
    const used = new Set(going.map((p) => p.color)), free = COLORS.map((_, i) => i).filter((i) => !used.has(i)), taken = new Set(going.map((p) => p.name));
    const names = BOT_NAMES.filter((x) => !taken.has(x)).sort(() => Math.random() - 0.5), s = this.seed();
    const list = [...going.map((p) => ({ name: p.name, color: COLORS[p.color].hex })), ...Array.from({ length: n }, (_, i) => ({ name: names[i] || 'Bot ' + (i + 1), color: COLORS[free[i]].hex, bot: true, skill: this.opts.skill }))];
    this.match = new Match(MAP, list, s); this.matchSeed = s; this.list = list.map(({ name, color, bot }) => ({ name, color, bot: !!bot }));
    this.bots = new Map(); this.ticks = 0; this.acc = 0; this.out = [];
    this.match.players.forEach((q) => { if (q.bot) this.bots.set(q.id, new Bot(q.id, s)); else q.online = true; });
    going.forEach((p, i) => { p.idx = i; p.queue = []; p.ack = 0; p.starved = 0; });
    for (const p of going) this.send(p, this.startMsg(p));
    this.news();
  }
  startMsg(p) { return { k: 'start', seed: this.matchSeed, you: p.idx, players: this.list, loot: packLoot(this.match.loot), t: this.match.time }; }

  // dt: real seconds since the last call
  update(dt) {
    const n = this.people.length;
    this.people = this.people.filter((p) => p.conn || (p.gone += dt) < HOLD);
    if (this.people.length !== n) this.news();
    if (!this.playing) return;
    this.acc = Math.min(this.acc + dt, 0.5);
    while (this.acc >= TICK && this.playing) { this.acc -= TICK; this.tick(); }
  }
  tick() {
    const m = this.match;
    m.remember();
    for (const b of this.bots.values()) b.update(m, TICK);
    for (const p of this.people) {
      if (p.idx < 0) continue;
      const q = m.players[p.idx];
      if (!q.online) continue;
      // one command a tick keeps both ends in step; a short queue after a hiccup is worked off faster
      let n = p.queue.length > 6 ? 2 : 1;
      while (n-- && p.queue.length) {
        const c = p.queue.shift();
        q.input = readCmd(c); q.lag = Math.min(0.35, Math.max(0, m.time - (+c[6] || m.time))); p.ack = c[0]; p.starved = 0;
        m.playerTick(q, TICK);
      }
      if (!p.queue.length && ++p.starved > 20) { q.input = { ...blankInput(), yaw: q.yaw, pitch: q.pitch }; m.playerTick(q, TICK); } // nothing heard for a while: they stand still
    }
    m.step(TICK);
    this.out.push(...packEvents(m.events, m.time)); m.events.length = 0;
    if (++this.ticks % SEND_EVERY === 0 || m.over) {
      const base = { k: 's', t: Math.round(m.time * 1000) / 1000, p: m.players.map(packBody), z: packZone(m.zone), c: m.crates.filter((c) => c.back > 0).map((c) => c.id), e: this.out };
      const text = JSON.stringify(base).slice(0, -1);
      this.out = [];
      for (const p of this.here) if (p.idx >= 0) try { p.conn.send(text + `,"a":${p.ack},"m":${JSON.stringify(packMine(m.players[p.idx]))}}`); } catch { /* gone */ }
    }
    if (m.over) { this.people.forEach((p) => { p.idx = -1; }); this.news(); }
    else if (this.ticks % 60 === 0) {
      const can = this.canStart(); if (can !== this.could) { this.could = can; this.news(); }
    }
  }
}
