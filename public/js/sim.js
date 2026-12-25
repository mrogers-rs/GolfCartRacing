/* The race itself, with no rendering. The player's handling is ClassicTruckRace's model (steer lag, speed-sensitive lock, grip decay,
   steering assist, landings that line the cart up with its travel, cosmetic tail-out drift), scaled to golf carts. */
import { clamp, lerp, rng, wrapPi } from './util.js';
import { CARTS, BOOSTS } from './carts.js';
import { RIVALS } from './courses.js';
import { makeGolfers, stepGolfer, knock, pose } from './golfers.js';

export const G = 20;
export const PLACE_PTS = [5000, 3600, 2600, 1800, 1200, 800, 400, 200];
export const parTime = (L, len) => len * (L.loop ? L.laps : 1) / 25;
/* one formula, also re-checked by functions/api/scores.js */
export function scoreOf({ place, time, par, air, clean, level }) {
  const parts = { place: PLACE_PTS[place - 1] || 0, time: Math.max(0, Math.round((par * 1.25 - time) * 60)), air: Math.min(3000, Math.round(air * 120)), clean: clean ? 1000 : 0 };
  parts.total = Math.round((parts.place + parts.time + parts.air + parts.clean) * (1 + (level - 1) * 0.04)); return parts;
}

export function createSim(T, cart, opts = {}) {
  const L = T.L, RW = T.RW, R = rng(opts.seed ?? (Math.random() * 1e9) | 0), ev = [], emit = (t, o) => ev.push(Object.assign({ t }, o));
  const total = T.loop ? T.len * L.laps : T.len;
  const tk = { spec: cart, me: 1 }, riv = [], golfers = makeGolfers(T, rng(L.seed + 5));
  const items = T.items.map(i => { const [x, z] = T.at(i.s, i.d); return { ...i, x, z, y: T.H(x, z), off: 0 }; }), pads = T.pads.map(i => { const [x, z, p] = T.at(i.s, i.d); return { ...i, x, z, h: p.h }; });
  const hash = new Map(), hk = (x, z) => ((x / 12) | 0) * 4096 + ((z / 12) | 0), SOFT = { bush: 1, gorse: 1 };
  for (const t of T.trees) { const k = hk(t.x - T.gx, t.z - T.gz); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(t); }
  const boxes = T.houses.map(h => ({ ...h, a: 5.6, b: 4.4 })).concat([{ ...T.club, a: 13.5, b: 6.5 }]);
  const S = { T, L, tk, riv, golfers, items, pads, ev, total, mode: 'grid', time: 0, clock: 0, cnt: 3.2, place: 8, finPlace: 0, air: 0, bonks: 0, order: [], assist: true };
  const pace = 0.873 + 0.127 * (L.ai - 0.7) / 0.285; // rival speed: gentle in cup 1, flat out in cup 8
  let lastCnt = 4;

  const place0 = (o, s, d) => { const [x, z, p] = T.at(s, d); Object.assign(o, { x, z, h: p.h, y: T.H(x, z), vy: 0, air: 0, pg: 0, rz: 0, dv: 0, dvv: 0 }); o.gh0 = o.y; o.si = T.wi(Math.round(T.wrapS(s)) + T.PRE); };
  const grid = i => [-5 - (i >> 1) * 5.5 - (i & 1) * 1.6, (i & 1 ? -1 : 1) * RW * 0.42];
  Object.assign(tk, { vx: 0, vz: 0, w: 0, roll: 0, rv: 0, pitch: 0, pv: 0, fw: 0, lt: 0, aL: 0, resp: 0, d: 0, slot: [], bt: 0, bk: 0, bmax: 1, ghost: 0, steer: 0, name: 'You' });
  { const [s, d] = grid(6); tk.p = s; tk.sp = T.wrapS(s); place0(tk, s, d); }
  const pool = CARTS.filter(c => c.cup <= Math.max(1, L.cup + 1)), order = [0, 1, 2, 3, 4, 5, 6].map(i => (i + L.id) % 7);
  order.forEach((q, i) => {
    const gi = i < 6 ? i : 7, [s, d] = grid(gi), sp = pool[(i * 3 + L.id) % pool.length];
    const r = { spec: sp, who: RIVALS[q], name: RIVALS[q].name, s, base: d * R.range(0.4, 1.3), lane: d, laneT: d, v: 0, skill: 1.035 - i * 0.024 + R.range(-0.006, 0.006), yaw: 0, yv: 0, roll: 0, rv: 0, cd: 0, lv: 0, bt: 0, bk: 0, next: R.range(3, 9), wob: R() * 6, pitch: 0, fin: 0 };
    place0(r, s, d); riv.push(r);
  });
  golfers.forEach(g => pose(g, 0));

  function vertical(o, dt, f0, f1, l0, l1) {
    const H = T.H, gp = Math.atan2(H(o.x - f0 * 1.2, o.z - f1 * 1.2, o.y) - H(o.x + f0 * 1.2, o.z + f1 * 1.2, o.y), 2.4), gr = Math.atan2(H(o.x + l0 * 0.8, o.z + l1 * 0.8, o.y) - H(o.x - l0 * 0.8, o.z - l1 * 0.8, o.y), 1.6);
    o.vy -= G * dt; o.y += o.vy * dt; const gh = H(o.x, o.z, o.y + 0.6); let landed = 0;
    if (o.y <= gh || (o.air === 0 && o.y - gh < 0.07)) { if (o.air > 0.22) landed = o.air; const gv = (gh - o.gh0) / Math.max(dt, 1e-3); o.y = gh; o.vy = clamp(gv, -22, 14); o.air = 0; o.pg += (gp - o.pg) * Math.min(1, 12 * dt); o.rz += (gr - o.rz) * Math.min(1, 10 * dt); }
    else { o.air += dt; o.rz *= Math.exp(-2 * dt); }
    o.gh0 = gh; return { gp, landed, onG: o.air === 0 };
  }
  function boost(o, key, quiet) { const b = BOOSTS[key], t = b.t * (o.spec.ev ? 1.2 : 1); o.bt = Math.max(o.bt, t); o.bmax = o.bt; o.bk = Math.max(o.bk, b.k); if (b.ghost && o.me) o.ghost = t; if (!quiet) emit('boost', { o, key }); }
  S.useItem = () => { if (S.mode !== 'race' || !tk.slot.length || tk.resp > 0) return; boost(tk, tk.slot.shift()); };
  const roll = pl => { const u = R(), back = pl / 8; if (u < 0.08 + back * 0.22) return 'gold'; if (u < 0.42) return 'driver'; if (u < 0.72) return 'tee'; return 'drink'; };
  function splash(o, s) { emit('splash', { o, x: o.x, z: o.z, y: o.y }); o.resp = 1.1; const g = T.gapAt(s); o.respS = g ? g.after : T.bridgeAt(s) ? T.bridgeAt(s).b + 6 : s + 3; }
  function respawn() {
    const w = T.wrapS(tk.respS); let ds = w - tk.sp; if (T.loop) { if (ds < -T.len / 2) ds += T.len; if (ds > T.len / 2) ds -= T.len; } tk.p += ds; tk.sp = w;
    place0(tk, w, 0); tk.vx = Math.sin(tk.h) * 12; tk.vz = Math.cos(tk.h) * 12; tk.w = 0; tk.lt = 0; tk.fw = 12; tk.bt = 0;
  }
  function hitFolk(o, vx, vz) {
    const sp = Math.hypot(vx, vz);
    for (const g of golfers) { if (g.down) continue; const dx = g.x - o.x, dz = g.z - o.z, d2 = dx * dx + dz * dz; if (o.me && d2 < 400 && sp > 6 && dx * vx + dz * vz > 0 && g.kind !== 'cheer' && g.panic <= 0) { g.panic = 1.2; emit('fore', { g }); } if (d2 < 1.7 && Math.abs(o.y - g.y) < 1.7 && sp > 2.5) { knock(g, vx * 0.95, vz * 0.95, R); emit('golfer', { o, g, me: !!o.me }); return true; } }
    return false;
  }

  function player(dt, c) {
    if (tk.resp > 0) { tk.resp -= dt; if (tk.resp <= 0) respawn(); return; }
    const sp0 = tk.spec, f0 = Math.sin(tk.h), f1 = Math.cos(tk.h), l0 = f1, l1 = -f0; let fw = tk.vx * f0 + tk.vz * f1, lt = tk.vx * l0 + tk.vz * l1;
    const pr = T.proj(tk.x, tk.z, tk.si); tk.si = pr.i; tk.d = pr.d; const ps = T.wrapS(pr.s); let ds = ps - tk.sp; if (T.loop) { if (ds < -T.len / 2) ds += T.len; if (ds > T.len / 2) ds -= T.len; } if (Math.abs(ds) < 40) tk.p += ds; tk.sp = ps;
    const gap = T.gapAt(ps), gs = tk.ground = T.ground(tk.x, tk.z, pr.d), gh = tk.ghost > 0, b = tk.bt > 0 ? tk.bk : 0, { s, l, g, b: br } = c;
    if (tk.bt > 0) { tk.bt -= dt; if (tk.bt <= 0) tk.bk = 0; } if (tk.ghost > 0) tk.ghost -= dt;
    const pen = gh ? 0 : gs === 'rough' ? 0.3 * (1 - sp0.rough) : gs === 'sand' ? 0.55 * (1 - sp0.sand) : gs === 'fair' ? 0.06 : gs === 'green' ? 0.03 : 0, off = gs === 'rough' || gs === 'sand';
    if (tk.air < 0.12) {
      const top = sp0.top * (1 - pen) * (1 + b); let a = 0; const u = clamp(fw / top, 0, 1);
      if (g || b) a += (sp0.acc * (sp0.ev ? (1 - Math.pow(u, 1.7)) * (1 + 0.35 * Math.max(0, 1 - fw / 12)) : (1 - Math.pow(u, 2.6)) * (0.78 + 0.22 * clamp(fw / 9, 0, 1))) + b * 46 * (1 - u * u)) * (g ? 1 : 0.8);
      if (br) a -= fw > 0.5 ? 26 : 8;
      a -= fw * 0.03 + (g || br ? 0 : Math.sign(fw)) + Math.max(0, fw - top) * (pen > 0.1 ? 1.5 : 0.7) + (g ? 0 : Math.max(0, fw - 8) * 0.02);
      a += G * 0.6 * Math.sin(tk.pg);
      fw += a * dt; if (fw < -8) fw = -8; if (!g && !br && !b && Math.abs(fw) < 0.4) fw = 0; tk.aL = a;
      const pw = (g ? 1 : 0) * clamp(fw / 14, 0, 1), sf = clamp(fw / 5, -1, 1) / (1 + Math.abs(fw) / 15), tgt = -s * sp0.steer * sf * (1 + 0.5 * l) * (1 + 0.08 * pw); tk.w += (tgt - tk.w) * Math.min(1, 13 * dt);
      const gr = sp0.grip * (gs === 'sand' && !gh ? 0.75 : gs === 'rough' ? 0.8 + 0.15 * sp0.rough : gs === 'road' ? 1 : 0.92) * (1 - 0.3 * Math.max(l, 0) + 0.35 * Math.max(-l, 0)) * (1 - 0.08 * pw) * (br && fw > 8 ? 0.75 : 1);
      lt *= Math.exp(-gr * dt); fw -= Math.sign(fw) * Math.min(Math.abs(fw), Math.abs(lt) * 0.1 * dt);
    } else {
      tk.w *= Math.exp(-6 * dt); tk.pg += (l * 2.4 + 0.1) * dt; tk.aL = 0;
      if (Math.abs(l) < 0.1) { const la = clamp(fw * 0.35, 3, 11), ax = tk.x + f0 * la, az = tk.z + f1 * la, tg = Math.atan2(T.H(ax - f0 * 1.2, az - f1 * 1.2) - T.H(ax + f0 * 1.2, az + f1 * 1.2), 2.4); tk.pg += (tg - tk.pg) * Math.min(1, 2.4 * dt); }
    }
    tk.vx = f0 * fw + l0 * lt; tk.vz = f1 * fw + l1 * lt; tk.fw = fw; tk.lt = tk.air < 0.12 ? lt : 0;
    const ph = T.TH[pr.i], nx = Math.cos(ph), nz = -Math.sin(ph);
    if (S.assist && tk.air < 0.12 && !gap && Math.abs(pr.d) < RW + 7 && fw > 3 && S.mode === 'race') { const q = clamp((fw - 3) / 13, 0, 1), inp = Math.min(1, Math.abs(s) * 1.4), dh = wrapPi(ph + T.K[pr.i] * 4 - clamp(pr.d * 0.045, -0.22, 0.22) - tk.h); if (Math.abs(dh) < 0.9) tk.h += dh * 1.5 * q * (1 - 0.75 * inp) * dt; }
    tk.h += tk.w * dt; tk.x += tk.vx * dt; tk.z += tk.vz * dt;
    const pre = tk.pg, v = vertical(tk, dt, f0, f1, l0, l1); if (tk.air > 0.25 && S.mode === 'race') S.air += dt;
    if (v.landed && fw > 3) { const hv = Math.atan2(tk.vx, tk.vz), d = wrapPi(tk.h - hv); tk.h = hv + d * 0.15; tk.dv += d * 0.85; tk.dvv += d * 3; tk.w *= 0.3; const q = Math.hypot(tk.vx, tk.vz); tk.vx = Math.sin(tk.h) * q; tk.vz = Math.cos(tk.h) * q; }
    if (v.landed) { const bad = Math.abs(pre - v.gp) > 0.75; if (bad) { tk.vx *= 0.55; tk.vz *= 0.55; S.bonks++; } emit('land', { air: v.landed, bad }); tk.pv += 2.2 * Math.min(1.2, v.landed); }
    const wl = T.waterAt(tk.x, tk.z); if (wl != null && tk.y < wl - 0.05) { splash(tk, ps); return; }
    if (T.bridgeAt(ps) && Math.abs(pr.d) > RW - 0.45 && Math.abs(pr.d) < RW + 1 && tk.y > T.smp(ps).y - 0.8) { const e = (Math.abs(pr.d) - RW + 0.45) * Math.sign(pr.d), vn = (tk.vx * nx + tk.vz * nz) * Math.sign(pr.d); tk.x -= nx * e; tk.z -= nz * e; if (vn > 0) { tk.vx -= nx * vn * 1.35 * Math.sign(pr.d); tk.vz -= nz * vn * 1.35 * Math.sign(pr.d); if (vn > 3) emit('clang', { v: vn }); } }
    if (Math.abs(pr.d) > 42) { emit('ob'); tk.resp = 0.8; tk.respS = ps; return; }
    // trees, houses
    const gx = tk.x - T.gx, gz = tk.z - T.gz; tk.cd = (tk.cd || 0) - dt;
    if (Math.abs(pr.d) > RW + 2) {
      for (let a = -1; a <= 1; a++) for (let e = -1; e <= 1; e++) { const q = hash.get(hk(gx + a * 12, gz + e * 12)); if (!q) continue; for (const t of q) { const dx = tk.x - t.x, dz = tk.z - t.z, d = Math.hypot(dx, dz), rr = 0.95 + 0.35 * t.s; if (d > rr || tk.y > t.y + 4) continue; if (SOFT[t.k]) { tk.vx *= 1 - 2.2 * dt; tk.vz *= 1 - 2.2 * dt; if (tk.cd <= 0) { tk.cd = 0.4; emit('rustle', { t }); } continue; } bounce(dx / (d || 1), dz / (d || 1), rr - d, t); } }
      for (const h of boxes) { const dx = tk.x - h.x, dz = tk.z - h.z; if (dx * dx + dz * dz > 400) continue; const s2 = Math.sin(h.h), c2 = Math.cos(h.h), u = dx * c2 - dz * s2, w = dx * s2 + dz * c2, a = h.a + 1, e = h.b + 1; if (Math.abs(u) < a && Math.abs(w) < e) { const pu = a - Math.abs(u), pw = e - Math.abs(w); if (pu < pw) { const q = Math.sign(u); bounce(c2 * q, -s2 * q, pu); } else { const q = Math.sign(w); bounce(s2 * q, c2 * q, pw); } } }
    }
    const rT = clamp(tk.w * fw * 0.022, -0.3, 0.3); tk.rv += ((rT - tk.roll) * 30 - tk.rv * 1.9) * dt; tk.roll += tk.rv * dt;
    const pT = clamp(-tk.aL * 0.012 + l * 0.03, -0.16, 0.14); tk.pv += ((pT - tk.pitch) * 28 - tk.pv * 2.6) * dt; tk.pitch = clamp(tk.pitch + tk.pv * dt, -0.3, 0.3);
    const dT = tk.air < 0.12 ? clamp(tk.w * clamp(Math.abs(fw), 0, 28) * 0.024 + tk.lt * 0.03, -0.45, 0.45) : tk.dv * 0.6; tk.dvv += ((dT - tk.dv) * 22 - tk.dvv * 6.5) * dt; tk.dv += tk.dvv * dt;
    tk.off = off; tk.steer = s;
    if (S.mode !== 'race') return;
    for (const p of pads) if (tk.air < 0.1 && Math.hypot(tk.x - p.x, tk.z - p.z) < 2.5 && tk.bt < 0.6) { tk.bt = tk.bmax = 0.95; tk.bk = Math.max(tk.bk, 0.38); emit('pad', { o: tk }); }
    for (const i of items) if (i.off <= 0 && Math.hypot(tk.x - i.x, tk.z - i.z) < 1.8 && Math.abs(tk.y - i.y) < 2.5) { i.off = 5; if (tk.slot.length < 2) { const k = roll(S.place); tk.slot.push(k); emit('item', { key: k }); } else emit('item', { key: null }); }
    if (hitFolk(tk, tk.vx, tk.vz)) { S.bonks++; S.hitFolk = (S.hitFolk || 0) + 1; if (!gh) { tk.vx *= 0.86; tk.vz *= 0.86; } }
  }
  function bounce(nx, nz, pen, t) { tk.x += nx * pen; tk.z += nz * pen; const vn = tk.vx * nx + tk.vz * nz; if (vn < 0) { tk.vx -= nx * vn * 1.4; tk.vz -= nz * vn * 1.4; if (vn < -3 && tk.cd <= 0) { tk.cd = 0.5; S.bonks++; tk.w += (R() - 0.5) * 3; emit('crash', { v: -vn, tree: t }); } } }

  function rival(r, dt) {
    const Sp = r.spec, rs = T.wrapS(r.s); r.cd -= dt; if (r.resp > 0) { r.resp -= dt; if (r.resp <= 0) { r.s = r.s - rs + r.respS; r.v = 12; r.lane = 0; place0(r, r.s, 0); } return; }
    if (S.mode === 'race' || S.mode === 'done') {
      const i = T.wi(Math.round(rs) + T.PRE); let vt = 29.4 * lerp(1, Sp.top / 29.4, 0.5) * pace * r.skill, gap = r.s - tk.p; const ka = T.KA[i]; if (ka > 0.006) vt = Math.min(vt, Math.sqrt(19.5 * pace * pace * r.skill / ka));
      if (gap > 60) vt *= 0.88; else if (gap > 28) vt *= 0.95; else if (gap < -90) vt *= 1.07; else if (gap < -40) vt *= 1.035;
      if (S.mode === 'race') { r.next -= dt; if (r.next <= 0) { r.next = R.range(9, 17); if (ka < 0.018) { r.bt = 1.4; emit('rboost', { o: r }); } } for (const p of pads) if (Math.abs(rs - p.s) < 1.5 && Math.abs(r.lane - p.d) < 2 && r.bt < 0.3) r.bt = 0.9; }
      if (r.bt > 0) { r.bt -= dt; vt *= 1.2; }
      for (const g of T.gaps) { let a = g.a - rs; if (T.loop && a < -T.len / 2) a += T.len; if (a > -g.b + g.a && a < 60) vt = Math.max(vt, 27); }
      if (r.s > total) vt = T.loop ? 14 : r.s > total + 90 ? 0 : 14;
      const cv = T.K[T.wi(i + 14)]; r.laneT = clamp(r.base * 0.7 + clamp(cv * 90, -1, 1) * RW * 0.45 + Math.sin(S.clock * 0.35 + r.wob) * 0.9, -RW + 1, RW - 1);
      if (Math.abs(r.s - tk.p) < 8 && Math.abs(r.lane - tk.d) < 2.4) r.laneT = clamp(tk.d + (r.lane > tk.d ? 2.8 : -2.8), -RW + 0.9, RW - 0.9);
      for (const q of riv) { if (q === r) continue; const a = q.s - r.s; if (a > -1.5 && a < 7 && Math.abs(q.lane - r.lane) < 1.9) { r.laneT = clamp(q.lane + (r.lane >= q.lane ? 2.3 : -2.3), -RW + 0.9, RW - 0.9); if (a > 0 && a < 3.4 && Math.abs(q.lane - r.lane) < 1.5) vt = Math.min(vt, q.v * 0.97); } }
      if (T.bridgeAt(rs + 10) || T.gapAt(rs + 25)) r.laneT = clamp(r.laneT, -RW * 0.6, RW * 0.6);
      else for (const g of golfers) { if (g.down || g.s < 0) continue; const a = g.s - rs; if (a > 0 && a < 26 && Math.abs(g.d - r.lane) < 2) r.laneT = clamp(g.d + (r.lane > g.d ? 2.6 : -2.6), -RW + 0.6, RW - 0.6); }
      if (r.air === 0) r.v += clamp(vt - r.v, -18 * dt, Sp.acc * 0.8 * dt * (r.bt > 0 ? 1.8 : 1));
    }
    const pl = r.lane; r.lane += clamp((r.laneT - r.lane) * Math.min(1, 1.7 * dt), -5 * dt, 5 * dt); r.s += r.v * dt; r.lv = (r.lane - pl) / Math.max(dt, 1e-3);
    const [x, z, p] = T.at(T.wrapS(r.s), r.lane); r.x = x; r.z = z; r.yv += (-r.yaw * 14 - r.yv * 2.5) * dt; r.yaw += r.yv * dt; r.h = p.h + Math.atan2(r.lv, Math.max(r.v, 2)) * 0.9 + r.yaw; r.si = p.i;
    const f0 = Math.sin(r.h), f1 = Math.cos(r.h); vertical(r, dt, f0, f1, f1, -f0); if (r.air > 0) r.pg += 0.1 * dt;
    const wl = T.waterAt(x, z); if (wl != null && r.y < wl) { emit('splash', { o: r, x, y: wl, z }); r.resp = 1; const g = T.gapAt(T.wrapS(r.s)); r.respS = g ? g.after : T.wrapS(r.s) + 4; return; }
    r.vx = f0 * r.v; r.vz = f1 * r.v; const w = T.K[p.i] * r.v; r.w = w; const rT = clamp(w * r.v * 0.022 - r.yv * 0.03, -0.26, 0.26); r.rv += ((rT - r.roll) * 34 - r.rv * 2.8) * dt; r.roll += r.rv * dt; r.dv = clamp(w * r.v * 0.012, -0.3, 0.3); r.steer = clamp(-w * 0.8, -1, 1);
    if (S.mode === 'race' && r.cd <= 0 && hitFolk(r, r.vx, r.vz)) { r.v *= 0.85; r.cd = 0.5; }
    if (S.mode === 'race' && !r.fin && r.s >= total) { r.fin = S.time; S.order.push(r); }
  }
  function bumps() {
    if (tk.resp > 0) return;
    for (const r of riv) {
      if (r.resp > 0) continue; const dx = r.x - tk.x, dz = r.z - tk.z, f0 = Math.sin(tk.h), f1 = Math.cos(tk.h), al = dx * f0 + dz * f1, sd = dx * f1 - dz * f0, reach = 2.9, wd = 1.55; if (Math.abs(al) >= reach || Math.abs(sd) >= wd || Math.abs(tk.y - r.y) > 1.3) continue;
      const pa = reach - Math.abs(al), ps = wd - Math.abs(sd); let nx, nz; if (ps < pa) { const s = Math.sign(sd) || 1; nx = f1 * s; nz = -f0 * s; } else { const s = Math.sign(al) || 1; nx = f0 * s; nz = f1 * s; }
      const th = T.TH[r.si], tx = Math.sin(th), tz = Math.cos(th), qx = tz, qz = -tx, push = Math.min(pa, ps) * 0.5, m = r.spec.mass / (r.spec.mass + tk.spec.mass) * 2; tk.x -= nx * push; tk.z -= nz * push; r.lane += (nx * qx + nz * qz) * push; r.s += (nx * tx + nz * tz) * push;
      const rel = (tk.vx - r.vx) * nx + (tk.vz - r.vz) * nz; if (rel > 0) { const k = tk.ghost > 0 ? 0.1 : 0.75 * m; tk.vx -= nx * rel * k; tk.vz -= nz * rel * k; r.v = Math.max(0, r.v + (nx * tx + nz * tz) * rel * (2 - m) * 0.6); r.lane += (nx * qx + nz * qz) * rel * 0.16; r.yv += (R() - 0.5) * rel * 0.7; if (rel > 2 && r.cd <= 0) { r.cd = 0.6; emit('bump', { v: rel, r }); } }
      r.lane = clamp(r.lane, -RW - 1, RW + 1);
    }
  }
  S.step = (dt, c) => {
    S.clock += dt;
    if (S.mode === 'count') { S.cnt -= dt; const q = Math.ceil(S.cnt - 0.2); if (q !== lastCnt && q >= 0) { lastCnt = q; emit('count', { n: q }); } if (S.cnt <= 0.2) S.mode = 'race'; }
    const go = S.mode === 'race'; if (S.mode !== 'grid') player(dt, go ? c : S.mode === 'done' ? { s: 0, l: 0, g: 0, b: tk.fw > 1 ? 1 : 0 } : { s: 0, l: 0, g: 0, b: 0 });
    if (S.mode !== 'grid') { riv.forEach(r => rival(r, dt)); bumps(); }
    for (const g of golfers) stepGolfer(g, dt, T, S.clock, Math.hypot(g.x - tk.x, g.z - tk.z));
    for (const i of items) if (i.off > 0) i.off -= dt;
    if (S.mode === 'race') {
      S.time += dt; S.place = 1 + riv.filter(r => r.s > tk.p).length; S.lap = clamp(Math.floor(Math.max(0, tk.p) / T.len) + 1, 1, L.laps);
      if (tk.p >= total) { S.finPlace = S.place = 1 + S.order.filter(r => r.fin).length; S.mode = 'done'; S.par = parTime(L, T.len); S.score = scoreOf({ place: S.finPlace, time: S.time, par: S.par, air: S.air, clean: !S.hitFolk, level: L.id }); emit('finish', {}); }
    }
  };
  S.start = () => { S.mode = 'count'; S.cnt = 3.4; lastCnt = 4; };
  return S;
}

/* a decent, not perfect, driver: used by tools/check-courses.mjs and by the title screen's demo laps */
export function autopilot(S, skill = 1) {
  const { T, tk } = S, la = 7 + Math.max(0, tk.fw) * 0.42, tg = T.at(T.wrapS(tk.sp + la), clamp(T.K[T.wi(tk.si + 14)] * 60, -1, 1) * T.RW * 0.35), dh = wrapPi(Math.atan2(tg[0] - tk.x, tg[1] - tk.z) - tk.h);
  const ka = T.KA[tk.si], vm = ka > 0.004 ? Math.sqrt(17 * skill / ka) : 99; if (tk.slot.length && ka < 0.014) S.useItem();
  return { s: clamp(-dh * 2.6, -1, 1), l: 0, g: tk.fw < vm ? 1 : 0, b: tk.fw > vm + 4 ? 1 : 0 };
}
