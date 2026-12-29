// The game is always wider than tall. When a phone (or the app showing the page) stays upright,
// the whole stage is turned a quarter, so you hold the phone sideways and nothing else changes.
const el = document.getElementById('stage');
export const stage = { el, w: 1, h: 1, u: 1, turned: false, size: 1, touch: matchMedia('(pointer: coarse)').matches };
export function fit() {
  const W = innerWidth, H = innerHeight, t = (stage.turned = stage.touch && H > W);
  stage.w = t ? H : W; stage.h = t ? W : H;
  stage.u = Math.min(1.2, Math.max(0.82, stage.h / 390)) * stage.size;
  el.classList.toggle('turned', t);
  el.style.width = stage.w + 'px'; el.style.height = stage.h + 'px';
  el.style.transform = t ? `translateX(${W}px) rotate(90deg)` : 'none';
  el.style.setProperty('--u', stage.u);
}
// where a touch is, measured on the stage
export const spot = (e) => (stage.turned ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });

const doc = document.documentElement, ask = doc.requestFullscreen || doc.webkitRequestFullscreen;
export const full = {
  can: !!ask && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? false),
  installed: matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true,
  get on() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  // must be called from a tap; phones that refuse still get the turned stage
  async enter() {
    if (!this.can || this.on) return;
    try { await ask.call(doc, { navigationUI: 'hide' }); } catch { return; }
    try { await screen.orientation.lock('landscape'); } catch {}
  },
  leave() { (document.exitFullscreen || document.webkitExitFullscreen)?.call(document); },
};
