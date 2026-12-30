// Puts it together: runs the match, moves the camera and draws each frame.
import * as THREE from 'three';
import { TICK, COLORS, BOT_NAMES, NAME, MAP_R, FINAL_STEP, GUNS, PRACTICE_BOTS } from './config.js';
import { sin, cos, min, max, clamp, lerp, hypot, atan2, wrapAngle, exp, PI } from './util.js';
import { createMap, groundHeight } from './map.js';
import { Match, forward, held, spec } from './sim.js';
import { Bot } from './bots.js';
import { photosReady } from './photos.js';
import { scene, camera, ATM, setSky, SUNSET, uT, bakeShadows, aimShadows } from './sky.js';
import { buildWorld, uPeople } from './world.js';
import { Person } from './people.js';
import { stain, spray, drawShots, tickParticles, clearPaint, dust, puff } from './paint.js';
import { post, resize, adapt, draw, forceScale } from './post.js';
import { pollen, fireflies, uH } from './flecks.js';
import { ctl, initInput, touch, release } from './input.js';
import { sound, play, ambience } from './audio.js';
import { hud } from './hud.js';
import { Net, onlineHere } from './net.js';
import { CODE, makeCode } from './wire.js';
import { pad, initPad, applyPad, editPad } from './pad.js';
import { stage, fit, full } from './stage.js';

const $ = (i) => document.getElementById(i), view = $('view');
const SAVE = { pad: {}, left: false, size: 1, name: 'You', color: 0, skill: 0.42, sens: 1, q: 'High', mute: false };
try { Object.assign(SAVE, JSON.parse(localStorage.getItem('fadeout') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('fadeout', JSON.stringify(SAVE)); } catch {} };
document.title = NAME;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: view, powerPreference: 'high-performance', antialias: false }); } catch (e) { $('loadS').textContent = 'This browser has 3D graphics turned off. Try Chrome or Safari.'; throw e; }
renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

const map = createMap(), world = buildWorld(map);
setSky(renderer, SUNSET); scene.add(pollen, fireflies);

let mode = 'menu', match, me, bots = [], people = [], prev = [], acc = 0, sees = {}, lookYaw = 0, lookPitch = 0, frame = 0, watch = null, watched = false, shake = 0, side = 1, dist = 2.6, locked = null, blocked = false, warned = 0;
let net = null, room = null; // set while in a room with friends
const idle = () => mode === 'menu' || mode === 'join' || mode === 'room', live = () => !!net?.match && net.match === match;
let layGuns = true, kick = 0, zoomed = false, near = null; // near: a gun at your feet that you have no room for
const camAt = new THREE.Vector3(), dir = new THREE.Vector3();

function setup(g, mine, seed) {
  people.forEach((p) => p.dispose()); clearPaint(); drawShots([], 0);
  match = g; me = mine;
  bots = seed === undefined ? [] : match.players.filter((p) => p.bot).map((p) => new Bot(p.id, seed));
  people = match.players.map((p) => new Person(p.color));
  prev = match.players.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  uPeople.value.forEach((v) => v.set(0, -99, 0, 0));
  layGuns = true; ctl.scope = false; kick = 0;
  sees = {}; watch = null; watched = false; acc = 0; side = 1; locked = null;
  lookYaw = me.yaw; lookPitch = -0.04;
}
function start(real) {
  const mine = real ? SAVE.color : 0, others = COLORS.map((_, i) => i).filter((i) => i !== mine), k = others.length;
  const seed = (Math.random() * 1e6) | 0, names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  const g = new Match(map, [{ name: real ? SAVE.name : names[7], color: COLORS[mine].hex, bot: !real, skill: 0.4 }, ...Array.from({ length: PRACTICE_BOTS }, (_, i) => ({ name: names[i], color: COLORS[others[(i * 2 + (seed % k)) % k]].hex, bot: true, skill: clamp(SAVE.skill + (i - 2) * 0.06, 0.05, 0.95) }))], seed);
  setup(g, g.players[0], seed);
  if (real) hud.reset(match, me);
}
function go(next) {
  mode = next; ctl.on = next === 'play'; release();
  for (const s of ['menu', 'join', 'room']) $(s).hidden = next !== s;
  $('pauseT').textContent = live() ? 'The match goes on' : 'Paused'; $('leave').textContent = live() ? 'Leave room' : 'Leave match';
  $('pause').hidden = next !== 'pause'; $('end').hidden = next !== 'end'; $('hud').hidden = !(next === 'play' || next === 'watch' || next === 'edit'); editPad(next === 'edit'); $('goo').hidden = next !== 'play';
  document.body.classList.toggle('watching', next === 'watch');
  if (next !== 'play' && document.pointerLockElement) document.exitPointerLock();
}

