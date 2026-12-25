/* All sound is synthesised: engines, golfers, splashes and a little clubhouse band. Nothing starts until init() runs inside a tap or key press. */
import { clamp, rng } from './util.js';
let AC = null, MS, FX, MU, NB, eng = null, riv = null, skid, amb, wind, muted = false, musicOn = true, seq = null;
const noise = () => { const n = AC.createBufferSource(); n.buffer = NB; n.loop = true; n.start(0, Math.random()); return n; };
const gain = (v, to) => { const g = AC.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
const filt = (type, f, q, to) => { const b = AC.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
const osc = (type, f, to) => { const o = AC.createOscillator(); if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type); o.frequency.value = f; o.connect(to); o.start(); return o; };

function voice(level) { // one gas engine (thumpy single) and one electric motor (whine); fade between them
  const n = 20, re = new Float32Array(n), im = new Float32Array(n); for (let k = 1; k < n; k++) { im[k] = Math.exp(-k * 0.2) * (k % 2 ? 1 : 0.55); re[k] = Math.sin(k * 1.9) * 0.4 * Math.exp(-k * 0.16); } const W = AC.createPeriodicWave(re, im);
  const out = gain(0, FX), g1 = gain(0, out), sh = AC.createWaveShaper(), cv = new Float32Array(512); for (let i = 0; i < 512; i++) cv[i] = Math.tanh((i / 256 - 1) * 2.4); sh.curve = cv; const lp = filt('lowpass', 600, 1, g1), pk = filt('peaking', 95, 0.9, lp); pk.gain.value = 9; sh.connect(pk); const a = osc(W, 14, sh), b = osc(W, 14, sh); b.detune.value = 9; const nb = filt('bandpass', 1500, 0.8, gain(0.05, g1)); noise().connect(nb);
  const g2 = gain(0, out), m1 = osc('triangle', 200, gain(0.32, g2)), m2 = osc('sine', 400, gain(0.2, g2)), m3 = osc('sawtooth', 800, filt('lowpass', 1500, 2, gain(0.05, g2))), hum = osc('sine', 60, gain(0.3, g2));
  return { set(ev, sp, load, vol, boost) { const t = AC.currentTime, q = 0.05, u = clamp(sp, 0, 1.6), v = vol * level; out.gain.setTargetAtTime(v, t, q); g1.gain.setTargetAtTime(ev ? 0 : 0.2 + 0.16 * load + u * 0.05, t, q); g2.gain.setTargetAtTime(ev ? 0.04 + 0.2 * Math.min(1, u) + 0.09 * load : 0, t, q); const f = 13 + u * 46 + load * 7 + (boost ? 12 : 0); a.frequency.setTargetAtTime(f, t, q); b.frequency.setTargetAtTime(f * 1.003, t, q); lp.frequency.setTargetAtTime(320 + u * 1100 + load * 700, t, q); const e = 120 + u * 620 + (boost ? 160 : 0); m1.frequency.setTargetAtTime(e, t, q); m2.frequency.setTargetAtTime(e * 2.02, t, q); m3.frequency.setTargetAtTime(e * 3.98, t, q); hum.frequency.setTargetAtTime(50 + u * 30, t, q); } };
}
const wake = () => { if (AC && !muted && !document.hidden && AC.state !== 'running') AC.resume().catch(() => { /* needs a tap: the listeners below try again */ }); };
export function init() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older browsers */ } // iPhone: play even with the ring switch on silent
  if (AC) { if (AC.state !== 'running') AC.resume(); return; }
  try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  const c = AC.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 4; c.connect(AC.destination); MS = gain(muted ? 0 : 0.9, c); FX = gain(1, MS); MU = gain(musicOn ? 0.5 : 0, MS);
  NB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = NB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  eng = voice(1); riv = voice(0.4); skid = gain(0, FX); const bp = filt('bandpass', 1500, 5, skid); noise().connect(bp); wind = gain(0, FX); noise().connect(filt('bandpass', 700, 0.5, wind)); amb = gain(0.015, FX); noise().connect(filt('lowpass', 500, 0.5, amb)); AC.resume();
}
export const ready = () => !!AC;
export function setMuted(m) { muted = m; if (MS) MS.gain.setTargetAtTime(m || document.hidden ? 0 : 0.9, AC.currentTime, 0.04); }
export function setMusic(on) { musicOn = on; if (MU) MU.gain.setTargetAtTime(on ? 0.5 : 0, AC.currentTime, 0.1); }
document.addEventListener('visibilitychange', () => { setMuted(muted); wake(); });
// phones suspend audio after a call, a lock or another app's sound; the next touch or key brings it back
for (const n of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, wake, { capture: true, passive: true });
export function engine(s) { if (!AC) return; const t = AC.currentTime; eng.set(s.ev, s.u, s.load, s.on, s.boost); riv.set(s.rev, s.ru, 0.6, s.rv); skid.gain.setTargetAtTime(s.skid, t, 0.05); wind.gain.setTargetAtTime(s.wind, t, 0.1); }

