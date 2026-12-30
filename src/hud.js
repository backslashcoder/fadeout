// Everything drawn over the 3D view.
import { stage } from './stage.js';
import { ZONE, LIVES, MAP_R, GUNS, FOG_GRACE } from './config.js';
const $ = (i) => document.getElementById(i), esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const set = (e, k, v) => { if (e['_' + k] !== v) { e['_' + k] = v; e[k] = v; } };
// side views of the guns, for the slots along the bottom
const ART = {
  pistol: 'M14 6h28v6H27l-3 7h-7l2-7h-5zM42 7h5v3h-5z',
  smg: 'M12 6h30v7H31v6h-5v-6h-5l-2 6h-6l2-6h-3zM42 8h10v3H42zM22 1h12v4H22zM4 8h8v3H4z',
  rifle: 'M16 7h24v6h-8v6h-5v-6h-6l-2 6h-6l3-6h-2zM40 8h19v3H40zM23 1h11v5H23zM3 8h13v5H8l-5 3z',
  shotgun: 'M18 7h42v3H18zM30 11h14v4H30zM18 10h12v4h-6l-2 5h-5l2-6L3 17V11z',
  marksman: 'M18 8h22v5h-8v5h-5v-5h-5l-2 6h-5l2-6zM40 9h20v3H40zM20 2h17v4H20zM3 9h15v5H9l-6 3z',
  sniper: 'M17 9h22v4h-9v4h-5v-4h-4l-2 5h-5l2-5zM39 9h23v2H39zM18 2h21v4H18zM2 9h15v5H9l-7 3z',
};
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
  guns(me) { // the three slots: what they hold, what is left
    const key = me.slot + me.guns.map((g) => (g ? g.k + g.mag + '/' + g.res : '-')).join() + (me.reload > 0 ? Math.round(20 * (1 - me.reload / GUNS[me.guns[me.slot].k].reload)) : ''); if (key === this.gk) return; this.gk = key;
    document.querySelectorAll('.gun').forEach((b) => { const i = +b.dataset.i, g = me.guns[i], on = i === me.slot, G = g && GUNS[g.k]; b.classList.toggle('held', on); b.classList.toggle('none', !g); b.classList.toggle('low', !!g && g.mag <= G.mag * 0.25);
      b.querySelector('path').setAttribute('d', g ? ART[g.k] : ''); b.querySelector('b').textContent = g ? g.mag : ''; b.querySelector('small').textContent = g ? (Number.isFinite(g.res) ? g.res : '\u221e') : ''; b.setAttribute('aria-label', g ? `${G.name}, ${G.kind}${on ? ', tap to reload' : ''}` : 'Empty slot');
      b.querySelector('i').style.width = on && me.reload > 0 ? 100 * (1 - me.reload / G.reload) + '%' : '0'; });
  },
  feed(m, e) {
    const a = m.players[e.by], b = m.players[e.id], li = document.createElement('li'), n = (p) => `<b style="color:color-mix(in srgb,${p.color} 75%,white)">${esc(p.name)}</b>`;
    li.innerHTML = a ? `${n(a)} ${e.lives ? (e.how === 'head' && e.took > 1 ? 'headshot' : 'hit') : 'knocked out'} ${n(b)}` : `The fog ${e.lives ? 'caught' : 'took'} ${n(b)}`;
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
    set($('lobs'), 'textContent', me.balloons); this.guns(me);
    set($('take'), 'hidden', !o.take); if (o.take) set($('take').firstChild, 'textContent', `Take ${GUNS[o.take].name}`);
    set($('scope'), 'hidden', !o.scope); $('cross').classList.toggle('gone', !!o.scope); $('bAim').classList.toggle('held', o.aiming);
    { const gap = Math.round(5 + (me.speed || 0) * 2.2 + (me.cool > 0 ? 3 : 0) + GUNS[me.guns[me.slot].k].spread * (me.scope ? 120 : 260)); if (gap !== this.gap) $('cross').style.setProperty('--g', (this.gap = gap) + 'px'); } $('cross').classList.toggle('lock', !!o.lock); set($('blocked'), 'hidden', !o.blocked);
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
    const c = (this.base = document.createElement('canvas')), k = 5; c.width = c.height = (2 * MAP_R + 16) * k; const g = c.getContext('2d'); g.scale(k, k); g.translate(MAP_R + 8, MAP_R + 8);
    g.fillStyle = '#2f3f2799'; for (const t of map.near) { g.beginPath(); g.arc(t.x, t.z, 1.3, 0, 7); g.fill(); }
    g.fillStyle = '#c9c3b8'; for (const r of map.rocks) { g.beginPath(); g.arc(r.x, r.z, r.R * 0.85, 0, 7); g.fill(); }
    g.fillStyle = '#e8b878'; for (const t of map.tents) { g.save(); g.translate(t.x, t.z); g.rotate(-t.yaw); g.fillRect(-1.4, -2, 2.8, 4); g.restore(); }
    return c;
  },
  map(m, p, yaw) {
    const c = $('map'), g = c.getContext('2d'), W = c.width / 2, span = Math.max(26, Math.min(62, m.zone.r + 12)), k = W / span;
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