/* ---------- what the match tells us ---------- */
const far = (p) => (p === me && !idle() ? null : [p.x, p.y + 1, p.z]);
function events() {
  const loud = !idle();
  for (const e of match.events) {
    const p = match.players[e.id];
    if (e.type === 'shot') { const G = GUNS[e.k] || GUNS.pistol; people[e.id].kick = 1 + G.kick * 20; if (loud) play.shot(far(p), e.k); puff(e.at[0], e.at[1], e.at[2], 0, 0.3, 0, 0.12 + G.kick * 2, 0.16, [0.8, 0.8, 0.85], 0.3, 0);
      if (p === me && loud) { shake = max(shake, 0.1 + G.kick * 4); kick += G.kick * (me.scope ? 0.7 : 1); lookYaw += (Math.random() - 0.5) * G.kick * 0.5; if (e.k === 'sniper') { ctl.scope = false; navigator.vibrate?.(25); } } }
    else if (e.type === 'splat') {
      spray(e.at, e.n, e.color, e.kind === 'player' ? 22 : 10, e.kind === 'player' ? 4.5 : 3);
      if (e.kind === 'player') people[e.target].mark(e.color, e.part); else stain(e.at, e.n, e.color, ({ tree: 0.42, tent: 0.5, log: 0.4 }[e.kind] || 0.55 + Math.random() * 0.2) * (e.k === 'shotgun' ? 0.5 : e.k === 'smg' ? 0.8 : e.k === 'sniper' ? 1.35 : 1));
      if (loud) play.splat(e.at);
    } else if (e.type === 'burst') {
      spray(e.at, e.n, e.color, 60, 8); if (loud) play.burst(e.at);
      stain([e.at[0] - e.n[0] * 0.25, e.at[1] - e.n[1] * 0.25, e.at[2] - e.n[2] * 0.25], e.n, e.color, 1.5);
      for (let i = 0; i < 22; i++) { const a = Math.random() * 6.28, y = Math.random() * 1.4 - 0.75, l = hypot(1, y), d = [cos(a) / l, y / l, sin(a) / l], h = map.raycast(e.at, d, 4.2); if (h) stain([e.at[0] + d[0] * h.t, e.at[1] + d[1] * h.t, e.at[2] + d[2] * h.t], h.n, e.color, 0.3 + Math.random() * 0.45); }
    } else if (e.type === 'step') { if (loud) play.step(far(p), e.loud, e.surface); if (e.loud > 0.5 && p.y - camera.position.y < 9) dust(p, e.surface === 'dirt' ? 1 : 0.5); }
    else if (e.type === 'drip') { const n = [0, 1, 0]; stain([p.x + (Math.random() - 0.5) * 0.4, groundHeight(p.x, p.z) + 0.01, p.z + (Math.random() - 0.5) * 0.4], n, p.drops || p.color, 0.16 + Math.random() * 0.14); }
    else if (e.type === 'hit') {
      p.drops = e.color || '#c9ccd4';
      if (!loud) continue;
      hud.scores(match, me); hud.feed(match, e);
      if (p === me) {
        play.hurt(); shake = 1; if (e.color) hud.goo(e.color); const by = match.players[e.by];
        if (by) hud.from(lookYaw - atan2(-(by.x - me.x), -(by.z - me.z)), by.color);
        hud.say(e.lives ? (e.lives === 1 ? 'Last life' : `${e.lives} lives left`) : 'You are out', by ? `${by.name} got you` : 'The fog got you', 1.6);
        ctl.crouch = false; navigator.vibrate?.(120);
      } else if (e.by === me.id) { if (e.how === 'head' && e.took > 1) { play.head(); hud.say('Headshot', `${p.name} loses 2 lives`, 1.3); } else play.tag(); hud.tagged(); navigator.vibrate?.(30); }
    } else if (e.type === 'out' && loud && p !== me) hud.scores(match, me);
    else if (e.type === 'move') { prev[e.id] = { x: p.x, y: p.y, z: p.z }; sees[e.id] = 0; if (p === me && loud) { lookYaw = atan2(p.x - match.zone.x, p.z - match.zone.z); lookPitch = -0.04; hud.say('Back in', 'Nobody can hurt you for 3 seconds', 1.6); } }
    else if (e.type === 'pickup') { if (p === me && loud) { play.pick(); hud.say('Paint for every gun', '+1 balloon', 1); } }
    else if (e.type === 'loot') layGuns = true;
    else if (e.type === 'gun') { if (p === me && loud) { play.pick(); play.swap(); hud.say(GUNS[e.k].name, GUNS[e.k].kind + (GUNS[e.k].scope ? ', press Aim for the scope' : ''), 1.3); } }
    else if (e.type === 'ammo') { if (p === me && loud) { play.pick(); hud.say(`${GUNS[e.k].name} paint`, '', 0.9); } }
    else if (e.type === 'swap') { if (p === me && loud) play.swap(); }
    else if (e.type === 'reload') { if (p === me && loud) play.reload(); }
    else if (e.type === 'empty') { if (p === me && loud) { play.empty(); { const o = me.guns.findIndex((g) => g && g.mag + g.res > 0); if (o >= 0) ctl.slot = o + 1; } hud.say('Out of paint', 'Crates in tents hold more', 1.2); } }
    else if (e.type === 'zone' && loud) { play.warn(); hud.say('The colour is fading', e.step >= FINAL_STEP - 1 ? 'Soon you will have to fight where you stand' : 'Move inside the dashed ring', 2.4); }
    else if (e.type === 'out' && loud && p === me && !match.over) setTimeout(() => { if (mode === 'play') { hud.end(match, me, !!net); go('end'); } }, 1300);
    else if (e.type === 'over') { const m = match; if (!idle()) play.end(match.winner === me); setTimeout(() => { if (m !== match) return; if (idle()) start(false); else { hud.end(match, me, !!net); go('end'); } }, 2600); if (mode === 'play') hud.say(match.winner === me ? 'You win' : `${match.winner.name} wins`, '', 3); }
  }
  match.events.length = 0;
}

