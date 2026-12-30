// All sound is made by code and placed in the world, so headphones tell you where people are.
let AC = null, out, noise, bed = {}, muted = false;
export const sound = {
  get muted() { return muted; },
  set muted(v) { muted = v; if (out) out.gain.value = v ? 0 : 0.85; },
  start() {
    if (AC) { AC.resume(); return; }
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
    out = AC.createGain(); out.gain.value = muted ? 0 : 0.85;
    const comp = AC.createDynamicsCompressor(); out.connect(comp).connect(AC.destination);
    noise = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, f, q, to = out) => { const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noise; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(to); s.start(); return { fl, g }; };
    bed.wind = loop('bandpass', 420, 0.5); bed.leaves = loop('highpass', 3200, 0.3); bed.fog = loop('lowpass', 260, 0.8);
    const f = spot([0, 0.6, 0], 3); bed.fire = loop('lowpass', 700, 0.4, f);
  },
};
function spot(at, ref = 4) {
  const p = AC.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.35; p.maxDistance = 120;
  p.positionX.value = at[0]; p.positionY.value = at[1]; p.positionZ.value = at[2]; p.connect(out); return p;
}
const env = (g, t, v, a = 0.004) => { const n = AC.currentTime; g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(v, n + a); g.gain.exponentialRampToValueAtTime(0.0001, n + t); };
function hiss(f, t, v, type, to, f2 = f * 0.4, q = 0.8) {
  const s = AC.createBufferSource(), fl = AC.createBiquadFilter(), g = AC.createGain(), n = AC.currentTime;
  s.buffer = noise; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, n); fl.frequency.exponentialRampToValueAtTime(f2, n + t);
  env(g, t, v); s.connect(fl).connect(g).connect(to); s.start(n, Math.random() * 1.5); s.stop(n + t + 0.02);
}
function tone(f, t, v, to, type = 'sine', f2 = f, wait = 0) {
  const o = AC.createOscillator(), g = AC.createGain(), n = AC.currentTime + wait;
  o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(f2, n + t);
  g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(v, n + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, n + t);
  o.connect(g).connect(to); o.start(n); o.stop(n + t + 0.02);
}
const at = (p, ref) => (p ? spot(p, ref) : out), ok = () => AC && !muted;
export const play = {
  shot(p, k = 'pistol') { // every gun has its own voice: [hiss pitch, length, loudness, thump pitch, how far it carries]
    if (!ok()) return;
    const [f, t, v, b, far] = { pistol: [2100, 0.08, 0.9, 240, 7], smg: [2500, 0.055, 0.75, 260, 7], rifle: [1700, 0.1, 1.1, 180, 9], shotgun: [900, 0.24, 1.5, 95, 10], marksman: [1400, 0.17, 1.3, 140, 12], sniper: [1100, 0.34, 1.7, 80, 17] }[k] || [1900, 0.09, 1, 210, 7];
    const o = at(p, far), m = p ? 1.1 : 0.4; hiss(f, t, v * m, 'bandpass', o, f * 0.25); tone(b, t * 1.1, v * m * 0.65, o, 'triangle', b * 0.33);
    if (k === 'sniper') { hiss(500, 0.9, 0.35 * m, 'lowpass', o, 120); if (!p) tone(900, 0.05, 0.1, out, 'square', 500, 0.55), tone(700, 0.05, 0.1, out, 'square', 400, 0.8); }
  },
  swap() { if (!ok()) return; tone(620, 0.04, 0.12, out, 'square', 380); tone(900, 0.04, 0.1, out, 'square', 600, 0.12); },
  head() { if (!ok()) return; tone(1320, 0.09, 0.22, out, 'sine'); tone(1760, 0.22, 0.24, out, 'sine', 1760, 0.07); },
  splat(p) { if (!ok()) return; const o = at(p, 3); hiss(1300, 0.12, 0.8, 'lowpass', o, 260); tone(330, 0.07, 0.25, o, 'sine', 120); },
  burst(p) { if (!ok()) return; const o = at(p, 7); hiss(1000, 0.4, 1.6, 'lowpass', o, 160); tone(150, 0.25, 0.9, o, 'sine', 50); },
  step(p, k, on) {
    if (!ok()) return; const o = at(p, 2.4), v = k * (p ? 1.5 : 0.14);
    const [f, t, ty] = { grass: [1500, 0.1, 'bandpass'], brush: [3400, 0.17, 'bandpass'], gravel: [2600, 0.12, 'highpass'], dirt: [420, 0.09, 'lowpass'], cloth: [600, 0.1, 'lowpass'] }[on] || [900, 0.1, 'bandpass'];
    hiss(f, t, v * (on === 'dirt' || on === 'cloth' ? 1.4 : 0.8), ty, o, f * 0.6); if (k > 0.5) tone(95, 0.07, v * 0.6, o, 'sine', 55);
  },
  hurt() { if (!ok()) return; hiss(900, 0.28, 0.9, 'lowpass', out, 150); tone(160, 0.3, 0.5, out, 'triangle', 60); },
  tag() { if (!ok()) return; tone(880, 0.09, 0.2, out, 'sine'); tone(1320, 0.16, 0.2, out, 'sine', 1320, 0.07); },
  empty() { if (ok()) tone(1500, 0.03, 0.12, out, 'square', 900); },
  reload() { if (!ok()) return; for (const w of [0, 0.35, 0.95, 1.25]) tone(700 + w * 300, 0.04, 0.13, out, 'square', 400, w); },
  pick() { if (!ok()) return; tone(520, 0.1, 0.18, out, 'triangle'); tone(780, 0.14, 0.18, out, 'triangle', 780, 0.08); },
  warn() { if (!ok()) return; for (const w of [0, 0.42]) { tone(311, 0.38, 0.16, out, 'sawtooth', 294, w); tone(233, 0.38, 0.14, out, 'triangle', 220, w); } },
  end(won) { if (!ok()) return; (won ? [392, 494, 587, 784] : [392, 349, 311, 262]).forEach((f, i) => tone(f, 0.5, 0.2, out, 'triangle', f, i * 0.16)); },
};
let bird = 2;
export function ambience(dt, cam, dir, { fog, gust, playing }) {
  if (!AC) return;
  const L = AC.listener, n = AC.currentTime, s = (p, v) => p.setTargetAtTime(v, n, 0.1);
  if (L.positionX) { s(L.positionX, cam.x); s(L.positionY, cam.y); s(L.positionZ, cam.z); L.forwardX.value = dir.x; L.forwardY.value = dir.y; L.forwardZ.value = dir.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
  else { L.setPosition(cam.x, cam.y, cam.z); L.setOrientation(dir.x, dir.y, dir.z, 0, 1, 0); }
  s(bed.wind.g.gain, 0.035 + gust * 0.03); s(bed.leaves.g.gain, 0.006 + gust * 0.012); s(bed.fog.g.gain, fog * 0.5); s(bed.fire.g.gain, 0.5 + Math.random() * 0.5);
  if (!ok()) return;
  if (Math.random() < dt * 5) hiss(2200, 0.03, 0.5, 'highpass', spot([0, 0.6, 0], 2));
  bird -= dt;
  if (bird < 0) { bird = 2 + Math.random() * 6; const a = Math.random() * 6.28, o = spot([cam.x + Math.cos(a) * 22, cam.y + 8, cam.z + Math.sin(a) * 22], 9), f = 2300 + Math.random() * 1400; for (let i = 0; i < 2 + Math.random() * 3; i++) tone(f, 0.08, 0.11, o, 'sine', f * (1.1 + Math.random() * 0.2), i * 0.13); }
}
