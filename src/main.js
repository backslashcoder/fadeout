// Puts it together: runs the match, moves the camera and draws each frame.
import * as THREE from 'three';
import { TICK, COLORS, BOT_NAMES, NAME, MAP_R, FINAL_STEP } from './config.js';
import { sin, cos, min, max, clamp, lerp, hypot, atan2, wrapAngle, exp, PI } from './util.js';
import { createMap, groundHeight } from './map.js';
import { Match, forward } from './sim.js';
import { Bot } from './bots.js';
import { scene, camera, sun, SUN, ATM, setSky, SUNSET, uT } from './sky.js';
import { buildWorld, uPeople } from './world.js';
import { Person } from './people.js';
import { stain, spray, drawShots, tickParticles, clearPaint, dust, puff } from './paint.js';
import { post, resize, adapt, draw } from './post.js';
import { pollen, fireflies, uH } from './flecks.js';
import { ctl, initInput, touch, release } from './input.js';
import { sound, play, ambience } from './audio.js';
import { hud } from './hud.js';
import { stage, fit, full } from './stage.js';

const $ = (i) => document.getElementById(i), view = $('view');
const SAVE = { size: 1, name: 'You', color: 0, skill: 0.42, sens: 1, q: 'High', mute: false };
try { Object.assign(SAVE, JSON.parse(localStorage.getItem('fadeout') || '{}')); } catch {}
const save = () => { try { localStorage.setItem('fadeout', JSON.stringify(SAVE)); } catch {} };
document.title = NAME;

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: view, powerPreference: 'high-performance', antialias: false }); } catch (e) { $('loadS').textContent = 'This browser has 3D graphics turned off. Try Chrome or Safari.'; throw e; }
renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;

const map = createMap(), world = buildWorld(map);
setSky(renderer, SUNSET); scene.add(pollen, fireflies);
sun.shadow.mapSize.set(2048, 2048);

let mode = 'menu', match, me, bots = [], people = [], prev = [], acc = 0, sees = {}, lookYaw = 0, lookPitch = 0, frame = 0, watch = null, watched = false, shake = 0, side = 1, dist = 2.6, locked = null, blocked = false, warned = 0;
const camAt = new THREE.Vector3(), dir = new THREE.Vector3();

function start(real) {
  people.forEach((p) => p.dispose()); clearPaint(); drawShots([], 0);
  const mine = real ? SAVE.color : 0, others = COLORS.map((_, i) => i).filter((i) => i !== mine);
  const seed = (Math.random() * 1e6) | 0, names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  match = new Match(map, [{ name: real ? SAVE.name : names[5], color: COLORS[mine].hex, bot: !real, skill: 0.4 }, ...[0, 1, 2].map((i) => ({ name: names[i], color: COLORS[others[(i * 2 + (seed % 5)) % 5]].hex, bot: true, skill: clamp(SAVE.skill + (i - 1) * 0.08, 0.05, 0.95) }))], seed);
  bots = match.players.filter((p) => p.bot).map((p) => new Bot(p.id, seed));
  people = match.players.map((p) => new Person(p.color));
  prev = match.players.map((p) => ({ x: p.x, y: p.y, z: p.z }));
  me = match.players[0]; sees = {}; watch = null; watched = false; acc = 0; warned = 0; side = 1;
  lookYaw = me.yaw; lookPitch = -0.04;
  if (real) hud.reset(match, me);
}
function go(next) {
  mode = next; ctl.on = next === 'play'; release();
  $('menu').hidden = next !== 'menu'; $('pause').hidden = next !== 'pause'; $('end').hidden = next !== 'end'; $('hud').hidden = !(next === 'play' || next === 'watch'); $('goo').hidden = next !== 'play';
  document.body.classList.toggle('watching', next === 'watch');
  if (next !== 'play' && document.pointerLockElement) document.exitPointerLock();
}