/* ---------- one step of the match ---------- */
function wishes() {
  let slot = ctl.slot; // 'next' and 'last' step through the guns you have
  if (typeof slot === 'string') { const n = me.guns.length, d = slot === 'next' ? 1 : n - 1; let i = me.slot; do i = (i + d) % n; while (!me.guns[i]); slot = i + 1; }
  if (slot && slot - 1 !== me.slot) ctl.scope = false;
  if (ctl.jump && ctl.crouch) ctl.crouch = false;
  const I = { mx: ctl.mx, mz: ctl.mz, yaw: lookYaw, pitch: clamp(lookPitch, -1.2, 1.2), fire: ctl.fire, crouch: ctl.crouch, jump: ctl.jump, balloon: ctl.balloon, reload: ctl.reload, scope: ctl.scope, take: ctl.take, slot };
  ctl.jump = ctl.balloon = ctl.reload = ctl.take = false; ctl.slot = 0;
  return I;
}
function tick() {
  if (live()) return tickOnline();
  match.players.forEach((p, i) => { prev[i].x = p.x; prev[i].y = p.y; prev[i].z = p.z; });
  for (const b of bots) b.update(match, TICK);
  if (!me.bot) {
    const I = me.input;
    Object.assign(I, wishes());
    if (I.fire || frame % 3 === 0) aimPoint(I);
  }
  match.step(TICK);
  events();
}
// where the middle of the screen lands in the world, beyond your own shoulder
function tickOnline() {
  const q = prev[me.id]; q.x = me.x; q.y = me.y; q.z = me.z;
  const I = { ...wishes(), aim: null };
  if (I.fire) aimPoint(I);
  net.tick(I);
  events();
}
function aimPoint(I) {
  const d = [dir.x, dir.y, dir.z], skip = max(0.2, (me.x - camera.position.x) * d[0] + (me.y + 1.2 - camera.position.y) * d[1] + (me.z - camera.position.z) * d[2] + 0.35);
  const o = [camera.position.x + d[0] * skip, camera.position.y + d[1] * skip, camera.position.z + d[2] * skip];
  const h = map.raycast(o, d, 230); let t = h ? h.t : 230;
  for (const p of match.players) if (p !== me && p.state === 'alive') for (const [x, y, z, r] of match.parts(p)) { const ex = o[0] - x, ey = o[1] - y, ez = o[2] - z, b = ex * d[0] + ey * d[1] + ez * d[2], q = b * b - (ex * ex + ey * ey + ez * ez - r * r * 1.3); if (q > 0 && b < 0) t = min(t, -b - Math.sqrt(q)); }
  t = max(t, 1.2);
  I.aim = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  const m = match.muzzle(me), v = [I.aim[0] - m[0], I.aim[1] - m[1], I.aim[2] - m[2]], l = hypot(...v), w = map.raycast(m, v.map((q) => q / l), min(l, 6), { tents: false });
  blocked = !!w && w.t < l - 0.7 && w.t < 3 && !(me.cover && !I.fire);
}
// a gentle hand for thumbs: slows the aim near a rival you can see, and follows them a little
const zoomK = () => Math.tan((camera.fov * PI) / 360) / Math.tan((58 * PI) / 360); // how much smaller the view is than usual: aiming slows to match
function assist(dt) {
  locked = null; let best = 0.1 * zoomK(), reach = 48 * (me.scope ? spec(me).zoom * 0.6 + 0.4 : 1);
  const e = match.eye(me);
  for (const p of match.players) {
    if (p === me || p.state !== 'alive' || !(sees[p.id] > 0.5)) continue;
    const y = p.y + match.height(p) * 0.66, dx = p.x - camera.position.x, dz = p.z - camera.position.z, d = hypot(dx, dz); if (d > reach) continue;
    const a = wrapAngle(atan2(-dx, -dz) - lookYaw), b = Math.atan2(y - camera.position.y, d) - lookPitch, off = hypot(a, b) * (0.5 + d / 40);
    if (off < best) { best = off; locked = { a, b, d }; }
  }
  if (locked && touch && (ctl.fire || hypot(ctl.mx, ctl.mz) > 0.2)) { const k = min(1, dt * (ctl.fire ? 3.2 : 1.2)); lookYaw += locked.a * k; lookPitch += locked.b * k; }
}

