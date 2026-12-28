// Shared maths and repeatable noise. No graphics here, so the game server can use it too.
export const { sin, cos, abs, min, max, sqrt, exp, PI, floor, sign, pow, atan2, hypot } = Math;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sm = (a, b, x) => {
  x = clamp((x - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
export const wrapAngle = (a) => a - 2 * PI * Math.round(a / (2 * PI));
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash = (x, y) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// value noise; w makes it repeat every w cells
export const vn = (x, y, w = 0) => {
  const i = floor(x), j = floor(y);
  let f = x - i, g = y - j;
  f = f * f * (3 - 2 * f);
  g = g * g * (3 - 2 * g);
  let a = i, b = i + 1, c = j, d = j + 1;
  if (w) {
    a = ((a % w) + w) % w; b = ((b % w) + w) % w;
    c = ((c % w) + w) % w; d = ((d % w) + w) % w;
  }
  return lerp(lerp(hash(a, c), hash(b, c), f), lerp(hash(a, d), hash(b, d), f), g);
};
export const fbm = (x, y, o, w = 0) => {
  let s = 0, a = 0.5;
  for (let i = 0; i < o; i++) {
    s += a * vn(x, y, w);
    x = x * 2 + (w ? 0 : 17.3);
    y = y * 2 + (w ? 0 : 9.1);
    w *= 2;
    a *= 0.5;
  }
  return s / (1 - pow(0.5, o));
};
export const ridge = (x, y, o) => {
  let s = 0, a = 0.5, p = 1;
  for (let i = 0; i < o; i++) {
    let n = 1 - abs(2 * vn(x, y) - 1);
    n *= n;
    s += a * n * p;
    p = n;
    x = x * 2.03 + 31;
    y = y * 2.03 + 11;
    a *= 0.5;
  }
  return s;
};
