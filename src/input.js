// Thumbs on a phone, or keyboard and mouse. Both fill in the same small set of wishes.
const $ = (i) => document.getElementById(i);
export const touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window && !matchMedia('(pointer: fine)').matches;
export const ctl = { mx: 0, mz: 0, lookX: 0, lookY: 0, fire: false, jump: false, balloon: false, reload: false, crouch: false, sens: 1, on: false, pause: () => {} };
const keys = {};
export function release() { ctl.mx = ctl.mz = ctl.lookX = ctl.lookY = 0; ctl.fire = ctl.jump = ctl.balloon = ctl.reload = ctl.crouch = false; for (const k in keys) keys[k] = false; stick = null; $('stick').hidden = true; looks.clear(); }
let stick = null; const looks = new Map();
export function initInput(view) {
  const R = 58;
  const look = (e, id, k) => { const l = looks.get(id); if (!l) return; ctl.lookX += (e.clientX - l.x) * k; ctl.lookY += (e.clientY - l.y) * k; l.x = e.clientX; l.y = e.clientY; };
  view.addEventListener('pointerdown', (e) => {
    if (!ctl.on) return;
    e.preventDefault();
    if (e.pointerType === 'mouse') {
      if (document.pointerLockElement !== view) { try { view.requestPointerLock()?.catch?.(() => {}); } catch {} looks.set('mouse', { x: e.clientX, y: e.clientY }); }
      if (e.button === 0) ctl.fire = true; if (e.button === 2) ctl.balloon = true;
      return;
    }
    try { view.setPointerCapture(e.pointerId); } catch {}
    if (e.clientX < innerWidth * 0.44 && !stick) { stick = { id: e.pointerId, x: e.clientX, y: e.clientY }; const s = $('stick'); s.hidden = false; s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; $('knob').style.transform = ''; } else looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  view.addEventListener('pointermove', (e) => {
    if (!ctl.on) return;
    if (e.pointerType === 'mouse') { if (document.pointerLockElement === view) { ctl.lookX += e.movementX * 0.0022; ctl.lookY += e.movementY * 0.0022; } else look(e, 'mouse', 0.004); return; }
    if (stick?.id === e.pointerId) {
      let dx = (e.clientX - stick.x) / R, dy = (e.clientY - stick.y) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
      ctl.mx = Math.abs(dx) < 0.12 ? 0 : dx; ctl.mz = Math.abs(dy) < 0.12 ? 0 : dy; $('knob').style.transform = `translate(${dx * R * 0.8}px,${dy * R * 0.8}px)`; $('stick').classList.toggle('run', l > 0.76);
    } else look(e, e.pointerId, 0.0058);
  });
  const up = (e) => { if (e.pointerType === 'mouse') { ctl.fire = false; looks.delete('mouse'); return; } if (stick?.id === e.pointerId) { stick = null; ctl.mx = ctl.mz = 0; $('stick').hidden = true; } looks.delete(e.pointerId); };
  view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
  view.addEventListener('contextmenu', (e) => e.preventDefault());

  const btn = (id, down, upf, aims) => {
    const b = $(id);
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (!ctl.on) return; try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('on'); down(); if (aims) looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); });
    b.addEventListener('pointermove', (e) => { if (aims && ctl.on) look(e, e.pointerId, 0.0058); });
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, (e) => { b.classList.remove('on'); looks.delete(e.pointerId); upf?.(); });
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  btn('bFire', () => (ctl.fire = true), () => (ctl.fire = false), true);
  btn('bJump', () => (ctl.jump = true)); btn('bBalloon', () => (ctl.balloon = true)); btn('bReload', () => (ctl.reload = true));
  btn('bCrouch', () => { ctl.crouch = !ctl.crouch; });

  const move = () => { if (stick) return; ctl.mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0); ctl.mz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0); const w = keys.ShiftLeft || keys.ShiftRight ? 0.6 : 1; ctl.mx *= w; ctl.mz *= w; };
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (!e.repeat) ctl.pause(); return; }
    if (!ctl.on || e.target.closest?.('input')) return;
    if (/^(Key[WASDCGR]|Arrow|Space|Shift)/.test(e.code)) e.preventDefault();
    if (!e.repeat) { if (e.code === 'Space') ctl.jump = true; if (e.code === 'KeyG') ctl.balloon = true; if (e.code === 'KeyR') ctl.reload = true; if (e.code === 'KeyC') ctl.crouch = !ctl.crouch; }
    keys[e.code] = true; move();
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; if (ctl.on) move(); });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && ctl.on && !touch) ctl.pause(true); });
}