/* ---------- camera ---------- */
const at = (i, k) => {
  const p = match.players[i];
  if (live() && p !== me) return { ...p }; // already placed for this moment by net.frame
  const q = prev[i], e = live() ? net.err : null;
  return { ...p, x: lerp(q.x, p.x, k) + (e?.x || 0), y: lerp(q.y, p.y, k) + (e?.y || 0), z: lerp(q.z, p.z, k) + (e?.z || 0), input: p.input };
};
let eyeY = 1.6, ty = 0, orbit = 2.2;
function moveCamera(p, dt, yaw, pitch) {
  eyeY += (match.height(p) - 0.1 - eyeY) * min(1, dt * 12); ty += (p.y - ty) * min(1, dt * 18); if (Math.abs(p.y - ty) > 1) ty = p.y;
  side += (p.side - side) * min(1, dt * 7);
  const f = forward(yaw, pitch), c = cos(yaw), s = sin(yaw), aim = p.input.fire ? 1 : 0, G = GUNS[p.guns[p.slot].k], ads = p.scope && p.state === 'alive';
  zoomed = ads && G.scope;
  const head = [p.x, ty + eyeY + 0.12, p.z], sh = side * (0.52 + Math.abs(p.lean) * 0.25);
  let r = [c * sh, 0.1, -s * sh], l = hypot(...r), h = map.raycast(head, r.map((q) => q / l), l + 0.2, { tents: false });
  const k = h ? max(0, h.t - 0.2) / l : 1, piv = [head[0] + r[0] * k, head[1] + r[1] * k, head[2] + r[2] * k];
  const want = (camera.aspect < 1 ? 3.3 : 2.5) - aim * 0.35 - (ads ? 1.1 : 0) + (p.state !== 'alive' ? 1.6 : 0), b = f.map((q) => -q); h = map.raycast(piv, b, want + 0.25);
  const D = h ? max(0.12, h.t - 0.25) : want;
  dist = D < dist ? D : lerp(dist, D, min(1, dt * 5));
  camAt.set(piv[0] + b[0] * dist, piv[1] + b[1] * dist, piv[2] + b[2] * dist);
  if (zoomed) { const m = match.eye(p); camAt.set(m[0] + f[0] * 0.25, ty + (m[1] - p.y) + f[1] * 0.25, m[2] + f[2] * 0.25); dist = 0.1; } // through the scope
  camAt.y = max(camAt.y, groundHeight(camAt.x, camAt.z) + 0.16);
  shake *= exp(-dt * 7); const j = shake * 0.025 * (zoomed ? 0.3 : 1);
  camera.position.copy(camAt); camera.rotation.set(pitch + (Math.random() - 0.5) * j, yaw + (Math.random() - 0.5) * j, 0, 'YXZ');
  const base = camera.aspect < 1 ? 74 : 58, fov = ads ? (2 * Math.atan(Math.tan((base * PI) / 360) / G.zoom) * 180) / PI : base - aim * 5 + min(4, max(0, (p.speed || 0) - 3.5) * 2); camera.fov += (fov - camera.fov) * min(1, dt * (ads ? 16 : 11)); camera.updateProjectionMatrix();
  camera.getWorldDirection(dir);
}
function menuCamera(dt) {
  orbit += dt * 0.035; const r = 9.5, x = cos(orbit) * r, z = sin(orbit) * r;
  camera.position.set(x, max(groundHeight(x, z), 0) + 1.9, z); camera.fov = camera.aspect < 1 ? 66 : 52; camera.updateProjectionMatrix();
  camera.lookAt(-cos(orbit) * 4 + (camera.aspect < 1 ? 0 : sin(orbit) * -3), camera.aspect < 1 ? 0.3 : 2.4, -sin(orbit) * 4 + (camera.aspect < 1 ? 0 : cos(orbit) * 3)); camera.getWorldDirection(dir);
}

