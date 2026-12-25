export const DEG = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sm = t => t * t * (3 - 2 * t);
export const step = (a, b, v) => sm(clamp((v - a) / (b - a), 0, 1));
export const wrapPi = a => Math.atan2(Math.sin(a), Math.cos(a));
export const ord = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');
export function rng(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.pick = a2 => a2[Math.floor(r() * a2.length)];
  r.sign = () => (r() < 0.5 ? -1 : 1);
  return r;
}
/* smooth value noise in 2D, about -1..1 */
const h2 = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
export function noise2(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return lerp(lerp(h2(xi, yi, s), h2(xi + 1, yi, s), u), lerp(h2(xi, yi + 1, s), h2(xi + 1, yi + 1, s), u), v);
}
export const fbm = (x, y, s = 0) => noise2(x, y, s) * 0.6 + noise2(x * 2.1 + 5.2, y * 2.1 + 1.3, s + 1) * 0.28 + noise2(x * 4.3 + 2.7, y * 4.3 + 9.1, s + 2) * 0.12;
