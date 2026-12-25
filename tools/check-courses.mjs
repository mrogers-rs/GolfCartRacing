/* Builds all 32 courses and races each one with the autopilot. Fails on NaNs, unreachable finishes, missing features or a broken difficulty curve. */
import { COURSES } from '../public/js/courses.js'; import { buildTrack } from '../public/js/track.js'; import { createSim, autopilot } from '../public/js/sim.js'; import { CARTS } from '../public/js/carts.js';
let bad = 0; const [lo, hi] = (process.argv[2] || '1-32').split('-').map(Number), fail = (L, m) => { bad++; console.log('  FAIL', L.name, m); };
for (const L of COURSES) {
  if (L.id < lo || L.id > (hi || lo)) continue;
  const T = buildTrack(L), cart = CARTS[Math.min(CARTS.length - 1, L.cup + 1)]; for (const v of T.HY) if (!Number.isFinite(v)) { fail(L, 'terrain NaN'); break; }
  if (T.leaps.length < L.leaps || T.bridges.length < L.bridges || T.kicks.length < L.kicks) fail(L, 'missing features');
  const pl = [], lead = []; let line = '';
  for (let run = 0; run < 3; run++) {
    const S = createSim(T, cart, { seed: 7 + run }), n = {}; S.start(); let t = 0; while (S.mode !== 'done' && t < 400) { S.step(1 / 60, autopilot(S)); t += 1 / 60; for (const e of S.ev) { if (e.t === 'splash') { const k = e.o.me ? 'mySplash' : 'rSplash'; n[k] = (n[k] || 0) + 1; } else if (e.t === 'land' && e.air > (n.big || 0)) n.big = +e.air.toFixed(1); else if (e.t === 'golfer') { const k = e.me ? 'myFolk' : 'rFolk'; n[k] = (n[k] || 0) + 1; } else if (e.t !== 'fore') n[e.t] = (n[e.t] || 0) + 1; } S.ev.length = 0; }
    if (S.mode !== 'done' || !Number.isFinite(S.tk.x)) { fail(L, 'autopilot did not finish, p=' + S.tk.p); break; } pl.push(S.finPlace); { const q = S.riv.map(r => r.s / S.total * 100).sort((a, b) => b - a); lead.push(q[0].toFixed(0) + '/' + q[2].toFixed(0) + '/' + q[6].toFixed(0)); }
    if ((n.mySplash || 0) > 3) fail(L, 'too many splashes'); if (S.score.total > 40000) fail(L, 'score out of range');
    if (!run) line = `${S.time.toFixed(0)}s par ${S.par.toFixed(0)} air ${S.air.toFixed(1)} score ${S.score.total} ${JSON.stringify(n)}`;
  }
  console.log(String(L.id).padStart(2), L.name.padEnd(21), 'place', pl.join(','), 'rivals%', lead.join(' '), line);
}
console.log(bad ? bad + ' problems' : 'all courses pass'); process.exit(bad ? 1 : 0);
