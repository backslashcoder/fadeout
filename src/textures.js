// Every surface is painted by code, so there are no image downloads. Started from the Skidrush textures.
import * as THREE from 'three';
import { sin, cos, abs, min, max, sqrt, pow, PI, floor, hypot, clamp, lerp, sm, hash, vn, fbm, rng } from './util.js';
const rnd = rng(7);
const TS = 512;
function surf(hf, cf, str) {
  const H = new Float32Array(TS * TS),
    A = new Uint8Array(TS * TS * 4),
    M = new Uint8Array(TS * TS * 4);
  for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) H[j * TS + i] = hf(i / TS, j / TS);
  for (let j = 0; j < TS; j++)
    for (let i = 0; i < TS; i++) {
      const k = j * TS + i,
        o = k * 4,
        h = H[k];
      const dx = (H[j * TS + ((i + 1) % TS)] - H[j * TS + ((i + TS - 1) % TS)]) * str,
        dy = (H[((j + 1) % TS) * TS + i] - H[((j + TS - 1) % TS) * TS + i]) * str,
        l = 1 / hypot(dx, dy, 1);
      const c = cf(h, i / TS, j / TS);
      A[o] = clamp(c[0], 0, 255);
      A[o + 1] = clamp(c[1], 0, 255);
      A[o + 2] = clamp(c[2], 0, 255);
      A[o + 3] = 255;
      M[o] = 128 - 127 * dx * l;
      M[o + 1] = 128 - 127 * dy * l;
      M[o + 2] = clamp(h * 255, 0, 255);
      M[o + 3] = 255;
    }
  return [
    [A, 1],
    [M, 0],
  ].map(([d, s]) => {
    const t = new THREE.DataTexture(d, TS, TS);
    if (s) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  });
}
const pebble = (x, y, w, amt) => {
  x *= w;
  y *= w;
  const i = floor(x),
    j = floor(y);
  let b = 0,
    id = 0;
  for (let a = -1; a < 2; a++)
    for (let c = -1; c < 2; c++) {
      const p = (((i + a) % w) + w) % w,
        q = (((j + c) % w) + w) % w,
        r = hash(p + w * 7, q + 3);
      if (r > amt) continue;
      const R = 0.22 + 0.36 * hash(p + 5, q + w);
      const dx = x - i - a - hash(p, q + 91) * 0.9,
        dy = (y - j - c - hash(p + 33, q) * 0.9) * (1 + 0.7 * r),
        v = 1 - (dx * dx + dy * dy) / (R * R);
      if (v > b) {
        b = v;
        id = r;
      }
    }
  return [sqrt(b), id];
};
const [dirtA, dirtN] = surf(
  (x, y) => {
    const g = fbm(x * 8, y * 8, 6, 8),
      a = pebble(x, y, 22, 0.13)[0],
      b = pebble(x, y, 58, 0.34)[0];
    return g * 0.55 + max(a * 0.34, b * 0.15) + 0.05;
  },
  (h, x, y) => {
    const [a, id] = pebble(x, y, 22, 0.13),
      b = pebble(x, y, 58, 0.34)[0],
      n = fbm(x * 16, y * 16, 4, 16);
    let r = 112 + n * 46,
      g = 80 + n * 36,
      bl = 54 + n * 28;
    const m = max(a > 0.25 ? 0.75 : 0, b > 0.3 ? 0.45 : 0),
      q = 116 + id * 300;
    return [lerp(r, q + 16, m) * (0.62 + h * 0.55), lerp(g, q, m) * (0.62 + h * 0.55), lerp(bl, q - 14, m) * (0.62 + h * 0.55)];
  },
  5,
);
const [rockA, rockN] = surf(
  (x, y) => {
    const w = fbm(x * 4, y * 4, 4, 4);
    let r = 0,
      a = 0.5,
      f = 5;
    for (let i = 0; i < 5; i++) {
      r += a * (1 - abs(2 * vn(x * f + w * 3, y * f + w * 2, f) - 1));
      f *= 2;
      a *= 0.5;
    }
    return clamp(r * 0.85 + w * 0.25 - 0.12, 0, 1);
  },
  (h, x, y) => {
    const t = fbm(x * 4, y * 4, 5, 4),
      k = 0.42 + h * 0.85;
    return [(112 + t * 62) * k, (101 + t * 52) * k, (92 + t * 40) * k];
  },
  7,
);
const [grasA, grasN] = surf(
  (x, y) => fbm(x * 32, y * 32, 4, 32) * 0.6 + fbm(x * 6, y * 6, 3, 6) * 0.4,
  (h, x, y) => {
    const t = fbm(x * 5, y * 5, 4, 5);
    const k = 0.5 + h;
    return [(92 + t * 60) * k, (100 + t * 34) * k, (36 + t * 18) * k];
  },
  4,
);
const cardTex = (w, h, f) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const pineTex = cardTex(256, 128, (x) => {
  x.strokeStyle = '#5b4630';
  x.lineWidth = 4;
  x.beginPath();
  x.moveTo(0, 64);
  x.lineTo(240, 64);
  x.stroke();
  for (let i = 0; i < 1500; i++) {
    const t = rnd(),
      a = t * 236,
      s = rnd() < 0.5 ? -1 : 1,
      tw = (sin(t * 34) * 0.5 + 0.5) * 0.5 + 0.5,
      L = (8 + 44 * pow(1 - t, 0.55) * tw) * (0.5 + rnd() * 0.5),
      l = 60 + rnd() * 90;
    x.strokeStyle = `rgb(${(l * 0.8) | 0},${(l * 0.92) | 0},${(l * 0.52) | 0})`;
    x.lineWidth = 1.6 + rnd() * 1.6;
    x.beginPath();
    x.moveTo(a, 64 + s * rnd() * L * 0.4);
    x.lineTo(a + L * 0.55, 64 + s * L);
    x.stroke();
  }
});
const leafTex = cardTex(256, 256, (x) => {
  for (let i = 0; i < 230; i++) {
    const a = rnd() * 2 * PI,
      r = pow(rnd(), 0.62) * 112,
      l = 70 + rnd() * 110;
    x.save();
    x.translate(128 + cos(a) * r, 128 + sin(a) * r);
    x.rotate(rnd() * 7);
    x.fillStyle = `rgb(${(l * 0.86) | 0},${l | 0},${(l * 0.5) | 0})`;
    x.beginPath();
    x.ellipse(0, 0, 13 + rnd() * 7, 5.5 + rnd() * 3, 0, 0, 7);
    x.fill();
    x.strokeStyle = `rgba(${(l * 1.2) | 0},${(l * 1.25) | 0},${(l * 0.7) | 0},.6)`;
    x.lineWidth = 1;
    x.beginPath();
    x.moveTo(-12, 0);
    x.lineTo(12, 0);
    x.stroke();
    x.restore();
  }
});

