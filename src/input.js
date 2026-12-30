// Thumbs on a phone, or keyboard and mouse. Both fill in the same small set of wishes.
import { stage, spot } from './stage.js';
const $ = (i) => document.getElementById(i);
export const touch = stage.touch;
export const ctl = { mx: 0, mz: 0, lookX: 0, lookY: 0, fire: false, jump: false, balloon: false, reload: false, crouch: false, scope: false, take: false, slot: 0, sens: 1, on: false, pause: () => {} };
const keys = {};
export function release() { ctl.mx = ctl.mz = ctl.lookX = ctl.lookY = 0; ctl.fire = ctl.jump = ctl.balloon = ctl.take = ctl.scope = ctl.reload = ctl.crouch = false; for (const k in keys) keys[k] = false; letGo(); looks.clear(); }
// the stick waits in its corner and jumps under your thumb wherever you press on the left
const letGo = () => { stick = null; const s = $('stick'); s.classList.remove('held', 'run'); s.style.left = s.style.top = ''; $('knob').style.transform = ''; };
let stick = null; const looks = new Map();
export function initInput(view) {
  const look = (e, id, k) => { const l = looks.get(id); if (!l) return; const q = spot(e); ctl.lookX += (q.x - l.x) * k; ctl.lookY += (q.y - l.y) * k; l.x = q.x; l.y = q.y; };
  view.addEventListener('pointerdown', (e) => {
    if (!ctl.on) return;
    e.preventDefault();
    if (e.pointerType === 'mouse') {
      if (document.pointerLockElement !== view) { try { view.requestPointerLock()?.catch?.(() => {}); } catch {} looks.set('mouse', spot(e)); }
      if (e.button === 0) ctl.fire = true; if (e.button === 2) ctl.scope = true;
      return;
    }
    try { view.setPointerCapture(e.pointerId); } catch {}
    const q = spot(e);
    if (q.x < stage.w * 0.44 && !stick) { stick = { id: e.pointerId, ...q }; const s = $('stick'); s.classList.add('held'); s.style.setProperty('--hx', q.x + 'px'); s.style.setProperty('--hy', q.y + 'px'); s.classList.toggle('placed', s.style.getPropertyValue('--px') !== ''); s.style.left = q.x + 'px'; s.style.top = q.y + 'px'; $('knob').style.transform = ''; } else looks.set(e.pointerId, q);
  });
  view.addEventListener('pointermove', (e) => {
    if (!ctl.on) return;
    if (e.pointerType === 'mouse') { if (document.pointerLockElement === view) { ctl.lookX += e.movementX * 0.0022; ctl.lookY += e.movementY * 0.0022; } else look(e, 'mouse', 0.004); return; }
    if (stick?.id === e.pointerId) {
      const q = spot(e), R = 58 * stage.u; let dx = (q.x - stick.x) / R, dy = (q.y - stick.y) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      ctl.mx = Math.abs(dx) < 0.12 ? 0 : dx; ctl.mz = Math.abs(dy) < 0.12 ? 0 : dy; $('knob').style.transform = `translate(${dx * R * 0.8}px,${dy * R * 0.8}px)`; $('stick').classList.toggle('run', l > 0.76);
    } else look(e, e.pointerId, 0.0058);
  });
  const up = (e) => { if (e.pointerType === 'mouse') { if (e.button === 2) ctl.scope = false; else { ctl.fire = false; looks.delete('mouse'); } return; } if (stick?.id === e.pointerId) { ctl.mx = ctl.mz = 0; letGo(); } looks.delete(e.pointerId); };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  view.addEventListener('contextmenu', (e) => e.preventDefault());

  const btn = (id, down, upf, aims) => {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!ctl.on) return; try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('on'); down(); if (aims) looks.set(e.pointerId, spot(e)); });
    b.addEventListener('pointermove', (e) => { if (aims && ctl.on) look(e, e.pointerId, 0.0058); });
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, (e) => { b.classList.remove('on'); looks.delete(e.pointerId); upf?.(); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  for (const f of ['bFire', 'bFire2']) btn(f, () => (ctl.fire = true), () => (ctl.fire = false), true);
  btn('bAim', () => (ctl.scope = !ctl.scope), null, true); btn('take', () => (ctl.take = true));
  // tap a gun to hold it; tap the one you hold to reload
  document.querySelectorAll('.gun').forEach((b) => b.addEventListener('pointerdown', (e) => { if (!ctl.on) return; e.preventDefault(); if (b.classList.contains('held')) ctl.reload = true; else ctl.slot = +b.dataset.i + 1; }));
  view.addEventListener('wheel', (e) => { if (ctl.on) ctl.slot = e.deltaY > 0 ? 'next' : 'last'; }, { passive: true });
  btn('bJump', () => (ctl.jump = true)); btn('bBalloon', () => (ctl.balloon = true));
  btn('bCrouch', () => { ctl.crouch = !ctl.crouch; });

  const move = () => { if (stick) return; ctl.mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0); ctl.mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0); const w = keys.ShiftLeft || keys.ShiftRight ? 0.6 : 1; ctl.mx *= w; ctl.mz *= w; };
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) ctl.pause(); return; }
    if (!ctl.on || e.target.closest?.('input')) return;
    if (/^(Key[WASDCGREQ]|Digit[123]|Arrow|Space|Shift)/.test(e.code)) e.preventDefault();
    if (!e.repeat) { if (e.code === 'Space') ctl.jump = true; if (e.code === 'KeyE') ctl.take = true; if (e.code === 'KeyQ') ctl.slot = 'next'; const d = /^Digit([123])$/.exec(e.code); if (d) ctl.slot = [2, 3, 1][d[1] - 1]; if (e.code === 'KeyG') ctl.balloon = true; if (e.code === 'KeyR') ctl.reload = true; if (e.code === 'KeyC') ctl.crouch = !ctl.crouch; }
    keys[e.code] = true; move();
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; if (ctl.on) move(); });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && ctl.on && !touch) ctl.pause(true); });
}