/* ---------- a frame ---------- */
function render(dt) {
  if (live()) { net.frame(dt); events(); }
  const k = acc / TICK, mine = mode === 'play' || mode === 'pause' || mode === 'edit' || (mode === 'end' && !match.over && !watched), P = match.players.map((_, i) => at(i, k));
  uT.value += dt; const gust = 0.5 + 0.5 * sin(uT.value * 0.31) * sin(uT.value * 0.17 + 1);
  if (idle()) menuCamera(dt);
  else if ((mode === 'watch' || (mode === 'end' && match.over)) && me.state === 'out') {
    if (watch === null || match.players[watch].state === 'out') watch = (match.players.find((p) => p.state !== 'out') || me).id;
    const w = P[watch]; lookYaw += wrapAngle(w.yaw - lookYaw) * min(1, dt * 4); lookPitch += (w.pitch * 0.6 - 0.1 - lookPitch) * min(1, dt * 3); moveCamera(w, dt, lookYaw, lookPitch);
  } else moveCamera(P[me.id], dt, lookYaw, lookPitch);

  window.fadeout.cam?.(camera);
  P.forEach((p, i) => {
    const o = people[i], self = p.id === (mode === 'watch' || (mode === 'end' && watch !== null) ? watch : me.id) && !idle();
    if (p.state === 'out') { p.gone = match.players[i].gone = (match.players[i].gone || 0) + dt; }
    // rivals are only drawn when your own player could see them, so the camera never peeks round corners for you
    if (mine && !self && frame % 4 === i % 4) sees[p.id] = match.canSee(me, match.players[i]) ? 1 : max(0, (sees[p.id] || 0) - dt * 4 * 3);
    o.root.visible = (p.gone || 0) < 3 && (self ? dist > 0.75 && !zoomed : !mine || (sees[p.id] || 0) > 0);
    if (o.root.visible) o.pose({ ...p, state: p.state }, dt, groundHeight);
    // a sniper looking your way gives themselves away with a glint
    if (!self && o.root.visible && p.scope && GUNS[p.guns[p.slot].k].zoom >= 3 && p.state === 'alive') { const dx = camera.position.x - p.x, dz = camera.position.z - p.z, q = hypot(dx, dz) || 1; if ((-sin(p.yaw) * dx - cos(p.yaw) * dz) / q > 0.93 && Math.random() < 0.6) puff(p.x - sin(p.yaw) * 0.35, p.y + match.height(p) - 0.1, p.z - cos(p.yaw) * 0.35, 0, 0, 0, 0.22 + q * 0.012, 0.07, [5, 4.6, 3.6], 0.9, 0); }
    uPeople.value[i].set(p.x, p.state === 'out' ? -99 : p.y, p.z, 1);
  });
  drawShots(match.shots, TICK - acc);
  tickParticles((mode === 'pause' || mode === 'edit') && !live() ? 0 : dt, world.fireAt);
  world.fire.intensity = 26 + 9 * sin(uT.value * 11) * sin(uT.value * 7.3) + 5 * sin(uT.value * 23);
  match.crates.forEach((c, i) => (world.crates[i].visible = c.back <= 0));

  const z = match.zone; ATM.uZone.value.set(z.x, z.z, z.r, uT.value);
  world.wall.scale.set(max(z.r, 0.01), 15, max(z.r, 0.01)); world.wall.position.set(z.x, groundHeight(z.x, z.z) + 4.5, z.z); world.wall.material.uniforms.uR.value = max(z.r, 4); world.wall.visible = z.r > 0.3;
  const inFog = idle() ? 0 : clamp((hypot(camera.position.x - z.x, camera.position.z - z.z) - z.r + 1) / 4, 0, 1);
  post.grey += (inFog * 0.62 - post.grey) * min(1, dt * 4);
  if (layGuns) { layGuns = false; world.lay(match.loot); }
  world.detail(dir, zoomed ? max(1, 0.62 / zoomK()) : 1);
  aimShadows(camera.position.x + dir.x * 13, camera.position.z + dir.z * 13);
  draw(renderer, uT.value);
  near = me.guns[1] && me.guns[2] ? match.loot.find((s) => s.gun && hypot(s.x - me.x, s.z - me.z) < 1.3 && !me.guns.some((g) => g?.k === s.gun.k)) : null;
  if (mode === 'play' || mode === 'watch') hud.update(match, me, dt, { take: mode === 'play' && near ? near.gun.k : null, scope: zoomed && mode === 'play', aiming: ctl.scope, lock: locked, blocked: blocked && ctl.fire, crouch: ctl.crouch, view: mode === 'watch' ? P[watch] : P[me.id], yaw: lookYaw });
  ambience(dt, camera.position, dir, { fog: inFog, gust });
  frame++;
}
let last = 0, beat = 16.7, prevNow = 0;
function loop(now) {
  requestAnimationFrame(loop);
  // learn how fast this screen refreshes; on very fast ones, High draws every other refresh so the phone stays cool and steady
  const gap = now - prevNow; prevNow = now; if (gap > 4 && gap < 40) beat += (gap - beat) * (gap < beat ? 0.2 : 0.01);
  const want = beat < 10 && post.q === 'High' ? beat * 2 : beat;
  if (now - last < want * 0.75) return;
  const ms = now - last; last = now; if (window.fadeout.hold) return;
  const dt = min(ms / 1000, 0.1);
  if (mode === 'play') {
    const slow = (locked && touch ? 0.72 : 1) * zoomK(); if (kick > 1e-4) { const k = min(kick, kick * dt * 22 + 1e-4); lookPitch += k; kick -= k; } lookYaw = wrapAngle(lookYaw - ctl.lookX * SAVE.sens * slow); lookPitch = clamp(lookPitch - ctl.lookY * SAVE.sens * slow * 0.8, -1.1, 1.0); assist(dt);
  }
  ctl.lookX = ctl.lookY = 0;
  if ((mode !== 'pause' && mode !== 'edit') || live()) { acc += dt; let n = 0; while (acc >= TICK) { acc -= TICK; if (n++ < 6) tick(); } }
  render(dt);
  adapt(ms, want); uH.value = post.height;
}

