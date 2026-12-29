// Everything drawn over the 3D view.
import { stage } from './stage.js';
import { ZONE, LIVES, MAP_R, GUN, FOG_GRACE } from './config.js';
const $ = (i) => document.getElementById(i), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const set = (e, k, v) => { if (e['_' + k] !== v) { e['_' + k] = v; e[k] = v; } };
const goo = $('goo'), G = goo.getContext('2d'); let blobs = [];
let bigT = 0;
export const hud = {
  reset(m, me) {
    this.mt = 1; // draw the map straight away
    $('lives').innerHTML = '<i></i>'.repeat(LIVES); $('feed').innerHTML = ''; blobs = []; G.clearRect(0, 0, goo.width, goo.height); $('big').className = '';
    $('rivals').innerHTML = m.players.filter((p) => p !== me).map((p) => `<li id="r${p.id}" style="--c:${p.color}">${'<i></i>'.repeat(LIVES)}<span>${esc(p.name)}</span></li>`).join('');
    document.documentElement.style.setProperty('--mine', me.color); this.scores(m, me); $('from').hidden = $('tick').hidden = true;
  },
  scores(m, me) {
    [...$('lives').children].forEach((e, i) => e.classList.toggle('gone', i >= me.lives)); $('lives').setAttribute('aria-label', `${me.lives} lives left`);
    for (const p of m.players) if (p !== me) { const e = $('r' + p.id); [...e.querySelectorAll('i')].forEach((q, i) => q.classList.toggle('gone', i >= p.lives)); e.classList.toggle('out', p.lives <= 0); }
  },
  say(t, small = '', s = 1.8) { $('big').innerHTML = esc(t) + (small ? `<small>${esc(small)}</small>` : ''); $('big').className = 'on'; bigT = s; },
  feed(m, e) {
    const a = m.players[e.by], b = m.players[e.id], li = document.createElement('li'), n = (p) => `<b style="color:color-mix(in srgb,${p.color} 75%,white)">${esc(p.name)}</b>`;
    li.innerHTML = a ? `${n(a)} ${e.lives ? 'hit' : 'knocked out'} ${n(b)}` : `The fog ${e.lives ? 'caught' : 'took'} ${n(b)}`;
    $('feed').append(li); li.onanimationend = () => li.remove(); while ($('feed').children.length > 3) $('feed').firstChild.remove();
    setTimeout(() => li.remove(), 4600);
  },
  tagged() { const t = $('tick'); t.hidden = true; void t.offsetWidth; t.hidden = false; },
  from(angle, color) { const f = $('from'); f.hidden = false; f.style.transform = `rotate(${angle}rad)`; f.style.setProperty('--h', color); clearTimeout(this.ft); this.ft = setTimeout(() => (f.hidden = true), 1600); },
  goo(color) { // paint on your own mask
    const w = (goo.width = Math.min(stage.w, 900)), h = (goo.height = Math.round((w * stage.h) / stage.w));
    for (let i = 0; i < 9; i++) { const e = Math.random() < 0.5; blobs.push({ x: e ? (Math.random() < 0.5 ? Math.random() * 0.25 : 1 - Math.random() * 0.25) * w : Math.random() * w, y: (e ? Math.random() : Math.random() < 0.5 ? Math.random() * 0.2 : 1 - Math.random() * 0.2) * h, r: h * (0.05 + Math.random() * 0.13), c: color, t: 2.6 + Math.random(), s: Math.random() * 99, d: 0 }); }
  },
  update(m, me, dt, o) {
    bigT -= dt; if (bigT < 0) $('big').className = '';
    const z = m.zone, last = z.step >= ZONE.length, mmss = Math.max(0, Math.ceil(z.t));
    set($('clock'), 'textContent', last ? 'No colour left' : `${Math.floor(mmss / 60)}:${String(mmss % 60).padStart(2, '0')}`);
    set($('say'), 'textContent', last ? '' : z.shrinking ? 'Colour is fading' : 'until it fades');
    $('circle').classList.toggle('hot', z.shrinking || z.t < 10);
    if (me.fog > 0.05 && me.state === 'alive') { $('big').innerHTML = `Get back to colour<small>${Math.max(0, FOG_GRACE - me.fog).toFixed(1)} seconds before you lose a life</small>`; $('big').className = 'on'; bigT = 0.2; }
    set($('mag'), 'textContent', me.mag); set($('res'), 'textContent', me.reserve); set($('lobs'), 'textContent', me.balloons);
    $('ammo').classList.toggle('low', me.mag < 6); { const w = me.reload > 0 ? Math.round(100 * (1 - me.reload / GUN.reload)) : -1; if (w !== this.rw) { this.rw = w; $('loading').style.opacity = w < 0 ? 0 : 1; $('loading').firstChild.style.width = Math.max(w, 0) + '%'; } }
    { const gap = Math.round(5 + (me.speed || 0) * 2.2 + (me.cool > 0 ? 4 : 0)); if (gap !== this.gap) $('cross').style.setProperty('--g', (this.gap = gap) + 'px'); } $('cross').classList.toggle('lock', !!o.lock); set($('blocked'), 'hidden', !o.blocked);
    $('bCrouch').classList.toggle('held', o.crouch);
    if ((this.mt = (this.mt || 0) + dt) > 0.045) { this.mt = 0; this.map(m, o.view, o.yaw); }
    if (blobs.length) {
      G.clearRect(0, 0, goo.width, goo.height);
      for (const b of blobs) { b.t -= dt; b.d += dt * b.r * 0.35; G.globalAlpha = Math.min(1, Math.max(0, b.t)) * 0.93; G.fillStyle = b.c; G.beginPath(); for (let i = 0; i <= 90; i++) { const a = (i / 90) * 6.283, k = b.r * (0.8 + 0.1 * Math.sin(a * 3 + b.s) + 0.26 * Math.pow(Math.max(0, Math.sin(a * 5 + b.s * 2)), 6) + 0.2 * Math.pow(Math.max(0, Math.sin(a * 8 + b.s * 5)), 9)); G.lineTo(b.x + Math.cos(a) * k, b.y + Math.sin(a) * k); } G.fill(); G.beginPath(); G.roundRect(b.x - b.r * 0.13, b.y, b.r * 0.26, b.r + b.d, b.r * 0.13); G.fill(); }
      blobs = blobs.filter((b) => b.t > 0); G.globalAlpha = 1; if (!blobs.length) G.clearRect(0, 0, goo.width, goo.height);
    }
  },
  land(map) { // trees, rocks and tents never move: draw them once and reuse the picture
    if (this.base) return this.base;
    const c = (this.base = document.createElement('canvas')), k = 7; c.width = c.height = (2 * MAP_R + 16) * k; const g = c.getContext('2d'); g.scale(k, k); g.translate(MAP_R + 8, MAP_R + 8);
    g.fillStyle = '#2f3f2799'; for (const t of map.near) { g.beginPath(); g.arc(t.x, t.z, 1.3, 0, 7); g.fill(); }
    g.fillStyle = '#c9c3b8'; for (const r of map.rocks) { g.beginPath(); g.arc(r.x, r.z, r.R * 0.85, 0, 7); g.fill(); }
    g.fillStyle = '#e8b878'; for (const t of map.tents) { g.save(); g.translate(t.x, t.z); g.rotate(-t.yaw); g.fillRect(-1.4, -2, 2.8, 4); g.restore(); }
    return c;
  },
  map(m, p, yaw) {
    const c = $('map'), g = c.getContext('2d'), W = c.width / 2, span = Math.max(26, Math.min(48, m.zone.r + 12)), k = W / span;
    g.save(); g.clearRect(0, 0, c.width, c.height); g.beginPath(); g.arc(W, W, W, 0, 7); g.clip(); g.fillStyle = '#8f929bcc'; g.fillRect(0, 0, c.width, c.height);
    g.translate(W, W); g.rotate(yaw); g.scale(k, k); g.translate(-p.x, -p.z);
    g.fillStyle = '#5d7040'; g.beginPath(); g.arc(m.zone.x, m.zone.z, m.zone.r, 0, 7); g.fill();
    g.drawImage(this.land(m.map), -MAP_R - 8, -MAP_R - 8, 2 * MAP_R + 16, 2 * MAP_R + 16);
    if (m.zone.next) { g.strokeStyle = '#fff'; g.lineWidth = 2.5 / k; g.setLineDash([5 / k, 4 / k]); g.beginPath(); g.arc(m.zone.next.x, m.zone.next.z, Math.max(m.zone.next.r, 0.5), 0, 7); g.stroke(); }
    g.restore(); g.fillStyle = '#fff'; g.strokeStyle = '#17161b'; g.lineWidth = 3; g.beginPath(); g.moveTo(W, W - 13); g.lineTo(W + 9, W + 9); g.lineTo(W, W + 4); g.lineTo(W - 9, W + 9); g.closePath(); g.stroke(); g.fill();
  },
  end(m, me, online) {
    $('again').textContent = online ? 'Back to the room' : 'Play again'; $('home').textContent = online ? 'Leave room' : 'Change setup';
    const won = m.over && m.winner === me, place = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
    $('endT').textContent = won ? 'Last one in colour' : m.over ? `${m.winner.name} wins` : `Out in ${place[me.place]}`;
    $('endP').textContent = won ? `You won with ${me.lives} ${me.lives === 1 ? 'life' : 'lives'} left.` : m.over ? `You finished ${place[me.place]}.` : 'The others are still hunting each other.';
    $('board').innerHTML = [...m.players].sort((a, b) => (a.place || 0) - (b.place || 0)).map((p) => `<li class="${p === me ? 'you' : ''}" style="--c:${p.color}"><i></i><span>${esc(p.name)}</span><span>${p.hits} ${p.hits === 1 ? 'hit' : 'hits'}${p.lives ? `, ${p.lives} ${p.lives === 1 ? 'life' : 'lives'} left` : ''}</span></li>`).join('');
    $('watch').hidden = m.over;
  },
};
