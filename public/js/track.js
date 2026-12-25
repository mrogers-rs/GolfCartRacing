/* Builds a course: the route (sampled every metre), the golf holes laid out around it, and the terrain.
   No rendering in here, so tools/check-courses.mjs can build and race every course in Node.
   Route space is (s, d): metres along the path, and sideways offset (positive = left of travel). */
import { clamp, lerp, sm, step, rng, noise2, fbm, wrapPi } from './util.js';
import { THEMES } from './courses.js';

const FAR = 99;

/* ---------- route ---------- */
function resample(P, loop, gap = 1) {
  const out = [], n = P.length, m = loop ? n : n - 1; let total = 0; const seg = [];
  for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push(l); total += l; }
  const cnt = Math.round(total / gap), st = total / cnt; let i = 0, acc = 0;
  for (let k = 0; k < cnt + (loop ? 0 : 1); k++) {
    const t = k * st; while (i < m - 1 && acc + seg[i] < t) acc += seg[i++];
    const a = P[i], b = P[(i + 1) % n], u = clamp((t - acc) / (seg[i] || 1), 0, 1); out.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u)]);
  }
  return out;
}
function spline(pts, loop) {
  const n = pts.length, out = [], g = i => pts[loop ? (i + n) % n : clamp(i, 0, n - 1)];
  for (let i = 0; i < (loop ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    for (let k = 0; k < 30; k++) {
      const t = k / 30, t2 = t * t, t3 = t2 * t, q = j => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3);
      out.push([q(0) * 10, q(1) * 10]);
    }
  }
  if (!loop) out.push([pts[n - 1][0] * 10, pts[n - 1][1] * 10]);
  return out;
}
function curvature(P, loop) {
  const n = P.length, K = new Float32Array(n), g = i => P[loop ? (i + n) % n : clamp(i, 0, n - 1)];
  for (let i = 0; i < n; i++) {
    const a = g(i - 3), b = g(i), c = g(i + 3), h1 = Math.atan2(b[0] - a[0], b[1] - a[1]), h2 = Math.atan2(c[0] - b[0], c[1] - b[1]);
    K[i] = (a === b || b === c) ? 0 : wrapPi(h2 - h1) / 3;
  }
  return K;
}
function buildRoute(L) {
  let P = resample(spline(L.pts.map(p => [p[0] * L.size, p[1] * L.size]), L.loop), L.loop);
  if (L.twist) { // chicanes: push the line from side to side
    const n = P.length, w = Math.max(3, Math.round(n / 105)), ph = L.seed % 7;
    P = P.map((p, i) => {
      const a = P[L.loop ? (i - 4 + n) % n : Math.max(0, i - 4)], b = P[L.loop ? (i + 4) % n : Math.min(n - 1, i + 4)], h = Math.atan2(b[0] - a[0], b[1] - a[1]), u = i / n;
      const e = step(0, 90, i) * step(0, 90, n - i), o = e * L.twist * Math.sin(2 * Math.PI * w * u + ph) * (0.55 + 0.45 * Math.sin(2 * Math.PI * 3 * u + ph * 2));
      return [p[0] + Math.cos(h) * o, p[1] - Math.sin(h) * o];
    });
  }
  for (let it = 0; it < 60; it++) { // relax until no bend is tighter than about 15 m
    const K = curvature(P, L.loop); let m = 0; for (const k of K) m = Math.max(m, Math.abs(k));
    if (m < 1 / 15 && it > 0) break;
    const n = P.length, R = 5, Q = P.map((p, i) => { if (!L.loop && (i < R || i >= n - R)) return p; let x = 0, z = 0; for (let k = -R; k <= R; k++) { const q = P[(i + k + n) % n]; x += q[0]; z += q[1]; } return [x / (2 * R + 1), z / (2 * R + 1)]; });
    P = resample(Q, L.loop);
  }
  if (L.loop) { // start on the straightest stretch
    const K = curvature(P, true), n = P.length; let best = 1e9, bi = 0;
    for (let i = 0; i < n; i += 4) { let v = 0; for (let k = -50; k < 70; k++) v += Math.abs(K[(i + k + n) % n]); if (v < best - 1e-6) { best = v; bi = i; } }
    P = P.slice(bi).concat(P.slice(0, bi));
  }
  return P;
}

/* ---------- distance fields ---------- */
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const blobD = (B, x, z, k) => { let d = 1e9; for (const [bx, bz, r] of B) { const v = Math.hypot(x - bx, z - bz) - r; d = d > 1e8 ? v : smin(d, v, k); } return d; };