/* ---------- what the match tells us ---------- */
const far = (p) => (p === me && mode !== 'menu' ? null : [p.x, p.y + 1, p.z]);
function events() {
  const loud = mode !== 'menu';
  for (const e of match.events) {
    const p = match.players[e.id];
    if (e.type === 'shot') { people[e.id].kick = 1; if (loud) play.shot(far(p)); puff(e.at[0], e.at[1], e.at[2], 0, 0.3, 0, 0.12, 0.16, [0.8, 0.8, 0.85], 0.25, 0); if (p === me) shake = max(shake, 0.12); }
    else if (e.type === 'splat') {
      spray(e.at, e.n, e.color, e.kind === 'player' ? 22 : 10, e.kind === 'player' ? 4.5 : 3);
      if (e.kind === 'player') people[e.target].mark(e.color, e.part); else stain(e.at, e.n, e.color, { tree: 0.42, tent: 0.5, log: 0.4 }[e.kind] || 0.55 + Math.random() * 0.2);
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
      } else if (e.by === me.id) { play.tag(); hud.tagged(); navigator.vibrate?.(30); }
    } else if (e.type === 'move') { prev[e.id] = { x: p.x, y: p.y, z: p.z }; sees[e.id] = 0; if (p === me && loud) { lookYaw = atan2(p.x - match.zone.x, p.z - match.zone.z); lookPitch = -0.04; hud.say('Back in', 'Nobody can hurt you for 3 seconds', 1.6); } }
    else if (e.type === 'pickup') { if (p === me && loud) { play.pick(); hud.say('+30 paint, +1 balloon', '', 1); } }
    else if (e.type === 'reload') { if (p === me && loud) play.reload(); }
    else if (e.type === 'empty') { if (p === me && loud) { play.empty(); hud.say('No paint left', 'Look for a crate in a tent', 1.2); } }
    else if (e.type === 'zone' && loud) { play.warn(); hud.say('The colour is fading', e.step >= FINAL_STEP - 1 ? 'Soon you will have to fight where you stand' : 'Move inside the dashed ring', 2.4); }
    else if (e.type === 'out' && loud && p === me && !match.over) setTimeout(() => { if (mode === 'play') { hud.end(match, me); go('end'); } }, 1300);
    else if (e.type === 'over') { const m = match; if (mode !== 'menu') play.end(match.winner === me); setTimeout(() => { if (m !== match) return; if (mode === 'menu') start(false); else { hud.end(match, me); go('end'); } }, 2600); if (mode === 'play') hud.say(match.winner === me ? 'You win' : `${match.winner.name} wins`, '', 3); }
  }
  match.events.length = 0;
}

/* ---------- one step of the match ---------- */
function tick() {
  match.players.forEach((p, i) => { prev[i].x = p.x; prev[i].y = p.y; prev[i].z = p.z; });
  for (const b of bots) b.update(match, TICK);
  if (!me.bot) {
    const I = me.input;
    I.mx = ctl.mx; I.mz = ctl.mz; I.yaw = lookYaw; I.pitch = lookPitch; I.fire = ctl.fire; I.crouch = ctl.crouch; I.jump = ctl.jump; I.balloon = ctl.balloon; I.reload = ctl.reload;
    if (ctl.jump && ctl.crouch) ctl.crouch = false;
    ctl.jump = ctl.balloon = ctl.reload = false;
    if (I.fire || frame % 3 === 0) aimPoint(I);
  }
  match.step(TICK);
  events();
}
// where the middle of the screen lands in the world, beyond your own shoulder
function aimPoint(I) {
  const d = [dir.x, dir.y, dir.z], skip = max(0.2, (me.x - camera.position.x) * d[0] + (me.y + 1.2 - camera.position.y) * d[1] + (me.z - camera.position.z) * d[2] + 0.35);
  const o = [camera.position.x + d[0] * skip, camera.position.y + d[1] * skip, camera.position.z + d[2] * skip];
  const h = map.raycast(o, d, 90); let t = h ? h.t : 90;
  for (const p of match.players) if (p !== me && p.state === 'alive') for (const [x, y, z, r] of match.parts(p)) { const ex = o[0] - x, ey = o[1] - y, ez = o[2] - z, b = ex * d[0] + ey * d[1] + ez * d[2], q = b * b - (ex * ex + ey * ey + ez * ez - r * r * 1.3); if (q > 0 && b < 0) t = min(t, -b - Math.sqrt(q)); }
  t = max(t, 1.2);
  I.aim = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  const m = match.muzzle(me), v = [I.aim[0] - m[0], I.aim[1] - m[1], I.aim[2] - m[2]], l = hypot(...v), w = map.raycast(m, v.map((q) => q / l), min(l, 6), { tents: false });
  blocked = !!w && w.t < l - 0.7 && w.t < 3 && !(me.cover && !I.fire);
}
// a gentle hand for thumbs: slows the aim near a rival you can see, and follows them a little
function assist(dt) {
  locked = null; let best = 0.1;
  const e = match.eye(me);
  for (const p of match.players) {
    if (p === me || p.state !== 'alive' || !(sees[p.id] > 0.5)) continue;
    const y = p.y + match.height(p) * 0.66, dx = p.x - camera.position.x, dz = p.z - camera.position.z, d = hypot(dx, dz); if (d > 48) continue;
    const a = wrapAngle(atan2(-dx, -dz) - lookYaw), b = Math.atan2(y - camera.position.y, d) - lookPitch, off = hypot(a, b) * (0.5 + d / 40);
    if (off < best) { best = off; locked = { a, b, d }; }
  }
  if (locked && touch && (ctl.fire || hypot(ctl.mx, ctl.mz) > 0.2)) { const k = min(1, dt * (ctl.fire ? 3.2 : 1.2)); lookYaw += locked.a * k; lookPitch += locked.b * k; }
}

