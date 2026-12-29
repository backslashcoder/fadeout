// Runs on Cloudflare. Files come from dist; each room is one Durable Object, a small server of its own.
import { DurableObject } from 'cloudflare:workers';
import { RoomCore } from './room.js';
import { CODE } from '../src/wire.js';

const IDLE = 20 * 60; // seconds a waiting room may sit untouched

export class Room extends DurableObject {
  async fetch(req) {
    const u = new URL(req.url), code = u.pathname.split('/')[3];
    this.core ??= new RoomCore(code);
    const [client, ws] = Object.values(new WebSocketPair());
    ws.accept();
    const conn = { send: (t) => ws.send(t), close: (c, w) => ws.close(c, w) };
    const p = this.core.join(conn, { name: u.searchParams.get('name'), color: u.searchParams.get('color'), token: u.searchParams.get('token'), create: u.searchParams.get('create') === '1' });
    if (p) {
      this.touched = Date.now();
      ws.addEventListener('message', (e) => { this.core.message(p, e.data); if (typeof e.data === 'string' && !e.data.startsWith('{"k":"ping"')) this.touched = Date.now(); this.run(); });
      const bye = () => this.core.leave(p, conn);
      ws.addEventListener('close', bye); ws.addEventListener('error', bye);
      this.run();
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  run() {
    if (this.timer) return;
    let last = Date.now();
    this.timer = setInterval(() => {
      const now = Date.now(), c = this.core;
      c.update(Math.min(0.5, (now - last) / 1000)); last = now;
      if (!c.playing && c.here.length && now - this.touched > IDLE * 1000) for (const p of c.here) { c.send(p, { k: 'no', why: 'idle' }); p.conn.close(4002, 'idle'); }
      // nobody left: stop the clock so the room uses nothing
      if (!c.people.length) { clearInterval(this.timer); this.timer = null; this.core = new RoomCore(c.code); }
    }, 1000 / 60);
  }
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.pathname === '/api/ping') return Response.json({ fadeout: true }, { headers: { 'cache-control': 'no-store' } });
    const m = u.pathname.match(/^\/api\/room\/([A-Z0-9]+)$/);
    if (m) {
      const from = req.headers.get('Origin');
      if (!CODE.test(m[1])) return new Response('No such room', { status: 404 });
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      if (from && new URL(from).host !== u.host) return new Response('Not from here', { status: 403 });
      return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
    }
    if (u.pathname.startsWith('/api/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(req);
  },
};
