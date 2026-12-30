// Lets each player put their buttons where their fingers are. Places are kept as shares of the screen,
// so a layout still fits if the phone's bars appear or the game moves to another screen.
import { stage, spot } from './stage.js';
const $ = (i) => document.getElementById(i);
export const PIECES = { bFire: 'Fire', bFire2: 'Left fire', bAim: 'Aim', bJump: 'Jump', bCrouch: 'Crouch', bBalloon: 'Balloon', guns: 'Guns', take: 'Take', stick: 'Joystick' };
export const pad = { save: {}, left: false, onChange() {}, onDone() {} };
let picked = null, drag = null, open = false;

export function applyPad() {
  $('bFire2').hidden = !pad.left && !open;
  $('bFire2').classList.toggle('off', !pad.left);
  for (const id in PIECES) {
    const e = $(id), p = pad.save[id];
    e.classList.toggle('placed', !!p);
    if (p) { e.style.setProperty('--px', p.x); e.style.setProperty('--py', p.y); e.style.setProperty('--k', p.k); e.style.setProperty('--o', p.o); }
  }
}
// where a piece is now, so the first touch of a slider or drag starts from what is on screen
const current = (id) => {
  if (pad.save[id]) return pad.save[id];
  const r = $(id).getBoundingClientRect(), c = spot({ clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 });
  return (pad.save[id] = { x: c.x / stage.w, y: c.y / stage.h, k: 1, o: 1 });
};
function pick(id) {
  picked = id; for (const i in PIECES) $(i).classList.toggle('picked', i === id);
  $('padName').textContent = id ? PIECES[id] : 'Drag a button to move it'; $('padTools').hidden = !id;
  if (id) { const p = current(id); $('padSize').children[1].textContent = Math.round(p.k * 100) + '%'; $('padFade').children[1].textContent = Math.round(p.o * 100) + '%'; }
}
// the panel keeps out of the way of the piece in hand; tapping empty ground brings it back to the top
const dock = () => $('padBar').classList.toggle('low', !!picked && pad.save[picked]?.y < 0.36);
// a phone can swallow the click that follows a drag, so these answer to the finger lifting instead
const tap = (e, fn) => {
  let on = null;
  e.addEventListener('pointerdown', (q) => (on = q.pointerId));
  e.addEventListener('pointerup', (q) => { if (on === q.pointerId) { on = null; fn(); } });
  e.addEventListener('click', (q) => { if (q.detail === 0) fn(); }); // from a keyboard
};
export function editPad(on) {
  open = on; document.body.classList.toggle('editing', on); $('take').hidden = !on; pick(null); applyPad();
  $('padLeft').setAttribute('aria-pressed', pad.left);
}
export function initPad() {
  const hud = $('hud');
  hud.addEventListener('pointerdown', (e) => {
    if (!open || e.target.closest('#padBar')) return;
    e.preventDefault(); e.stopPropagation();
    const id = Object.keys(PIECES).find((i) => $(i).contains(e.target)); if (!id) { pick(null); return dock(); }
    pick(id); const p = current(id), s = spot(e); applyPad();
    drag = { id: e.pointerId, dx: p.x * stage.w - s.x, dy: p.y * stage.h - s.y };
    try { hud.setPointerCapture(e.pointerId); } catch {}
  }, true);
  hud.addEventListener('pointermove', (e) => {
    if (!open || drag?.id !== e.pointerId) return;
    const s = spot(e), p = pad.save[picked], r = $(picked).getBoundingClientRect(), w = (stage.turned ? r.height : r.width) / 2, h = (stage.turned ? r.width : r.height) / 2;
    p.x = Math.min(1 - w / stage.w, Math.max(w / stage.w, (s.x + drag.dx) / stage.w)); p.y = Math.min(1 - h / stage.h, Math.max(h / stage.h, (s.y + drag.dy) / stage.h)); applyPad();
  });
  const end = (e) => { if (drag?.id === e.pointerId) { drag = null; dock(); pad.onChange(); } };
  hud.addEventListener('pointerup', end); hud.addEventListener('pointercancel', end);
  const dial = (box, key, lo, hi) => [0, 2].forEach((i) => tap($(box).children[i], () => { if (!picked) return; const p = current(picked); p[key] = Math.round(Math.min(hi, Math.max(lo, p[key] + (i ? 0.1 : -0.1))) * 10) / 10; applyPad(); pick(picked); pad.onChange(); }));
  dial('padSize', 'k', 0.6, 1.8); dial('padFade', 'o', 0.2, 1);
  tap($('padLeft'), () => { pad.left = !pad.left; $('padLeft').setAttribute('aria-pressed', pad.left); applyPad(); pad.onChange(); });
  tap($('padDone'), () => { editPad(false); dock(); pad.onDone(); });
  tap($('padReset'), () => { pad.save = {}; pad.left = false; pick(null); dock(); applyPad(); $('padLeft').setAttribute('aria-pressed', false); pad.onChange(); });
}