const [barkA, barkN] = surf(
  (x, y) => {
    let r = 0, a = 0.6, f = 9;
    for (let i = 0; i < 4; i++) {
      const n = vn(x * f, y * f, f);
      r += a * (1 - abs(2 * n - 1));
      f *= 2; a *= 0.5;
    }
    return clamp(r * 0.95 - 0.12, 0, 1);
  },
  (h, x, y) => {
    const t = fbm(x * 6, y * 6, 3, 6), k = 0.3 + h * 0.95;
    return [(98 + t * 50) * k, (82 + t * 46) * k, (66 + t * 40) * k];
  },
  7,
);
const [clothA, clothN] = surf(
  (x, y) => 0.5 + 0.022 * sin(x * PI * 128) * sin(y * PI * 128) + (fbm(x * 5, y * 5, 4, 5) - 0.5) * 0.7,
  (h, x, y) => {
    const t = fbm(x * 4, y * 4, 5, 4), seam = min(abs(x * 4 - floor(x * 4) - 0.5) < 0.012 ? 0.72 : 1, 1);
    const k = (0.72 + t * 0.5) * seam * (0.94 + h * 0.12);
    return [205 * k, 198 * k, 184 * k];
  },
  3,
);
const camoTex = cardTex(512, 512, (x) => {
  x.fillStyle = '#5c5f40'; x.fillRect(0, 0, 512, 512);
  const blot = (c, n, s) => {
    x.fillStyle = c;
    for (let i = 0; i < n; i++) {
      const X = rnd() * 512, Y = rnd() * 512, a0 = rnd() * 6.28;
      for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) {
        x.beginPath();
        for (let k = 0; k <= 14; k++) {
          const a = a0 + (k / 14) * 6.283, r = s * (0.55 + 0.75 * hash(i * 31 + (k % 14), n));
          x.lineTo(X + ox + cos(a) * r * 1.5, Y + oy + sin(a) * r * 0.8);
        }
        x.fill();
      }
    }
  };
  blot('#3b4129', 46, 34); blot('#857a55', 34, 26); blot('#2a2a1f', 40, 17);
  const d = x.getImageData(0, 0, 512, 512);
  for (let i = 0; i < d.data.length; i += 4) { const k = 0.86 + rnd() * 0.24; d.data[i] *= k; d.data[i + 1] *= k; d.data[i + 2] *= k; }
  x.putImageData(d, 0, 0);
});
clothN.repeat.set(4, 4);
camoTex.wrapS = camoTex.wrapT = THREE.RepeatWrapping;
// paint marks: a round splat, and one that has run downwards
const splat = (drip) => cardTex(256, 256, (x) => {
  const g = x.createRadialGradient(118, drip ? 82 : 118, 6, 128, drip ? 92 : 128, 100);
  g.addColorStop(0, '#fff'); g.addColorStop(0.6, '#e2e2e2'); g.addColorStop(1, '#b4b4b4');
  x.fillStyle = g;
  const cy = drip ? 92 : 128, R = drip ? 44 : 56;
  x.beginPath();
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * 6.2832, r = R * (0.86 + 0.28 * vn(cos(a) * 2.4 + 9, sin(a) * 2.4 + 4) + 0.34 * pow(vn(cos(a) * 5 + 3, sin(a) * 5 + 7), 3));
    x.lineTo(128 + cos(a) * r, cy + sin(a) * r);
  }
  x.fill();
  for (let i = 0; i < 26; i++) {
    const a = rnd() * 6.283, d = R * (1.05 + rnd() * (drip ? 0.7 : 1.0)), r = 2 + rnd() * 6;
    x.beginPath(); x.ellipse(128 + cos(a) * d, cy + sin(a) * d, r * 1.5, r * 0.8, a, 0, 7); x.fill();
  }
  if (drip) for (const [dx, l, w] of [[-26, 70, 5], [-9, 118, 7], [8, 84, 5], [24, 48, 4]]) {
    x.beginPath(); x.roundRect(128 + dx - w, cy, w * 2, l, w); x.fill();
    x.beginPath(); x.arc(128 + dx, cy + l - 3, w * 1.35, 0, 7); x.fill();
  }
});
const splatTex = splat(false), dripTex = splat(true);
export { dirtA, dirtN, rockA, rockN, grasA, grasN, barkA, barkN, clothA, clothN, pineTex, leafTex, camoTex, splatTex, dripTex, cardTex };