/* ---------- screens ---------- */
const word = $('word'), fade = ['1', '1', '1', '.86', '.62', '.38', '.18'];
const paintWord = () => { word.innerHTML = [...NAME].map((c, i) => `<span aria-hidden="true" style="color:color-mix(in srgb,${COLORS[SAVE.color].hex} ${[100, 100, 82, 45, 12, 0, 0][i] ?? 0}%,#d9dbe2);opacity:${fade[i] ?? 0.2}">${c}</span>`).join(''); document.documentElement.style.setProperty('--mine', COLORS[SAVE.color].hex); };
const press = (box, v) => [...box.children].forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v) === String(v)));
$('colors').innerHTML = COLORS.map((c, i) => `<button type="button" data-v="${i}" style="--c:${c.hex}" aria-label="${c.name}"></button>`).join('');
const group = (id, val, f) => { press($(id), val); $(id).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { f(b.dataset.v); press($(id), b.dataset.v); save(); } }); };
group('colors', SAVE.color, (v) => { SAVE.color = +v; paintWord(); });
group('skill', SAVE.skill, (v) => (SAVE.skill = +v));
group('quality', SAVE.q, (v) => { SAVE.q = post.q = v; quality(); });
group('snd', SAVE.mute ? 'off' : 'on', (v) => (SAVE.mute = sound.muted = v === 'off'));
$('name').value = SAVE.name; $('name').addEventListener('input', () => { SAVE.name = $('name').value.trim() || 'You'; save(); });
const dial = (id, key, lo, hi, step, f) => { // two big buttons are easier to hit than a slider
  const [less, out, more] = $(id).children, show = () => { out.textContent = Math.round(SAVE[key] * 100) + '%'; less.disabled = SAVE[key] <= lo; more.disabled = SAVE[key] >= hi; f?.(); };
  const by = (d) => () => { SAVE[key] = clamp(Math.round((SAVE[key] + d) * 100) / 100, lo, hi); show(); save(); };
  less.addEventListener('click', by(-step)); more.addEventListener('click', by(step)); show();
};
dial('sens', 'sens', 0.4, 2, 0.1); dial('size', 'size', 0.8, 1.2, 0.1, () => { stage.size = SAVE.size; fit(); });
$('sizeRow').hidden = !touch;
const fsShow = () => document.querySelectorAll('.fs:not(#menuPad)').forEach((b) => { b.hidden = !full.can || full.installed; b.lastChild.textContent = full.on ? 'Exit full screen' : 'Full screen'; });
document.querySelectorAll('.fs:not(#menuPad)').forEach((b) => b.addEventListener('click', () => (full.on ? full.leave() : full.enter())));
for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => { fsShow();
// moving the buttons: from the start screen or from a paused match
pad.save = SAVE.pad || {}; pad.left = !!SAVE.left; pad.onChange = () => { SAVE.pad = pad.save; SAVE.left = pad.left; save(); };
let editFrom = 'menu'; const openPad = () => { editFrom = mode; if (mode === 'menu') hud.reset(match, me); go('edit'); hud.guns(me); };
initPad(); applyPad(); $('move').addEventListener('click', openPad); $('menuPad').addEventListener('click', openPad); pad.onDone = () => go(editFrom);
$('move').hidden = $('menuPad').hidden = !touch; relayout(); });
sound.muted = SAVE.mute; post.q = SAVE.q; paintWord();
$('help').textContent = touch ? 'Left thumb moves, right thumb aims. Walk over a gun to pick it up. Hold fire beside a rock or tree to lean out.' + (!full.can && !full.installed && self === top ? ' For full screen, add this page to your Home Screen.' : '') : 'WASD move, mouse aim and fire, Space jump, C crouch, right click aims, G balloon, R reload, 1 to 3 change gun, E take. Hold fire beside a rock or tree to lean out.';
document.body.classList.toggle('keys', !touch);