function burst(type, f0, f1, q, dur, vol, at = 0) { if (!AC) return; const t = AC.currentTime + at, n = AC.createBufferSource(); n.buffer = NB; const f = filt(type, f0, q), g = gain(0, FX); n.connect(f); f.connect(g); f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); n.start(t, Math.random()); n.stop(t + dur + 0.02); }
function tone(type, f0, f1, dur, vol, at = 0, to) { if (!AC) return; const t = AC.currentTime + at, o = AC.createOscillator(), g = gain(0, to || FX); o.type = type; o.connect(g); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + dur); o.start(t); o.stop(t + dur + 0.02); }
function yell(vol, pitch = 1, word) { if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), o2 = AC.createOscillator(), g = gain(0, FX), d = word ? 0.5 : 0.75; o.type = 'sawtooth'; o2.type = 'sawtooth'; o2.detune.value = 12; for (const x of [o, o2]) { x.frequency.setValueAtTime(260 * pitch, t); x.frequency.linearRampToValueAtTime((word ? 330 : 470) * pitch, t + d * 0.25); x.frequency.linearRampToValueAtTime(190 * pitch, t + d); } for (const [f, q, v] of word ? [[480, 6, 1], [850, 7, 0.7], [2500, 8, 0.2]] : [[800, 6, 1], [1250, 7, 0.7], [2700, 8, 0.3]]) { const b = filt('bandpass', f, q, gain(v, g)); o.connect(b); o2.connect(b); } g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(vol, t + 0.05); g.gain.setValueAtTime(vol, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + d); for (const x of [o, o2]) { x.start(t); x.stop(t + d); } }
export const sfx = {
  count: n => tone('square', n ? 520 : 1040, n ? 520 : 1040, n ? 0.18 : 0.5, 0.14),
  boost: () => { burst('bandpass', 400, 3200, 1.2, 0.6, 0.6); tone('sawtooth', 180, 720, 0.5, 0.1); }, pad: () => { burst('bandpass', 700, 2600, 1.4, 0.4, 0.45); tone('triangle', 440, 1320, 0.28, 0.16); },
  item: () => [784, 988, 1319].forEach((f, i) => tone('triangle', f, f, 0.2, 0.18, i * 0.06)), full: () => tone('triangle', 500, 460, 0.12, 0.1),
  golfer: v => { burst('lowpass', 900, 120, 1, 0.22, 1.1 * v); yell(0.45 * v, 0.8 + Math.random() * 0.7); for (let i = 0; i < 6; i++) tone('sine', 1800 + Math.random() * 1800, 1500, 0.09, 0.07 * v, 0.12 + Math.random() * 0.6); }, fore: v => yell(0.2 * v, 0.75 + Math.random() * 0.5, 1),
  splash: v => { burst('lowpass', 2400, 250, 0.7, 0.9, 1 * v); burst('bandpass', 900, 300, 1, 0.5, 0.5 * v, 0.08); }, bump: v => { burst('lowpass', 500, 80, 1.5, 0.16, clamp(v / 6, 0.3, 1)); tone('square', 150, 70, 0.1, 0.12); }, crash: v => { burst('lowpass', 1400, 90, 1, 0.35, clamp(v / 8, 0.4, 1.3)); tone('square', 220, 60, 0.2, 0.12); },
  clang: () => { burst('bandpass', 900, 700, 6, 0.2, 0.7); tone('triangle', 330, 300, 0.2, 0.2); }, land: a => { burst('lowpass', 260, 60, 1.4, 0.2, clamp(a * 0.9, 0.2, 1.1)); for (let i = 0; i < 4; i++) tone('sine', 2400 + Math.random() * 1500, 2200, 0.06, 0.04, 0.03 + Math.random() * 0.2); }, rustle: () => burst('highpass', 2500, 4000, 0.5, 0.25, 0.25),
  swing: v => { burst('bandpass', 800, 2600, 2, 0.13, 0.12 * v); tone('sine', 1500, 900, 0.05, 0.2 * v, 0.1); }, bird: () => { const f = 2600 + Math.random() * 1600, n = 2 + (Math.random() * 4 | 0); for (let i = 0; i < n; i++) tone('sine', f, f * (0.8 + Math.random() * 0.5), 0.07, 0.022, i * 0.11); },
  finish: good => { (good ? [523, 659, 784, 1047, 784, 1047] : [440, 415, 392, 370]).forEach((f, i) => { tone('triangle', f, f, 0.32, 0.22, i * 0.13); tone('square', f / 2, f / 2, 0.25, 0.05, i * 0.13); }); if (good) burst('bandpass', 1300, 1000, 0.5, 2.4, 0.5); }, click: () => tone('triangle', 700, 900, 0.06, 0.12), unlock: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone('triangle', f, f, 0.4, 0.18, 0.4 + i * 0.1)),
};

