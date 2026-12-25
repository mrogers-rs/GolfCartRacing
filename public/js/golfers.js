/* Golfers: 15-joint bodies with a few poses, and a Verlet ragdoll once somebody runs into them. Pure data; people.js draws them.
   Joints: 0 head 1 neck 2 pelvis 3/4 shoulders 5/6 elbows 7/8 hands 9/10 hips 11/12 knees 13/14 feet (left, right). Local axes: x left, y up, z forward. */
import { clamp, lerp, sm } from './util.js';
export const NJ = 15;
export const BONES = [[1, 2, 0.19], [3, 5, 0.066], [4, 6, 0.066], [5, 7, 0.055], [6, 8, 0.055], [9, 11, 0.09], [10, 12, 0.09], [11, 13, 0.07], [12, 14, 0.07]];
const LINKS = [[0, 1], [1, 3], [1, 4], [3, 4], [3, 9], [4, 10], [3, 10], [4, 9], [9, 10], [2, 9], [2, 10], [1, 2], [0, 3], [0, 4], [3, 5], [4, 6], [5, 7], [6, 8], [9, 11], [10, 12], [11, 13], [12, 14], [0, 2], [11, 12]];
const B = new Float32Array(NJ * 3);
const S = (i, x, y, z) => { B[i * 3] = x; B[i * 3 + 1] = y; B[i * 3 + 2] = z; };
function base(crouch = 0, lean = 0) {
  const y = -crouch; S(2, 0, 0.93 + y, -lean * 0.35); S(9, 0.11, 0.91 + y, -lean * 0.35); S(10, -0.11, 0.91 + y, -lean * 0.35);
  S(1, 0, 1.44 + y - lean * 0.12, lean * 0.45); S(3, 0.21, 1.4 + y - lean * 0.12, lean * 0.42); S(4, -0.21, 1.4 + y - lean * 0.12, lean * 0.42); S(0, 0, 1.64 + y - lean * 0.16, 0.04 + lean * 0.6);
  S(11, 0.14, 0.49 - crouch * 0.4, 0.05 + crouch * 0.6); S(12, -0.14, 0.49 - crouch * 0.4, 0.05 + crouch * 0.6); S(13, 0.15, 0.06, 0); S(14, -0.15, 0.06, 0);
}
const elbow = (sh, el, ha, ox, oz) => { for (let k = 0; k < 3; k++) B[el * 3 + k] = (B[sh * 3 + k] + B[ha * 3 + k]) / 2; B[el * 3] += ox; B[el * 3 + 2] += oz; B[el * 3 + 1] -= 0.05; };
/* swing angle over a 5.2 s cycle */
export function swingAngle(t) { t %= 5.2; if (t < 2) return Math.sin(t * 5) * 0.05; if (t < 2.8) return -2.2 * sm((t - 2) / 0.8); if (t < 3.02) return lerp(-2.2, 2.4, sm((t - 2.8) / 0.22)); if (t < 4.2) return 2.4; return 2.4 * (1 - sm((t - 4.2) / 1)); }
/* writes the pose for golfer g into g.J (world space) and the club into g.C (hand end, head end) */
export function pose(g, clock) {
  const t = clock + g.ph; let cd = [0, -0.8, 0.5], k = g.kind; if (g.panic > 0) k = 'panic';
  if (k === 'swing') { base(0.05, 0.22); const a = swingAngle(t), hx = 0.6 * Math.sin(a), hy = 1.28 - 0.48 * Math.cos(a), hz = 0.16 + 0.28 * Math.max(0, Math.cos(a)); S(7, hx + 0.03, hy, hz); S(8, hx - 0.03, hy, hz); elbow(3, 5, 7, 0.05, 0); elbow(4, 6, 8, -0.05, 0); const b = a * 1.3; cd = [Math.sin(b), -Math.cos(b), 0.45 * Math.cos(b)]; }
  else if (k === 'putt') { base(0.08, 0.4); const a = Math.sin(t * 1.5) * 0.22 * (Math.sin(t * 0.4) > 0 ? 1 : 0.15); S(7, a * 0.7 + 0.02, 0.78, 0.36); S(8, a * 0.7 - 0.02, 0.76, 0.36); elbow(3, 5, 7, 0.1, 0); elbow(4, 6, 8, -0.1, 0); cd = [a, -1, 0.18]; }
  else if (k === 'walk') { base(); const a = Math.sin(t * 5.5), b = Math.cos(t * 5.5); S(13, 0.1, 0.06 + Math.max(0, b) * 0.12, a * 0.32); S(14, -0.1, 0.06 + Math.max(0, -b) * 0.12, -a * 0.32); S(11, 0.12, 0.5, 0.08 + a * 0.17); S(12, -0.12, 0.5, 0.08 - a * 0.17); S(7, 0.27, 0.92, -a * 0.25); S(8, -0.27, 0.92, a * 0.25); elbow(3, 5, 7, 0.03, -0.05); elbow(4, 6, 8, -0.03, -0.05); }
  else if (k === 'panic') { base(0.06); const a = Math.sin(t * 17) * 0.12; S(7, 0.36 + a, 1.86, 0.1); S(8, -0.36 + a, 1.86, 0.1); elbow(3, 5, 7, 0.12, 0); elbow(4, 6, 8, -0.12, 0); cd = [0.3, 0.9, 0]; }
  else if (k === 'cheer') { base(); const a = Math.abs(Math.sin(t * 4 + g.ph)), u = g.ph % 1 > 0.5; for (let i = 0; i < 13; i++) B[i * 3 + 1] += u ? a * 0.16 : 0; if (u) { S(7, 0.32, 1.75 + a * 0.2, 0.12); S(8, -0.32, 1.75 + a * 0.2, 0.12); } else { S(7, 0.04 + a * 0.12, 1.3, 0.34); S(8, -0.04 - a * 0.12, 1.3, 0.34); } elbow(3, 5, 7, 0.1, 0); elbow(4, 6, 8, -0.1, 0); }
  else { base(); const a = Math.sin(t * 0.9) * 0.03; S(7, 0.2, 1.02, 0.24 + a); S(8, -0.28, 0.9, 0.05); elbow(3, 5, 7, 0.1, 0); elbow(4, 6, 8, -0.04, 0); }
  const s = Math.sin(g.h), c = Math.cos(g.h), J = g.J; for (let i = 0; i < NJ; i++) { const x = B[i * 3] * g.sc, y = B[i * 3 + 1] * g.sc, z = B[i * 3 + 2] * g.sc; J[i * 3] = g.x + x * c + z * s; J[i * 3 + 1] = g.y + y; J[i * 3 + 2] = g.z - x * s + z * c; }
  if (g.club) { const l = Math.hypot(...cd) || 1, q = 0.92 / l; const hx = J[24], hy = J[25], hz = J[26]; g.C[0] = hx; g.C[1] = hy; g.C[2] = hz; g.C[3] = hx + (cd[0] * c + cd[2] * s) * q; g.C[4] = hy + cd[1] * q; g.C[5] = hz + (-cd[0] * s + cd[2] * c) * q; }
}
const KINDS = ['swing', 'putt', 'walk', 'chat', 'swing', 'walk'];
export function makeGolfers(T, R) {
  const out = [], L = T.L, RW = T.RW, add = (x, z, h, kind, o) => { const y = T.H(x, z), g = Object.assign({ x, z, y, h, kind, ph: R() * 20, sc: R.range(0.96, 1.12), panic: 0, down: 0, J: new Float32Array(NJ * 3), V: new Float32Array(NJ * 3), C: new Float32Array(6), rest: null, club: kind === 'swing' || kind === 'putt', bag: kind !== 'cheer', props: [], look: R() * 1e6 | 0, bx: 0, bz: 0, bh: R() * 6 }, o); const s = Math.sin(h), c = Math.cos(h), ox = kind === 'walk' ? 0 : -0.95, oz = kind === 'walk' ? -0.3 : -0.35; g.bx = ox; g.bz = oz; pose(g, 0); out.push(g); return g; };
  const bad = s => T.gapAt(s) || T.bridgeAt(s) || T.leaps.some(l => Math.abs(l.s - s) < 60) || T.kicks.some(l => s > l.s - 30 && s < l.s + 12);
  for (let k = 0, t = 0; k < L.folk && t < 400; t++) {
    const s = R.range(90, T.len - 40), side = R.sign(), on = R() < 0.45 + L.id * 0.008; if (bad(s) || out.some(g => Math.abs(g.s - s) < 28)) continue;
    const kind = R.pick(KINDS), d = side * (on ? R.range(0.45, 0.95) * RW : RW + R.range(0.6, 5)), [x, z, p] = T.at(s, d); if (T.waterAt(x, z) != null || T.fld(T.F.bunk, x, z) < 1) continue;
    if (kind === 'walk') add(x, z, p.h + (side > 0 ? -1 : 1) * Math.PI / 2, 'walk', { s, d, dir: -side, lim: RW + 3 });
    else { add(x, z, p.h + R.range(-0.5, 0.5) + (side > 0 ? -1 : 1) * Math.PI / 2, kind, { s, d }); if (R() < 0.35) { const [x2, z2] = T.at(s + 2.4, d + side * 0.8); add(x2, z2, p.h + Math.PI + R.range(-0.4, 0.4), 'chat', { s, d: d + side * 0.8 }); } }
    k++;
  }
  for (const g of T.greens) if (T.rdist(g.x, g.z) < 60) { add(g.px + R.range(1.5, 3), g.pz + R.range(-2, 2), R() * 6, 'putt', { s: -999, d: 99 }); if (R() < 0.6) add(g.px - 1.2, g.pz + 0.6, R() * 6, 'chat', { s: -999, d: 99 }); }
  const fin = T.loop ? 0 : T.len; for (let k = 0; k < 16; k++) { const side = k % 2 ? 1 : -1, [x, z, p] = T.at(fin - 9 + (k >> 1) * 2.2 + R() * 0.5, side * (RW + 2.2 + R() * 1.6)); if (T.waterAt(x, z) != null) continue; add(x, z, p.h - side * Math.PI / 2, 'cheer', { s: -999, d: 99, bag: false }); }
  return out;
}
export function knock(g, vx, vz, R) {
  g.down = 0.001; g.settled = 0; const J = g.J, V = g.V, sp = Math.hypot(vx, vz), up = 3.2 + sp * 0.16, sx = (R() - 0.5) * 5, sz = (R() - 0.5) * 5;
  g.rest = LINKS.map(([a, b]) => Math.hypot(J[a * 3] - J[b * 3], J[a * 3 + 1] - J[b * 3 + 1], J[a * 3 + 2] - J[b * 3 + 2]));
  for (let i = 0; i < NJ; i++) { const hh = (J[i * 3 + 1] - g.y); V[i * 3] = vx * (1.02 - 0.3 * hh / 1.7) + sx * hh + (R() - 0.5) * 3; V[i * 3 + 1] = up + (R() - 0.5) * 3; V[i * 3 + 2] = vz * (1.02 - 0.3 * hh / 1.7) + sz * hh + (R() - 0.5) * 3; }
  const P = (type, x, y, z, q, n) => { for (let k = 0; k < (n || 1); k++) g.props.push({ type, x, y, z, vx: vx * q + (R() - 0.5) * 7, vy: up * (0.8 + R() * 0.8), vz: vz * q + (R() - 0.5) * 7, rx: R() * 6, ry: R() * 6, rz: R() * 6, wx: (R() - 0.5) * 18, wy: (R() - 0.5) * 12, wz: (R() - 0.5) * 18 }); };
  P('hat', J[0], J[1] + 0.15, J[2], 0.6); const s = Math.sin(g.h), c = Math.cos(g.h);
  if (g.bag) { const bx = g.x + g.bx * c + g.bz * s, bz = g.z - g.bx * s + g.bz * c; P('bag', bx, g.y + 0.6, bz, 0.7); P('club', bx, g.y + 1, bz, 0.8, 4); P('ball', bx, g.y + 0.7, bz, 0.9, 6); }
  if (g.club) P('club', J[24], J[25], J[26], 0.9); g.club = false;
}
export function stepGolfer(g, dt, T, clock, near) {
  if (!g.down) {
    if (g.panic > 0) g.panic -= dt;
    else if (g.kind === 'walk' && near < 160) { g.d += g.dir * 1.25 * dt; if (Math.abs(g.d) > g.lim) { g.d = Math.sign(g.d) * g.lim; g.dir = -Math.sign(g.d); } const [x, z, p] = T.at(g.s, g.d); g.x = x; g.z = z; g.y = T.H(x, z); g.h = p.h + g.dir * Math.PI / 2; }
    if (near < 160) pose(g, clock); return;
  }
  g.down += dt; if (g.down > 9 && near > 70) { g.down = 0; g.props.length = 0; g.club = g.kind === 'swing' || g.kind === 'putt'; g.panic = 0; return; }
  if (g.settled > 1.2 || near > 160) return;
  const J = g.J, V = g.V, h = Math.min(dt, 1 / 50); let mv = 0; if (!g.O) g.O = new Float32Array(NJ * 3); const O = g.O;
  for (let i = 0; i < NJ; i++) { const a = i * 3; V[a + 1] -= 20 * h; for (let k = 0; k < 3; k++) { O[a + k] = J[a + k]; J[a + k] += V[a + k] * h; } }
  for (let it = 0; it < 4; it++) {
    LINKS.forEach(([a, b], q) => { const i = a * 3, j = b * 3, dx = J[j] - J[i], dy = J[j + 1] - J[i + 1], dz = J[j + 2] - J[i + 2], l = Math.hypot(dx, dy, dz) || 1e-4; let r = g.rest[q]; if (q >= 22 && l > r * 0.55 && l < r * 1.25) return; if (q >= 22) r = clamp(l, r * 0.55, r * 1.25); const f = (l - r) / l * 0.5; J[i] += dx * f; J[i + 1] += dy * f; J[i + 2] += dz * f; J[j] -= dx * f; J[j + 1] -= dy * f; J[j + 2] -= dz * f; });
    for (let i = 0; i < NJ; i++) { const a = i * 3, r = i === 0 ? 0.16 : i < 5 || i === 9 || i === 10 ? 0.14 : 0.07, y = T.H(J[a], J[a + 2]) + r; if (J[a + 1] < y) { J[a + 1] = y; J[a] = lerp(J[a], O[a], 0.12); J[a + 2] = lerp(J[a + 2], O[a + 2], 0.12); } }
  }
  for (let i = 0; i < NJ * 3; i++) { V[i] = clamp((J[i] - O[i]) / h, -40, 40) * (1 - 0.35 * h); mv = Math.max(mv, Math.abs(V[i])); }
  g.settled = mv < 0.8 && g.down > 1 ? (g.settled || 0) + dt : 0;
  for (const p of g.props) {
    if (p.done) continue; p.vy -= 20 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt; const r = p.type === 'bag' ? 0.18 : 0.05, y = T.H(p.x, p.z) + r;
    if (p.y < y) { p.y = y; const b = p.type === 'ball' ? 0.55 : 0.25, f = p.type === 'ball' ? 0.92 : 0.6; p.vy = Math.abs(p.vy) * b; p.vx *= f; p.vz *= f; p.wx *= 0.5; p.wy *= 0.6; p.wz *= 0.5; if (Math.abs(p.vy) < 0.7 && Math.hypot(p.vx, p.vz) < 0.6) { p.done = 1; if (p.type === 'club' || p.type === 'bag') { p.rx = Math.PI / 2; p.rz = 0; } if (p.type === 'hat') { p.rx = p.rz = 0; } } }
  }
}