const enter = () => { sound.start(); if (touch) full.enter(); }; // not every phone allows full screen, and the game plays either way
const grab = () => { if (!touch) { try { view.requestPointerLock()?.catch?.(() => {}); } catch {} } };
function begin(e) {
  e?.preventDefault(); $('name').blur(); enter();
  start(true); go('play'); hud.say('Three lives', 'You have a pistol. Find something better.', 2.6); grab();
}

/* ---------- playing with friends ---------- */
const WHY = { missing: 'That room is empty or has closed. Check the code, or create a new room.', full: 'That room is full. Eight can play at once.', lost: 'The connection dropped and could not be restored.', idle: 'The room closed because nobody was using it.', bad: 'Could not join that room.', replaced: 'You opened this room somewhere else.' };
const linkFor = (c) => `${location.origin}${location.pathname}?room=${c}`, address = (c) => { try { history.replaceState(null, '', c ? linkFor(c) : location.pathname); } catch {} };
const joinSay = (t) => { $('joinP').textContent = t; };
let making = 0;
function connect(code, create) {
  net?.leave(); room = null; making = create ? making + 1 : 0; joinSay(create ? 'Opening a room' : `Joining ${code}`); $('create').disabled = $('joinGo').disabled = true;
  net = new Net(map, {
    room(info) { room = info; address(code); if (mode === 'join') go('room'); showRoom(); },
    start(g, mine) { setup(g, mine); hud.reset(match, me); $('link').hidden = true; go('play'); hud.say('Three lives', 'You have a pistol. Find something better.', 2.6); grab(); },
    gone(why) {
      net = room = null; $('link').hidden = true; $('create').disabled = $('joinGo').disabled = false;
      if (why === 'taken' && making < 5) return connect(makeCode(), true); // someone already has that code
      address(null); if (!idle()) start(false); joinSay(WHY[why] || WHY.bad); go('join');
    },
    link(ok) { $('link').hidden = ok; $('create').disabled = $('joinGo').disabled = false; },
    fix(x, y, z) { if (live()) { const q = prev[me.id]; q.x += x; q.y += y; q.z += z; } },
  });
  net.connect(code, { name: SAVE.name, color: SAVE.color, create });
}
function leaveRoom() { net?.leave(); net = room = null; address(null); $('link').hidden = true; $('create').disabled = $('joinGo').disabled = false; }
function backToRoom() { net.match = null; start(false); go('room'); showRoom(); }
function showRoom() {
  if (!room) return;
  const n = room.people.length, on = room.people.filter((p) => !p.away).length;
  $('roomCode').textContent = room.code; $('people').textContent = '';
  room.people.forEach((p, i) => { const li = document.createElement('li'), d = document.createElement('i'), a = document.createElement('span'), b = document.createElement('span'); li.style.setProperty('--c', COLORS[p.color].hex); a.textContent = p.name; b.textContent = [i === room.you ? 'You' : '', p.host ? 'Host' : '', p.away ? 'Away' : ''].filter(Boolean).join(', '); if (i === room.you) li.className = 'you'; li.append(d, a, b); $('people').append(li); });
  $('hostBox').hidden = !room.host; $('roomGo').hidden = !room.host;
  const [less, out, more] = $('botDial').children; out.textContent = room.bots; less.disabled = room.bots <= 0; more.disabled = room.bots >= 8 - n; press($('botSkill'), room.skill);
  $('roomGo').disabled = !room.canStart || on + room.bots < 2;
  $('roomWait').textContent = !room.canStart ? 'A round is still going. You join the next one.' : room.host ? (on + room.bots < 2 ? 'Add a bot, or wait for a friend.' : '') : `Waiting for ${room.hostName || 'the host'} to start. ${room.bots ? `${room.bots} ${room.bots === 1 ? 'bot' : 'bots'} will join in.` : ''}`;
  const url = linkFor(room.code); $('whats').href = `https://wa.me/?text=${encodeURIComponent(`Play ${NAME} with me: ${url}`)}`;
}
$('friends').addEventListener('click', () => { joinSay('Open a room and send the link, or type a friend\u2019s code.'); go('join'); });
$('create').addEventListener('click', () => { enter(); making = 0; connect(makeCode(), true); });
$('code').addEventListener('input', () => { $('code').value = $('code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
$('codeForm').addEventListener('submit', (e) => { e.preventDefault(); const c = $('code').value; if (!CODE.test(c)) return joinSay('A room code has 5 letters and numbers.'); $('code').blur(); enter(); connect(c, false); });
$('joinBack').addEventListener('click', () => { leaveRoom(); go('menu'); });
$('roomLeave').addEventListener('click', () => { leaveRoom(); go('menu'); });
$('roomGo').addEventListener('click', () => { enter(); net?.send({ k: 'start' }); });
$('botDial').firstElementChild.addEventListener('click', () => net?.send({ k: 'set', bots: room.bots - 1 })); $('botDial').lastElementChild.addEventListener('click', () => net?.send({ k: 'set', bots: room.bots + 1 }));
$('botSkill').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) net?.send({ k: 'set', skill: +b.dataset.v }); });
$('copy').addEventListener('click', async () => {
  const url = linkFor(room.code); let done = 'Link copied';
  try { await navigator.clipboard.writeText(url); } catch { done = url; }
  $('copy').textContent = done; setTimeout(() => ($('copy').textContent = 'Copy link'), 2500);
});