/* ---------- camera ---------- */
const at = (i, k) => { const p = match.players[i], q = prev[i]; return { ...p, x: lerp(q.x, p.x, k), y: lerp(q.y, p.y, k), z: lerp(q.z, p.z, k), input: p.input }; };
let eyeY = 1.6, ty = 0, orbit = 2.2;
function moveCamera(p, dt, yaw, pitch) {
  eyeY += (match.height(p) - 0.1 - eyeY) * min(1, dt * 12); ty += (p.y - ty) * min(1, dt * 18); if (Math.abs(p.y - ty) > 1) ty = p.y;
  side += (p.side - side) * min(1, dt * 7);
  const f = forward(yaw, pitch), c = cos(yaw), s = sin(yaw), aim = p.input.fire ? 1 : 0;
  const head = [p.x, ty + eyeY + 0.12, p.z], sh = side * (0.52 + Math.abs(p.lean) * 0.25);
  let r = [c * sh, 0.1, -s * sh], l = hypot(...r), h = map.raycast(head, r.map((q) => q / l), l + 0.2, { tents: false });
  const k = h ? max(0, h.t - 0.2) / l : 1, piv = [head[0] + r[0] * k, head[1] + r[1] * k, head[2] + r[2] * k];
  const want = (camera.aspect < 1 ? 3.3 : 2.5) - aim * 0.35 + (p.state !== 'alive' ? 1.6 : 0), b = f.map((q) => -q); h = map.raycast(piv, b, want + 0.25);
  const D = h ? max(0.12, h.t - 0.25) : want;
  dist = D < dist ? D : lerp(dist, D, min(1, dt * 5));
  camAt.set(piv[0] + b[0] * dist, piv[1] + b[1] * dist, piv[2] + b[2] * dist);
  camAt.y = max(camAt.y, groundHeight(camAt.x, camAt.z) + 0.16);
  shake *= exp(-dt * 7); const j = shake * 0.025;
  camera.position.copy(camAt); camera.rotation.set(pitch + (Math.random() - 0.5) * j, yaw + (Math.random() - 0.5) * j, 0, 'YXZ');
  const base = camera.aspect < 1 ? 74 : 58, fov = base - aim * 5 + min(4, max(0, (p.speed || 0) - 3.5) * 2); camera.fov += (fov - camera.fov) * min(1, dt * 9); camera.updateProjectionMatrix();
  camera.getWorldDirection(dir);
}
function menuCamera(dt) {
  orbit += dt * 0.035; const r = 9.5, x = cos(orbit) * r, z = sin(orbit) * r;
  camera.position.set(x, max(groundHeight(x, z), 0) + 1.9, z); camera.fov = camera.aspect < 1 ? 66 : 52; camera.updateProjectionMatrix();
  camera.lookAt(-cos(orbit) * 4 + (camera.aspect < 1 ? 0 : sin(orbit) * -3), camera.aspect < 1 ? 0.3 : 2.4, -sin(orbit) * 4 + (camera.aspect < 1 ? 0 : cos(orbit) * 3)); camera.getWorldDirection(dir);
}