export function buildTrack(L) {
  const T = THEMES[L.theme], R = rng(L.seed), RW = L.w, loop = L.loop;
  const P = buildRoute(L), n = P.length, PRE = loop ? 0 : 70, POST = loop ? 0 : 150, N = loop ? n : n + PRE + POST, len = loop ? n : n - 1;
  const X = new Float32Array(N), Z = new Float32Array(N), TH = new Float32Array(N), K = new Float32Array(N), Y = new Float32Array(N), GP = new Uint8Array(N);
  if (loop) P.forEach((p, i) => { X[i] = p[0]; Z[i] = p[1]; });
  else {
    const h0 = [P[1][0] - P[0][0], P[1][1] - P[0][1]], h1 = [P[n - 1][0] - P[n - 3][0], P[n - 1][1] - P[n - 3][1]], l1 = Math.hypot(...h1);
    for (let i = 0; i < N; i++) { const k = i - PRE; if (k < 0) { X[i] = P[0][0] + h0[0] * k; Z[i] = P[0][1] + h0[1] * k; } else if (k < n) { X[i] = P[k][0]; Z[i] = P[k][1]; } else { X[i] = P[n - 1][0] + h1[0] / l1 * (k - n + 1); Z[i] = P[n - 1][1] + h1[1] / l1 * (k - n + 1); } }
  }
  const wi = i => loop ? ((i % n) + n) % n : clamp(i, 0, N - 1);
  let last = 0;
  for (let i = 0; i < N; i++) { const a = wi(i - 1), b = wi(i + 1), h = Math.atan2(X[b] - X[a], Z[b] - Z[a]); last = i ? last + wrapPi(h - last) : h; TH[i] = last; }
  for (let i = 0; i < N; i++) K[i] = wrapPi(TH[wi(i + 2)] - TH[wi(i - 2)]) / 4;

  /* natural terrain */
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < N; i++) { x0 = Math.min(x0, X[i]); x1 = Math.max(x1, X[i]); z0 = Math.min(z0, Z[i]); z1 = Math.max(z1, Z[i]); }
  const a0 = P[0], a1 = P[n - 1], dl = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]) || 1, ux = (a1[0] - a0[0]) / dl, uz = (a1[1] - a0[1]) / dl;
  const ox = R.range(-50, 50), oz = R.range(-50, 50), sc = L.scale; let lift = 0;
  const h0 = (x, z) => {
    let h = lift + L.hills * 1.5 * fbm(x / sc + ox, z / sc + oz, L.seed);
    if (!loop) h += L.fall * (1 - clamp(((x - a0[0]) * ux + (z - a0[1]) * uz) / dl, -0.15, 1.15));
    return h;
  };
  let mn = 1e9; for (let i = 0; i < N; i += 5) mn = Math.min(mn, h0(X[i], Z[i])); lift = (T.sea ? 6 : 4) - mn;
  for (let i = 0; i < N; i++) Y[i] = h0(X[i], Z[i]);
  for (let pass = 0; pass < 3; pass++) { const q = Y.slice(); for (let i = 0; i < N; i++) { let v = 0; for (let k = -9; k <= 9; k++) v += q[wi(i + k)]; Y[i] = v / 19; } }

  /* features: greedy picks of the straightest free stretches, seeded so a course is the same every time */
  const used = [], straight = (s, a, b) => { let m = 0; for (let k = a; k <= b; k += 3) m = Math.max(m, Math.abs(K[wi(Math.round(s + k) + PRE)])); return m; };
  const free = (s, gap) => s > 75 && s < len - (loop ? 75 : 60) && used.every(u => Math.abs(u[0] - s) > gap + u[1]);
  const pick = (gap, a, b, mine) => { let bs = null, bv = 1e9; for (let t = 0; t < 90; t++) { const s = R.range(75, len - 60); if (!free(s, gap)) continue; const v = straight(s, a, b) + R() * 0.006; if (v < bv) { bv = v; bs = s; } } if (bs != null) used.push([Math.round(bs), mine]); return bs == null ? null : Math.round(bs); };
  const kicks = [], leaps = [], bridges = [], creeks = [], gaps = [], pads = [], items = [];
  const lift1 = (s, fn, a, b) => { for (let k = a; k <= b; k++) { const i = PRE + s + k; if (!loop && (i < 0 || i >= N)) continue; Y[wi(i)] += fn(k); } };
  for (let k = 0; k < L.leaps; k++) {
    const s = pick(60, -45, 55, 35); if (s == null) continue; const g = 13, up = 18, h = 2.1;
    { // a ramp on a steep downhill would point at the water: level the run-up, and ease the far bank back down to the hill
      const y0 = Y[wi(PRE + s - 50)], e = y0 - 50 * 0.12 - Y[wi(PRE + s - 1)];
      if (e > 0) { lift1(s, u => Math.max(0, y0 + (u + 50) * -0.12 - Y[wi(PRE + s + u)]), -50, -1); lift1(s, () => e * 0.85, 0, g - 1); lift1(s, u => e * 0.85 * (1 - sm((u - g) / 75)), g, g + 75); }
    }
    { const e = Math.max(0, Y[wi(PRE + s + g)] - Y[wi(PRE + s - 1)] + 0.4); lift1(s, u => -e * (1 - sm((u - g) / 60)), g, g + 60); } // never land uphill of the lip
    lift1(s, u => h * Math.pow((u + up) / up, 1.7), -up, -1);
    const lip = Y[wi(PRE + s - 1)]; leaps.push({ s, g, h, up, lip }); creeks.push({ s: s + g / 2, w: g / 2 - 0.5, y: lip - h, reach: 60 }); gaps.push({ a: s, b: s + g, kind: 2, lip, after: s + g + 14 });
    for (let i = s; i < s + g; i++) GP[wi(i + PRE)] = 2;
  }
  for (let k = 0; k < L.bridges; k++) {
    const s = pick(62, -26, 26, 30); if (s == null) continue; const hw = R.range(13, 19) | 0;
    const ya = Y[wi(PRE + s - hw)], yb = Y[wi(PRE + s + hw)];
    for (let u = -hw; u <= hw; u++) { const i = wi(PRE + s + u), t = (u + hw) / (2 * hw); Y[i] = lerp(ya, yb, t) + 1.5 * Math.sin(Math.PI * t) ** 2; GP[i] = 1; }
    bridges.push({ s, a: s - hw, b: s + hw }); creeks.push({ s, w: hw - 3, y: Math.min(ya, yb), reach: 70 });
  }
  for (let k = 0; k < L.kicks; k++) { const s = pick(42, -30, 45, 22); if (s == null) continue; const h = R.range(2.2, 3.2), up = 17; lift1(s, u => u <= 0 ? h * Math.pow((u + up) / up, 1.6) : h * Math.pow(1 - u / 5, 2), -up, 4); kicks.push({ s, h, up }); }
  for (let k = 0; k < L.crests; k++) { const s = pick(45, -30, 40, 26); if (s == null) continue; const h = R.range(3, 4.6), up = 28, dn = 34; lift1(s, u => u <= 0 ? h * Math.pow((u + up) / up, 1.6) : h * (1 - u / dn) ** 2, -up, dn); }
  for (const l of leaps) pads.push({ s: l.s - 46, d: 0 });
  for (let k = 0; k < L.pads; k++) { const s = pick(16, -5, 45, 8); if (s != null) pads.push({ s, d: R.pick([-1, 0, 1]) * RW * 0.45 }); }
  for (let k = 0; k < L.items; k++) { const s = pick(12, -5, 15, 6); if (s != null) for (const d of [-0.55, 0, 0.55]) items.push({ s, d: d * RW }); }

  /* nearest route sample for every terrain cell */
  const M = loop ? 150 : 130, C = 2, gx = Math.floor(x0 - M), gz = Math.floor(z0 - M), GW = Math.ceil((x1 - x0 + 2 * M) / C) + 1, GH = Math.ceil((z1 - z0 + 2 * M) / C) + 1, NN = GW * GH;
  const nd = new Float32Array(NN).fill(1e9), ni = new Int32Array(NN).fill(-1), rc = 23;
  for (let i = 0; i < N; i++) {
    const px = X[i], pz = Z[i], cx = Math.round((px - gx) / C), cz = Math.round((pz - gz) / C);
    for (let a = Math.max(0, cz - rc); a <= Math.min(GH - 1, cz + rc); a++) { const dz = gz + a * C - pz, row = a * GW; for (let b = Math.max(0, cx - rc); b <= Math.min(GW - 1, cx + rc); b++) { const dx = gx + b * C - px, d2 = dx * dx + dz * dz, k = row + b; if (d2 < nd[k]) { nd[k] = d2; ni[k] = i; } } }
  }
  const CC = 12, CW = Math.ceil(GW * C / CC) + 1, CH = Math.ceil(GH * C / CC) + 1, cd = new Float32Array(CW * CH).fill(1e9);
  for (let a = 0; a < CH; a++) for (let b = 0; b < CW; b++) { let m = 1e12; const x = gx + b * CC, z = gz + a * CC; for (let i = 0; i < N; i += 6) { const d = (x - X[i]) ** 2 + (z - Z[i]) ** 2; if (d < m) m = d; } cd[a * CW + b] = Math.sqrt(m); }
  const cdist = (x, z) => { const u = clamp((x - gx) / CC, 0, CW - 1.001), v = clamp((z - gz) / CC, 0, CH - 1.001), b = u | 0, a = v | 0, fu = u - b, fv = v - a, k = a * CW + b; return lerp(lerp(cd[k], cd[k + 1], fu), lerp(cd[k + CW], cd[k + CW + 1], fu), fv); };
  const cell = (x, z) => clamp(Math.round((z - gz) / C), 0, GH - 1) * GW + clamp(Math.round((x - gx) / C), 0, GW - 1);
  const rdist = (x, z) => { const k = cell(x, z); return ni[k] < 0 ? Math.max(46, cdist(x, z)) : Math.sqrt(nd[k]); };
  const inside = (x, z, m) => x > gx + m && z > gz + m && x < gx + (GW - 1) * C - m && z < gz + (GH - 1) * C - m;

  /* one-metre distance fields: negative inside. The renderer draws crisp edges from these and the physics reads them. */
  const MW = (GW - 1) * C + 1, MH = (GH - 1) * C + 1, mk = () => new Float32Array(MW * MH).fill(FAR);
  const F = { fair: mk(), green: mk(), bunk: mk(), water: mk(), tee: mk(), road: mk() }, wid = new Int16Array(MW * MH).fill(-1);
  const stamp = (f, B, k, m, id) => {
    let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (const [x, z, r] of B) { bx0 = Math.min(bx0, x - r); bx1 = Math.max(bx1, x + r); bz0 = Math.min(bz0, z - r); bz1 = Math.max(bz1, z + r); }
    for (let a = Math.max(0, Math.floor(bz0 - m - gz)); a <= Math.min(MH - 1, bz1 + m - gz); a++) for (let b = Math.max(0, Math.floor(bx0 - m - gx)); b <= Math.min(MW - 1, bx1 + m - gx); b++) {
      const d = blobD(B, gx + b, gz + a, k); if (d > m) continue; const q = a * MW + b;
      if (id != null) { if (d < f[q]) { f[q] = d; wid[q] = id; } } else f[q] = Math.min(f[q], d);
    }
  };
  const chain = (f, B, m, id) => { for (let i = 0; i < B.length - 1; i++) { const a = B[i], b = B[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]), c = Math.max(1, Math.ceil(l / 2.5)), S = []; for (let k = 0; k <= c; k++) S.push([lerp(a[0], b[0], k / c), lerp(a[1], b[1], k / c), lerp(a[2], b[2], k / c)]); stamp(f, S, 0.5, m, id); } };
  const fld = (f, x, z) => { const u = x - gx, v = z - gz; if (u < 0 || v < 0 || u >= MW - 1 || v >= MH - 1) return FAR; const b = u | 0, a = v | 0, fu = u - b, fv = v - a, k = a * MW + b; return (f[k] * (1 - fu) + f[k + 1] * fu) * (1 - fv) + (f[k + MW] * (1 - fu) + f[k + MW + 1] * fu) * fv; };
  for (let i = 0; i < N; i++) { const px = X[i], pz = Z[i], cx = Math.round(px - gx), cz = Math.round(pz - gz); for (let a = Math.max(0, cz - 15); a <= Math.min(MH - 1, cz + 15); a++) for (let b = Math.max(0, cx - 15); b <= Math.min(MW - 1, cx + 15); b++) { const d = Math.hypot(gx + b - px, gz + a - pz), q = a * MW + b; if (d < F.road[q]) F.road[q] = d; } }

  const at = (s, d) => { const p = smp(s); return [p.x + Math.cos(p.h) * d, p.z - Math.sin(p.h) * d, p]; };
  function smp(s) {
    const u = s + PRE; let i = Math.floor(u), t = u - i; if (loop) i = wi(i); else if (i < 0) { i = 0; t = 0; } else if (i >= N - 1) { i = N - 2; t = 1; }
    const j = wi(i + 1); let dh = wrapPi(TH[j] - TH[i]); return { x: lerp(X[i], X[j], t), z: lerp(Z[i], Z[j], t), y: lerp(Y[i], Y[j], t), h: TH[i] + dh * t, i };
  }

  /* clubhouse by the start line */
  const flats = [], houses = []; let club = null;
  for (let t = 0, bv = -1; t < 40; t++) { const s = R.range(5, 90), side = R.sign(), off = side * (RW + R.range(24, 34)), [x, z, p] = at(s, off), rd = rdist(x, z); if (rd < RW + 22 || !inside(x, z, 40)) continue; const v = rd - Math.abs(s - 25) * 0.2; if (v > bv) { bv = v; club = { x, z, h: p.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2), s, side }; } }
  if (!club) { const [x, z, p] = at(30, RW + 24); club = { x, z, h: p.h - Math.PI / 2, s: 30, side: 1 }; }
  flats.push({ x: club.x, z: club.z, r: 19, m: 10 });
  const nearClub = (x, z, r) => Math.hypot(x - club.x, z - club.z) < 21 + r;

  /* water: creeks under bridges and leaps, then ponds */
  const waters = [];
  for (const c of creeks) {
    const id = waters.length, B = [], ph = R.range(0, 6);
    for (const dir of [-1, 1]) {
      const S = []; for (let d = 0; d <= c.reach; d += 7) {
        const [x, z] = at(c.s + Math.sin(d / 17 + ph) * Math.min(1, d / 25) * 7 - Math.sin(ph) * 0, dir * d), k = cell(x, z); const j = ni[k];
        if (d > RW + 4 && j >= 0) { let ds = Math.abs(j - PRE - c.s); if (loop) ds = Math.min(ds, n - ds); if (ds > c.w + 12 && Math.sqrt(nd[k]) < RW + 12) break; }
        if (nearClub(x, z, 8) || !inside(x, z, 20)) break;
        S.push([x, z, c.w * (d < 14 ? 1 : 0.8 + 0.35 * noise2(d / 15, ph, 3))]);
      }
      if (S.length > 1) B.push(S);
    }
    waters.push({ level: c.y - 2.4, creek: 1 }); B.forEach(S => chain(F.water, S, 26, id));
  }
  for (let k = 0, t = 0; k < L.ponds && t < 80; t++) {
    const s = R.range(20, len - 20), side = R.sign(), r = R.range(11, 20), [x, z] = at(s, side * (RW + r + R.range(6, 18)));
    if (rdist(x, z) < RW + r + 5 || nearClub(x, z, r + 6) || !inside(x, z, r + 30) || fld(F.water, x, z) < r + 14) continue;
    const B = [[x, z, r * 0.8]]; for (let q = 0; q < 5; q++) { const a = R() * 6.28, bx = x + Math.cos(a) * r * 0.7, bz = z + Math.sin(a) * r * 0.7, br = r * R.range(0.35, 0.55); if (rdist(bx, bz) > RW + br + 5) B.push([bx, bz, br]); }
    let lv = 1e9; for (let a = 0; a < 6.28; a += 0.5) lv = Math.min(lv, h0(x + Math.cos(a) * r * 1.2, z + Math.sin(a) * r * 1.2)); const kk = cell(x, z); if (ni[kk] >= 0) lv = Math.min(lv, Y[ni[kk]] - 0.8);
    stamp(F.water, B, 9, 26, waters.length); waters.push({ level: lv - 0.5 }); k++;
  }

  /* golf holes: fairways weave across the route, with a tee at one end and a green at the other */
  const greens = [], tees = [], holes = Math.max(3, Math.round(len / 185));
  const bunkerAt = (x, z, r) => { if (rdist(x, z) < RW + r * 0.8 || fld(F.water, x, z) < r + 3 || nearClub(x, z, r) || !inside(x, z, 12)) return false; const B = [[x, z, r * 0.75]]; for (let q = 0; q < 3; q++) { const a = R() * 6.28; B.push([x + Math.cos(a) * r * 0.75, z + Math.sin(a) * r * 0.75, r * R.range(0.4, 0.65)]); } stamp(F.bunk, B, 2.5, 8); return true; };
  const greenAt = (x, z, r, a) => {
    if (!inside(x, z, r + 15) || fld(F.water, x, z) < r + 3 || nearClub(x, z, r) || greens.some(g => Math.hypot(g.x - x, g.z - z) < 40)) return false;
    const c = Math.cos(a), s = Math.sin(a); stamp(F.green, [[x, z, r * 0.8], [x + c * r * 0.5, z + s * r * 0.5, r * 0.62], [x - c * r * 0.5, z - s * r * 0.5, r * 0.6]], 6, 14); stamp(F.fair, [[x, z, r + 4]], 1, 14);
    greens.push({ x, z, r, px: x + c * r * R.range(-0.5, 0.5), pz: z + s * r * R.range(-0.5, 0.5), n: greens.length + 1 }); flats.push({ x, z, r: r + 1, m: 9 });
    const nb = 2 + (R() < 0.5 ? 1 : 0) + (L.bunk ? 2 : 0); for (let q = 0; q < nb; q++) { const b = a + 1.5 + q * 6.28 / nb + R.range(-0.4, 0.4), br = R.range(2.8, 4.4); bunkerAt(x + Math.cos(b) * (r + br + 2.5), z + Math.sin(b) * (r + br + 2.5), br); }
    return true;
  };
  for (let k = 0; k < holes; k++) {
    const seg = len / holes, s0 = (k + 0.12) * seg, s1 = (k + 0.86) * seg, side = R.sign(), S = [], amp = R.range(12, 20);
    for (let q = 0; q <= 16; q++) { const t = q / 16, [x, z] = at(lerp(s0, s1, t), side * amp * Math.cos(Math.PI * t)); S.push([x, z, 11 + 2.5 * noise2(q / 4, k, 7)]); }
    chain(F.fair, S, 16);
    const gr = R.range(8.5, 11.5); for (let t = 0; t < 10; t++) { const sd = t < 5 ? -side : side, [x, z, p] = at(s1 + R.range(-14, 14), sd * (RW + gr + R.range(3.5, 14))); if (rdist(x, z) > RW + gr + 2.5 && greenAt(x, z, gr, p.h + R.range(-0.6, 0.6))) break; }
    const [tx, tz, tp] = at(s0 - 4, side * (RW + 9)); if (rdist(tx, tz) > RW + 5 && fld(F.water, tx, tz) > 6 && !nearClub(tx, tz, 4)) { const f0 = Math.sin(tp.h), f1 = Math.cos(tp.h); chain(F.tee, [[tx, tz, 3.2], [tx + f0 * 7, tz + f1 * 7, 3.2]], 10); tees.push({ x: tx, z: tz, h: tp.h }); flats.push({ x: tx + f0 * 3.5, z: tz + f1 * 3.5, r: 6, m: 5 }); }
  }
  for (let t = 0, k = 0; t < 70 && k < 7; t++) { // holes away from the route, so the course reads as a whole
    let x = R.range(gx + 40, gx + GW * C - 40), z = R.range(gz + 40, gz + GH * C - 40), a = R() * 6.28; const S = [], ln = R.range(90, 170), bend = R.range(-0.09, 0.09); let ok = 1;
    for (let d = 0; d < ln; d += 10) { if (!inside(x, z, 25) || rdist(x, z) < 27 || fld(F.fair, x, z) < 15 || fld(F.water, x, z) < 14 || nearClub(x, z, 14)) { ok = 0; break; } S.push([x, z, 10 + 2 * noise2(d / 40, t, 9)]); x += Math.sin(a) * 10; z += Math.cos(a) * 10; a += bend; }
    if (!ok || !greenAt(x, z, R.range(8, 11), a)) continue; chain(F.fair, S, 16); k++; const e = S[(S.length / 2) | 0]; bunkerAt(e[0] + 13, e[1], 4); const t0 = S[0], th = Math.atan2(S[1][0] - t0[0], S[1][1] - t0[1]); chain(F.tee, [[t0[0], t0[1], 3], [t0[0] + Math.sin(th) * 7, t0[1] + Math.cos(th) * 7, 3]], 10); tees.push({ x: t0[0], z: t0[1], h: th });
  }
  for (let i = PRE + 20; i < PRE + n - 20; i += 6) { // bunkers guard the inside of the bends
    if (Math.abs(K[i]) < 1 / 55 || Math.abs(K[i]) < Math.abs(K[wi(i - 6)]) || Math.abs(K[i]) < Math.abs(K[wi(i + 6)])) continue;
    const r = R.range(3, 4.6), [x, z] = at(i - PRE, Math.sign(K[i]) * (RW + r + 0.6)); if (fld(F.green, x, z) > r + 1) bunkerAt(x, z, r);
  }
  for (let k = 0, m = len / 75 * (L.bunk || 1) * (T.dry ? 1.5 : 1); k < m; k++) { const r = R.range(2.6, 4.8), [x, z] = at(R.range(80, len), R.sign() * (RW + r + R.range(0, 16))); if (fld(F.green, x, z) > r + 1.5 && fld(F.tee, x, z) > r + 1) bunkerAt(x, z, r); }

  /* houses along the holes */
  const clear = (x, z, m) => fld(F.fair, x, z) > m && fld(F.green, x, z) > m && fld(F.bunk, x, z) > m && fld(F.water, x, z) > m + 1 && fld(F.tee, x, z) > m && !nearClub(x, z, m);
  for (let t = 0; t < 260 && houses.length < 26; t++) { const s = R.range(0, len), side = R.sign(), off = side * R.range(RW + 17, 60), [x, z, p] = at(s, off); if (rdist(x, z) < RW + 14 || !inside(x, z, 20) || !clear(x, z, 9) || houses.some(h => Math.hypot(h.x - x, h.z - z) < 25)) continue; houses.push({ x, z, h: p.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + R.range(-0.2, 0.2), k: R() * 1000 | 0 }); flats.push({ x, z, r: 9, m: 7 }); }

  /* terrain heights */
  const seaDir = R() * 6.28, sx = Math.sin(seaDir), sz = Math.cos(seaDir); let sm0 = -1e9; if (T.sea === 1) for (let i = 0; i < N; i++) sm0 = Math.max(sm0, X[i] * sx + Z[i] * sz);
  const coast = (x, z, d) => !T.sea ? 0 : step(0, 40, T.sea === 1 ? x * sx + z * sz - sm0 - 30 - 16 * noise2(x / 45, z / 45, 5) : d - 78 - 22 * noise2(x / 50, z / 50, 5));
  const base = (x, z, d) => { const t = coast(x, z, d); let h = h0(x, z); if (T.far[2] === 'mesa' && d > 60) { const q = noise2(x / 90, z / 90, 11); h += 24 * step(0.28, 0.4, q) * step(60, 85, d); } if (T.rocks && d > 50) h += Math.min(d - 50, 160) * 0.28 * (0.6 + 0.5 * noise2(x / 60, z / 60, 12)); return t ? lerp(h, -9, t) : h; };
  const HY = new Float32Array(NN);
  const cx = (b) => gx + b * C, cz = a => gz + a * C;
  const bump = (x, z) => 0.55 * noise2(x / 14, z / 14, 21) + 0.9 * noise2(x / 32, z / 32, 22);
  for (let a = 0; a < GH; a++) for (let b = 0; b < GW; b++) {
    const k = a * GW + b, x = cx(b), z = cz(a), i = ni[k], d = i < 0 ? Math.max(46, cdist(x, z)) : Math.sqrt(nd[k]);
    let h = base(x, z, d) + bump(x, z) * step(3, 14, Math.min(fld(F.green, x, z), 20));
    if (i >= 0 && !GP[i]) { const j = wi(i + 1), sl = Math.abs(Y[j] - Y[i]) < 1.2 && !GP[j] ? Y[j] - Y[i] : 0, al = clamp((x - X[i]) * Math.sin(TH[i]) + (z - Z[i]) * Math.cos(TH[i]), -1, 1); h = lerp(Y[i] + sl * al, h, step(RW + 1.8, RW + 30, d)); }
    HY[k] = h;
  }
  const Hg = (x, z) => { const u = clamp((x - gx) / C, 0, GW - 1.001), v = clamp((z - gz) / C, 0, GH - 1.001), b = u | 0, a = v | 0, fu = u - b, fv = v - a, k = a * GW + b; return (HY[k] * (1 - fu) + HY[k + 1] * fu) * (1 - fv) + (HY[k + GW] * (1 - fu) + HY[k + GW + 1] * fu) * fv; };
  for (const f of flats) { f.y = Hg(f.x, f.z); const e = f.r + f.m; for (let a = Math.max(0, Math.floor((f.z - e - gz) / C)); a <= Math.min(GH - 1, (f.z + e - gz) / C); a++) for (let b = Math.max(0, Math.floor((f.x - e - gx) / C)); b <= Math.min(GW - 1, (f.x + e - gx) / C); b++) { const k = a * GW + b, d = Math.hypot(cx(b) - f.x, cz(a) - f.z), rd = ni[k] < 0 ? 99 : Math.sqrt(nd[k]); HY[k] = lerp(HY[k], f.y + (cx(b) - f.x) * 0.012, (1 - step(f.r, e, d)) * step(RW + 2, RW + 9, rd)); } }
  for (let a = 0; a < GH; a++) for (let b = 0; b < GW; b++) { // bunkers dish down with a raised lip; water carves its basin
    const k = a * GW + b, x = cx(b), z = cz(a), bk = fld(F.bunk, x, z), w = fld(F.water, x, z), i = ni[k], rd = i < 0 ? 99 : Math.sqrt(nd[k]), off = i >= 0 && GP[i] ? 1 : step(RW + 1.2, RW + 3.5, rd);
    if (bk < 4) HY[k] += off * (-0.85 * step(0.6, -1.8, bk) + 0.3 * step(3.5, 1, bk) * step(-0.4, 1, bk));
    if (w < 26) { const lv = waters[wid[(Math.round(z - gz)) * MW + Math.round(x - gx)]]?.level; if (lv == null) continue; let h = HY[k]; if (w <= 0) h = Math.min(h, lv - 0.25 - Math.min(2.4, -w * 0.55)); else h = clamp(h, lv + 0.3 - Math.max(0, w - 9) * 0.6, lv + 0.5 + 0.32 * w + 0.03 * w * w); HY[k] = lerp(HY[k], h, off); }
  }
  const surf = (x, z, y) => { const k = cell(x, z), i = ni[k]; if (i >= 0 && nd[k] < 200) { for (let q = -1; q <= 1; q++) if (GP[wi(i + q)] === 1) { const s = i - PRE, p = TH[i], dx = x - X[i], dz = z - Z[i], al = dx * Math.sin(p) + dz * Math.cos(p), d = dx * Math.cos(p) - dz * Math.sin(p); if (Math.abs(d) < RW + 0.7) { const yy = smp(s + al); if (GP[yy.i] === 1 && (y == null || y > yy.y - 1.4)) return yy.y; } break; } } return Hg(x, z); };

  /* trees, bushes and flowers */
  const kinds = Object.entries(T.trees), kt = kinds.reduce((q, k) => q + k[1], 0), trees = [];
  for (let z = gz + 6; z < gz + GH * C - 6; z += 9) for (let x = gx + 6; x < gx + GW * C - 6; x += 9) {
    const px = x + R.range(-4, 4), pz = z + R.range(-4, 4), d = rdist(px, pz); if (d < RW + 4) { R(); R(); continue; }
    const f = Math.min(fld(F.fair, px, pz), 30), nn = noise2(px / 45, pz / 45, 31); let pr = (f < 14 ? 0.42 : 0.2) + nn * 0.35; if (d > 85) pr *= loop ? 0.6 : 0.35; if (T.dry) pr *= 0.55; if (T.sea === 1) pr *= 0.75;
    const v = R(); let q = R() * kt, kd = kinds[0][0]; for (const [name, wt] of kinds) { if ((q -= wt) < 0) { kd = name; break; } }
    if (v > pr || !clear(px, pz, 3.2) || houses.some(h => Math.hypot(h.x - px, h.z - pz) < 11)) continue; const y = Hg(px, pz); if (T.sea && y < 1.6) continue;
    trees.push({ x: px, z: pz, y, k: kd, s: R.range(0.8, 1.35), r: R() * 6.28, c: R(), d });
  }

  /* rivals look ahead at the tightest bend coming up; lanes lean into the bends */
  const KA = new Float32Array(N); for (let i = 0; i < N; i++) { let m = 0; for (let j = 2; j <= 26; j += 2) m = Math.max(m, Math.abs(K[wi(i + j)])); KA[i] = m; }
  const proj = (x, z, hint) => { let best = 1e18, bi = hint | 0; for (let k = -30; k <= 30; k += 2) { const i = wi((hint | 0) + k), d = (x - X[i]) ** 2 + (z - Z[i]) ** 2; if (d < best) { best = d; bi = i; } } for (let k = -2; k <= 2; k++) { const i = wi(bi + k), d = (x - X[i]) ** 2 + (z - Z[i]) ** 2; if (d < best) { best = d; bi = i; } } const t = TH[bi], dx = x - X[bi], dz = z - Z[bi]; return { i: bi, s: bi - PRE + dx * Math.sin(t) + dz * Math.cos(t), d: dx * Math.cos(t) - dz * Math.sin(t) }; };
  const wrapS = s => loop ? ((s % len) + len) % len : s;
  const gapAt = s => { s = wrapS(s); for (const g of gaps) if (s > g.a - 0.5 && s < g.b + 0.5) return g; return null; };
  const bridgeAt = s => { s = wrapS(s); for (const g of bridges) if (s > g.a && s < g.b) return g; return null; };
  const waterAt = (x, z) => { const w = fld(F.water, x, z); if (w < 0) { const q = wid[Math.round(z - gz) * MW + Math.round(x - gx)]; return waters[q]?.level ?? null; } return T.sea && Hg(x, z) < -0.2 ? 0 : null; };
  const ground = (x, z, d) => { if (Math.abs(d) < RW) return 'road'; if (fld(F.bunk, x, z) < 0) return 'sand'; if (fld(F.green, x, z) < 0) return 'green'; if (fld(F.fair, x, z) < 0 || fld(F.tee, x, z) < 0) return 'fair'; return 'rough'; };
  if (T.sea) for (let i = greens.length; i--;) if (Hg(greens[i].x, greens[i].z) < 0.8) greens.splice(i, 1); // the coast is cut after the holes are laid out: no flags in the sea
  return { L, T, RW, loop, len, n, N, PRE, X, Z, Y, TH, K, KA, GP, kicks, leaps, bridges, gaps, pads, items, greens, tees, houses, club, trees, waters, F, wid, MW, MH, gx, gz, C, GW, GH, HY, nd, ni, cdist, rdist, base, fld, smp, at, proj, wi, wrapS, Hg, H: surf, gapAt, bridgeAt, waterAt, ground, inside };
}