$('form').addEventListener('submit', begin); $('again').addEventListener('click', (e) => (net ? backToRoom() : begin(e)));
const quit = () => { if (net) leaveRoom(); start(false); go('menu'); };
$('home').addEventListener('click', quit); $('leave').addEventListener('click', quit);
$('watch').addEventListener('click', () => { watched = true; go('watch'); });
ctl.pause = (only) => { if (mode === 'play') go('pause'); else if (mode === 'pause' && !only) resume(); };
const resume = () => { if (touch) full.enter(); sound.start(); go('play'); if (!touch) { try { view.requestPointerLock()?.catch?.(() => {}); } catch {} } };
$('bPause').addEventListener('click', () => (mode === 'watch' ? (hud.end(match, me, !!net), go('end')) : ctl.pause()));
$('resume').addEventListener('click', resume);
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') ctl.pause(true); if (!document.hidden) net?.wake(); });
const quality = () => { fit(); uH.value = resize(renderer); };
// the keyboard also shrinks the page; leave the stage alone while a name is being typed
let was = '';
const relayout = () => { if (touch && (document.activeElement === $('name') || document.activeElement === $('code'))) return; const k = innerWidth + 'x' + innerHeight; if (k !== was) { was = k; quality(); } };
addEventListener('resize', relayout); screen.orientation?.addEventListener?.('change', () => setTimeout(relayout, 250)); for (const i of ['name', 'code']) $(i).addEventListener('blur', () => setTimeout(relayout, 300));
fsShow(); initInput(view);

start(false); was = innerWidth + 'x' + innerHeight; quality(); go('menu');
onlineHere().then((ok) => { // the friends button only appears where there is a server to play on
  if (!ok) return;
  $('friends').hidden = false; $('play').textContent = 'Practice against bots'; $('play').className = 'alt';
  const c = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
  if (CODE.test(c)) { $('code').value = c; $('friends').textContent = `Join room ${c}`; $('friends').addEventListener('click', (e) => { if (!$('code').value || room || $('friends').dataset.used) return; $('friends').dataset.used = 1; $('friends').textContent = 'Play with friends'; $('name').blur(); enter(); connect(c, false); }); }
});
// a small handle for tests and for poking at the game from the browser console
window.fadeout = { hold: false, get match() { return match; }, get me() { return me; }, get mode() { return mode; }, get people() { return people; }, map, camera, ctl, renderer, stage, get net() { return net; }, get room() { return room; }, get look3() { return [lookYaw, lookPitch]; }, begin, go, scene, tick, look(y, p) { lookYaw = y; lookPitch = p; }, step(n) { for (let i = 0; i < n; i++) tick(); acc = 0; }, render, post, quality, bakeShadows, forceScale, ready: photosReady };
// Draw everything once behind the loading screen, so nothing has to be prepared mid-match.
photosReady.then(async () => {
  scene.traverse((o) => { for (const k of ['map', 'normalMap']) if (o.material?.[k]) renderer.initTexture(o.material[k]); });
  bakeShadows(); world.everything(); draw(renderer, 0); // one full drawing for the camp's shadows
  people[0].mark('#ffffff', 'chest'); stain([0, -50, 0], [0, 1, 0], '#fff', 0.1); stain([0, -50, 0], [1, 0, 0], '#fff', 0.1); drawShots([{ x: 0, y: -50, z: 0, vx: 1, vy: 0, vz: 0, color: '#fff' }], 0);
  await renderer.compileAsync(scene, camera).catch(() => {});
  if (!window.fadeout.hold) { render(0.016); render(0.016); }
  start(false);
  $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 600);
  requestAnimationFrame((t) => { last = prevNow = t; loop(t); });
});