/* ---------- a frame ---------- */
function render(dt) {
  const k = acc / TICK, live = mode === 'play' || mode === 'pause' || (mode === 'end' && !match.over && !watched), P = match.players.map((_, i) => at(i, k));
  uT.value += dt; const gust = 0.5 + 0.5 * sin(uT.value * 0.31) * sin(uT.value * 0.17 + 1);
  if (mode === 'menu') menuCamera(dt);
  else if ((mode === 'watch' || (mode === 'end' && match.over)) && me.state === 'out') {
    if (watch === null || match.players[watch].state === 'out') watch = (match.players.find((p) => p.state !== 'out') || me).id;
    const w = P[watch]; lookYaw += wrapAngle(w.yaw - lookYaw) * min(1, dt * 4); lookPitch += (w.pitch * 0.6 - 0.1 - lookPitch) * min(1, dt * 3); moveCamera(w, dt, lookYaw, lookPitch);
  } else moveCamera(P[0], dt, lookYaw, lookPitch);

  window.fadeout.cam?.(camera);
  P.forEach((p, i) => {
    const o = people[i], self = p.id === (mode === 'watch' ? watch : 0) && mode !== 'menu';
    if (p.state === 'out') { p.gone = match.players[i].gone = (match.players[i].gone || 0) + dt; }
    // rivals are only drawn when your own player could see them, so the camera never peeks round corners for you
    if (live && !self && frame % 4 === i % 4) sees[p.id] = match.canSee(me, match.players[i]) ? 1 : max(0, (sees[p.id] || 0) - dt * 4 * 3);
    o.root.visible = (p.gone || 0) < 3 && (self ? dist > 0.75 : !live || (sees[p.id] || 0) > 0);
    if (o.root.visible) o.pose({ ...p, state: p.state }, dt, groundHeight);
    uPeople.value[i].set(p.x, p.state === 'out' ? -99 : p.y, p.z, 1);
  });
  drawShots(match.shots, TICK - acc);
  tickParticles(mode === 'pause' ? 0 : dt, world.fireAt);
  world.fire.intensity = 26 + 9 * sin(uT.value * 11) * sin(uT.value * 7.3) + 5 * sin(uT.value * 23);
  match.crates.forEach((c, i) => (world.crates[i].visible = c.back <= 0));

  const z = match.zone; ATM.uZone.value.set(z.x, z.z, z.r, uT.value);
  world.wall.scale.set(max(z.r, 0.01), 15, max(z.r, 0.01)); world.wall.position.set(z.x, groundHeight(z.x, z.z) + 4.5, z.z); world.wall.material.uniforms.uR.value = max(z.r, 4); world.wall.visible = z.r > 0.3;
  const inFog = mode === 'menu' ? 0 : clamp((hypot(camera.position.x - z.x, camera.position.z - z.z) - z.r + 1) / 4, 0, 1);
  post.grey += (inFog * 0.62 - post.grey) * min(1, dt * 4);
  for (const m of world.cells) m.visible = hypot(m.boundingSphere.center.x - camera.position.x, m.boundingSphere.center.z - camera.position.z) < 34 + 10;

  if (frame % 2 === 0) { // shadows follow the view in whole-pixel steps so they never shimmer
    const st = 68 / sun.shadow.mapSize.x * 4, fx = Math.round((camera.position.x + dir.x * 20) / st) * st, fz = Math.round((camera.position.z + dir.z * 20) / st) * st;
    sun.target.position.set(fx, 0, fz); sun.position.set(fx, 0, fz).addScaledVector(SUN, 130); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true;
  }
  draw(renderer, uT.value);
  if (mode === 'play' || mode === 'watch') hud.update(match, me, dt, { lock: locked, blocked: blocked && ctl.fire, crouch: ctl.crouch, view: mode === 'watch' ? P[watch] : P[0], yaw: lookYaw });
  ambience(dt, camera.position, dir, { fog: inFog, gust });
  frame++;
}
let last = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const ms = now - last; last = now; if (window.fadeout.hold) return;
  const dt = min(ms / 1000, 0.1);
  if (mode === 'play') {
    const slow = locked && touch ? 0.55 : 1; lookYaw = wrapAngle(lookYaw - ctl.lookX * SAVE.sens * slow); lookPitch = clamp(lookPitch - ctl.lookY * SAVE.sens * slow * 0.8, -1.1, 1.0); assist(dt);
  }
  ctl.lookX = ctl.lookY = 0;
  if (mode !== 'pause') { acc += dt; let n = 0; while (acc >= TICK) { acc -= TICK; if (n++ < 6) tick(); } }
  render(dt);
  const h = adapt(renderer, ms); if (h) uH.value = h;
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
const fsShow = () => document.querySelectorAll('.fs').forEach((b) => { b.hidden = !full.can || full.installed; b.lastChild.textContent = full.on ? 'Exit full screen' : 'Full screen'; });
document.querySelectorAll('.fs').forEach((b) => b.addEventListener('click', () => (full.on ? full.leave() : full.enter())));
for (const t of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(t, () => { fsShow(); relayout(); });
sound.muted = SAVE.mute; post.q = SAVE.q; paintWord();
$('help').textContent = touch ? 'Left thumb moves, right thumb aims. Hold fire beside a rock or tree to lean out and shoot.' + (!full.can && !full.installed && self === top ? ' For full screen, add this page to your Home Screen.' : '') : 'WASD move, mouse aim and fire, Space jump, C crouch, right click or G balloon, R reload. Hold fire beside a rock or tree to lean out.';
document.body.classList.toggle('keys', !touch);

function begin(e) {
  e?.preventDefault(); $('name').blur(); sound.start();
  if (touch) full.enter(); // not every phone allows it, and the game plays either way
  start(true); go('play'); hud.say('Three lives', 'Stay in the colour. Be the last one left.', 2.6);
  if (!touch) { try { view.requestPointerLock()?.catch?.(() => {}); } catch {} }
}
$('form').addEventListener('submit', begin); $('again').addEventListener('click', begin);
$('home').addEventListener('click', () => { start(false); go('menu'); });
$('leave').addEventListener('click', () => { start(false); go('menu'); });
$('watch').addEventListener('click', () => { watched = true; go('watch'); });
ctl.pause = (only) => { if (mode === 'play') go('pause'); else if (mode === 'pause' && !only) resume(); };
const resume = () => { if (touch) full.enter(); sound.start(); go('play'); if (!touch) { try { view.requestPointerLock()?.catch?.(() => {}); } catch {} } };
$('bPause').addEventListener('click', () => (mode === 'watch' ? (hud.end(match, me), go('end')) : ctl.pause()));
$('resume').addEventListener('click', resume);
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'play') ctl.pause(true); });
const quality = () => { fit(); uH.value = resize(renderer); };
// the keyboard also shrinks the page; leave the stage alone while a name is being typed
let was = '';
const relayout = () => { if (document.activeElement === $('name') && touch) return; const k = innerWidth + 'x' + innerHeight; if (k !== was) { was = k; quality(); } };
addEventListener('resize', relayout); screen.orientation?.addEventListener?.('change', () => setTimeout(relayout, 250)); $('name').addEventListener('blur', () => setTimeout(relayout, 300));
fsShow(); initInput(view);

start(false); was = innerWidth + 'x' + innerHeight; quality(); go('menu');
// a small handle for tests and for poking at the game from the browser console
window.fadeout = { hold: false, get match() { return match; }, get me() { return me; }, get mode() { return mode; }, get people() { return people; }, map, camera, ctl, renderer, stage, begin, go, scene, tick, look(y, p) { lookYaw = y; lookPitch = p; }, step(n) { for (let i = 0; i < n; i++) tick(); acc = 0; }, render, post, quality };
renderer.compileAsync(scene, camera).catch(() => {}).then(() => { $('load').classList.add('gone'); setTimeout(() => $('load').remove(), 600); requestAnimationFrame((t) => { last = t; loop(t); }); });