/* a four-piece band that writes itself a different tune for every cup */
const PROG = [[0, 5, 7, 0], [0, 9, 5, 7], [0, 7, 9, 5], [0, 4, 5, 7], [0, 5, 2, 7]], MAJ = [0, 2, 4, 5, 7, 9, 11], MINQ = { 2: 1, 4: 1, 9: 1 };
const hz = m => 440 * Math.pow(2, (m - 69) / 12);
export function music(cup, calm) {
  if (!AC) return; const key = cup + '|' + (calm ? 1 : 0); if (seq?.key === key) return; stopMusic(); const R = rng(cup * 91 + 13), root = 55 + [0, 5, 2, 9, 7, 4, 10, 3][cup % 8], pr = PROG[cup % PROG.length], bpm = calm ? 96 : 132 + cup * 3, st = 60 / bpm / 4, pent = [0, 2, 4, 7, 9, 12, 14, 16];
  const motif = () => { let p = 3; return Array.from({ length: 16 }, (_, i) => { if (R() < (i % 4 === 0 ? 0.15 : i % 2 ? 0.68 : 0.42)) return null; p = clamp(p + ((R() * 5) | 0) - 2, 0, 7); return pent[p]; }); }; const A = motif(), B = motif(), C = motif(), form = [A, B, A, C];
  const hit = (type, m, t, d, v, to = MU) => { const o = AC.createOscillator(), g = gain(0, to); o.type = type; o.frequency.value = hz(m); o.connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.start(t); o.stop(t + d + 0.02); };
  const nz = (t, f, d, v) => { const n = AC.createBufferSource(); n.buffer = NB; const b = filt('highpass', f, 0.7), g = gain(0, MU); n.connect(b); b.connect(g); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); n.start(t, Math.random()); n.stop(t + d + 0.02); };
  let i = 0, next = AC.currentTime + 0.08; const tick = () => { if (AC.state !== 'running') { next = AC.currentTime + 0.1; return; } if (next < AC.currentTime - 0.3) next = AC.currentTime + 0.05; while (next < AC.currentTime + 0.25) { const s = i % 16, bar = (i / 16) | 0, ch = pr[bar % 4], mn = MINQ[ch], t = next + (s % 2 ? st * 0.18 : 0), tri = [0, mn ? 3 : 4, 7];
    if (s % 8 === 0 || (s === 6 && !calm) || s === 14) { hit('triangle', root - 24 + ch + (s === 14 ? 7 : 0), t, 0.28, 0.42); hit('sine', root - 24 + ch, t, 0.22, 0.3); } if ([2, 6, 10, 13].includes(s) || (!calm && s === 4)) tri.forEach((n, k) => hit('triangle', root + ch + n, t + k * 0.012, 0.16, 0.13)); const mel = form[(bar >> 1) % 4][(s + (bar % 2 ? 8 : 0)) % 16]; if (mel != null && (!calm || s % 2 === 0)) { hit('sine', root + 12 + mel, t, 0.34, 0.24); hit('sine', root + 36 + mel, t, 0.07, 0.07); } if (!calm) { if (s % 8 === 0) { const o = AC.createOscillator(), g = gain(0.6, MU); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16); o.connect(g); o.start(t); o.stop(t + 0.18); } if (s % 8 === 4) nz(t, 1500, 0.12, 0.2); } nz(t, 7000, 0.035, s % 4 === 2 ? 0.09 : 0.04); next += st; i++; } };
  seq = { key, id: setInterval(tick, 60) }; tick();
}
export function stopMusic() { if (seq) { clearInterval(seq.id); seq = null; } }
