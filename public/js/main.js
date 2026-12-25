/* Golf Cart Racing: screens, input, camera, effects and the frame loop. */
import { THREE, uTime } from './geo.js';
import { clamp, lerp, step, rng, ord, DEG } from './util.js';
import { CUPS, COURSES, RIVALS } from './courses.js';
import { CARTS, BOOSTS } from './carts.js';
import { buildTrack } from './track.js';
import { createSim, autopilot, scoreOf } from './sim.js';
import { swingAngle } from './golfers.js';
import { makeSky, makeLand } from './land.js';
import { makeScenery } from './scenery.js';
import { makePeople } from './people.js';
import { buildCart, makeWheels } from './cartmodel.js';
import * as snd from './audio.js';
import { store, fetchTable, submit } from './scores.js';

const $ = s => document.querySelector(s), body = document.body, qs = new URLSearchParams(location.search), DBG = qs.has('debug');
const coarse = matchMedia('(pointer:coarse)').matches; if (coarse) body.classList.add('touch');
const HQ = !(coarse && (navigator.hardwareConcurrency || 4) < 6);
let R; try { R = new THREE.WebGLRenderer({ canvas: $('#view'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('#loadt').textContent = 'This game needs WebGL, which is turned off or missing in this browser.'; throw e; }
let dpr = Math.min(devicePixelRatio || 1, 2); R.setPixelRatio(dpr); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.3, 3200), hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight(); scene.add(hemi, sun, sun.target); scene.fog = new THREE.Fog(0xffffff, 200, 900);
sun.castShadow = true; { const s = sun.shadow, r = 40; s.mapSize.set(HQ ? 2048 : 1024, HQ ? 2048 : 1024); Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 260 }); s.bias = -0.0006; s.normalBias = 0.05; }

/* ---------- state ---------- */
let mode = 'load', ci = 0, L = COURSES[0], T = null, S = null, W = null, carts = [], wheels = null, cartIx = Math.max(0, CARTS.findIndex(c => c.id === store.cart)), paused = false, demo = false, clock = 0, shake = 0, swingT = {};
const stars = id => { const p = store.best[id]?.place; return p ? Math.max(0, 4 - p) : 0; }, passed = id => stars(id) > 0, unlocked = i => i === 0 || !!passed(COURSES[i - 1].id) || DBG;
const cupsDone = () => { let n = 0; while (n < 8 && [0, 1, 2, 3].every(k => passed(n * 4 + k + 1))) n++; return n; }, owned = c => c.cup <= cupsDone() || DBG;
if (!owned(CARTS[cartIx])) cartIx = 0;
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

/* ---------- soft particles ---------- */
const PN = 420, pp = { x: new Float32Array(PN * 3), c: new Float32Array(PN * 4), s: new Float32Array(PN), P: Array.from({ length: PN }, () => ({ t: 1, l: 0 })), i: 0 };
const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pp.x, 3)); pg.setAttribute('col', new THREE.BufferAttribute(pp.c, 4)); pg.setAttribute('sz', new THREE.BufferAttribute(pp.s, 1));
const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 800 } }, vertexShader: 'attribute vec4 col;attribute float sz;varying vec4 c;uniform float h;void main(){c=col;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=sz*h*projectionMatrix[1][1]*.5/max(.5,-m.z);}', fragmentShader: 'varying vec4 c;void main(){vec2 p=gl_PointCoord-.5;float r=length(p)*2.;if(r>1.)discard;float a=c.a*(1.-smoothstep(.55,1.,r));gl_FragColor=vec4(c.rgb*(.86+.28*smoothstep(.6,-.6,p.y+p.x*.4)),a);\n#include <colorspace_fragment>\n}' });
const PT = new THREE.Points(pg, pm); PT.frustumCulled = false; PT.renderOrder = 6; scene.add(PT); const tc = new THREE.Color();
function puff(x, y, z, o) { const p = pp.P[pp.i = (pp.i + 1) % PN]; tc.set(o.c ?? 0xffffff); if (T.T.night && !o.lit) tc.multiplyScalar(0.34); Object.assign(p, { x, y, z, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, g: o.g || 0, t: 0, l: o.l || 0.7, s: o.s || 0.8, gr: o.gr ?? 1.6, a: o.a ?? 0.7, r: tc.r, gg: tc.g, b: tc.b }); }
function stepPuffs(dt) { pp.P.forEach((p, i) => { if (p.t >= p.l) { pp.s[i] = 0; pp.c[i * 4 + 3] = 0; return; } p.t += dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = clamp(p.t / p.l, 0, 1); pp.x[i * 3] = p.x; pp.x[i * 3 + 1] = p.y; pp.x[i * 3 + 2] = p.z; pp.s[i] = p.s * (1 + (p.gr - 1) * k); pp.c.set([p.r, p.gg, p.b, p.a * (1 - k * k)], i * 4); }); pg.attributes.position.needsUpdate = pg.attributes.col.needsUpdate = pg.attributes.sz.needsUpdate = true; }

/* ---------- boost flames and a grounding shadow for every cart ---------- */
const fg = new THREE.ConeGeometry(0.15, 1, 12, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5), flames = [0x7fd8ff, 0xffb03a].map(c => { const m = new THREE.InstancedMesh(fg, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 16); m.frustumCulled = false; m.renderOrder = 5; scene.add(m); return m; });
const O = new THREE.Object3D(); O.rotation.order = 'YXZ';

/* ---------- loading a course ---------- */
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
let loading = 0;
async function load(i, silent) {
  const my = ++loading; if (!silent) $('#load').classList.remove('off'); $('#loadt').textContent = ['Mowing the greens…', 'Raking the bunkers…', 'Filling the water hazards…', 'Waking the marshal…'][i % 4]; await nextFrame(); await nextFrame(); if (my !== loading) return false;
  if (W) { for (const w of W) { scene.remove(w.grp || w.dome); w.dispose(); } } ci = i; L = COURSES[i]; T = buildTrack(L); const th = T.T;
  const sky = makeSky(R, th), land = makeLand(T, sky), sc = makeScenery(T, HQ); scene.add(sky.dome, land.grp, sc.grp); W = [sky, land, sc]; W.sky = sky; W.sc = sc;
  scene.environment = sky.env; scene.environmentIntensity = th.night ? 0.9 : 0.55; scene.fog.color.set(th.fog[0]); scene.fog.near = th.fog[1]; scene.fog.far = th.fog[2]; hemi.color.set(th.hemi[0]); hemi.groundColor.set(th.hemi[1]); hemi.intensity = th.hemi[2]; sun.color.set(th.sunC); sun.intensity = th.sunI;
  newSim(); map0(); if (my === loading) $('#load').classList.add('off'); return true;
}
let people = null;
function newSim() {
  carts.forEach(c => { scene.remove(c.root); c.dispose(); }); if (people) { scene.remove(people.grp); people.dispose(); }
  S = createSim(T, CARTS[cartIx]); S.assist = store.assist; people = makePeople(S.golfers); scene.add(people.grp); if (!wheels) { wheels = makeWheels(40); scene.add(wheels.grp); }
  carts = [S.tk, ...S.riv].map((o, i) => { const c = buildCart(o.spec, i ? { skin: o.who.skin, shirt: o.who.shirt } : { skin: 0xf0c8a0, shirt: 0xffffff }, !i); c.o = o; c.last = o.h; scene.add(c.root); return c; });
  lastPlace = 8; cp.set(S.tk.x - Math.sin(S.tk.h) * 9, S.tk.y + 4, S.tk.z - Math.cos(S.tk.h) * 9); look.set(S.tk.x, S.tk.y + 1, S.tk.z);
}
function setMode(m) { mode = m; body.dataset.mode = m === 'done' ? 'done' : m; }

/* ---------- menu ---------- */
let cup = 0; const starHtml = n => '★'.repeat(n) + `<s>${'★'.repeat(3 - n)}</s>`;
function drawMenu() {
  $('#cups').innerHTML = CUPS.map((c, i) => `<button role="tab" aria-selected="${i === cup}" data-c="${i}" class="${unlocked(i * 4) ? '' : 'lock'}">${unlocked(i * 4) ? '' : '🔒 '}${c.name}</button>`).join('');
  $('#courses').innerHTML = [0, 1, 2, 3].map(k => { const i = cup * 4 + k, c = COURSES[i], u = unlocked(i); return `<button data-i="${i}" class="${i === ci ? 'sel' : ''}" ${u ? '' : 'disabled'}><small>${i + 1}</small><span>${c.name}</span><span class="st">${u ? starHtml(stars(c.id)) : '🔒'}</span></button>`; }).join('');
  const b = store.best[L.id]; if (L.cup === cup) $('#cdesc').innerHTML = `${L.desc} <b>${T.loop ? L.laps + ' laps' : 'One-way run'}, ${(T.len * (T.loop ? L.laps : 1) / 1609).toFixed(1)} mi.</b>${b ? ` Best ${b.score.toLocaleString()}` : ''}`; else $('#cdesc').innerHTML = `${CUPS[cup].tag}. <b>${unlocked(cup * 4) ? '' : `Finish ${CUPS[cup - 1].name} in the top three to open it.`}</b>`;
  const c = CARTS[cartIx], ok = owned(c); $('#cname').textContent = (ok ? '' : '🔒 ') + c.name; const ty = $('#ctype'); ty.textContent = c.ev ? 'Electric' : 'Gas'; ty.className = c.ev ? '' : 'gas'; $('#cblurb').textContent = ok ? c.blurb : `Unlocks when you finish the ${CUPS[c.cup - 1].name}.`; $('#cstats').innerHTML = ['Launch', 'Top speed', 'Handling', 'Off path'].map((n, i) => `<div>${n}<i><b style="width:${c.st[i] * 10}%"></b></i></div>`).join(''); $('#go').disabled = !ok || !unlocked(ci) || L.cup !== cup; $('#msound').textContent = store.sound ? '🔊' : '🔇';
}
async function select(i) { if (i === ci && T) { drawMenu(); return; } snd.sfx.click(); await load(i); drawMenu(); if (snd.ready()) snd.music(L.cup, true); }
$('#cups').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; cup = +b.dataset.c; const n = [0, 1, 2, 3].map(k => cup * 4 + k).filter(unlocked); if (n.length) select(n.find(i => !passed(COURSES[i].id)) ?? n[0]); else drawMenu(); $('#cups').querySelector('[aria-selected=true]').scrollIntoView({ inline: 'center', block: 'nearest' }); });
$('#courses').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) select(+b.dataset.i); });
function changeCart(d) { cartIx = (cartIx + d + CARTS.length) % CARTS.length; if (owned(CARTS[cartIx])) store.save('cart', CARTS[cartIx].id); snd.sfx.click(); newSim(); drawMenu(); }
$('#cprev').onclick = () => changeCart(-1); $('#cnext').onclick = () => changeCart(1); $('#go').onclick = () => race(); $('#scores').onclick = () => table(L.id); $('#mset').onclick = () => settings();
const setSound = on => { store.save('sound', on); if (on) snd.init(); snd.setMuted(!on); }; $('#msound').onclick = () => { setSound(!store.sound); if (store.sound) snd.music(L.cup, true); drawMenu(); };
function race() { if (!unlocked(ci) || !owned(CARTS[cartIx])) return; closeSheet(); if (store.sound) snd.init(); newSim(); S.start(); paused = false; setMode('race'); btn.b = btn.g = 0; knobReset(); snd.music(L.cup, false); hudSlot(); const k = $('#keys'); k.classList.remove('gone'); setTimeout(() => k.classList.add('gone'), 9000); size(); }
function toMenu() { closeSheet(); paused = false; cup = L.cup; if (!owned(CARTS[cartIx])) cartIx = Math.max(0, CARTS.findIndex(c => c.id === store.cart)); newSim(); setMode('menu'); drawMenu(); snd.music(L.cup, true); size(); }

/* ---------- sheets ---------- */
const over = $('#over'), sheet = over.firstElementChild, esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); let onClose = null;
function openSheet(html, close) { sheet.innerHTML = html; over.hidden = false; onClose = close || null; sheet.scrollTop = 0; }
function closeSheet() { over.hidden = true; onClose = null; }
over.addEventListener('click', e => { if (e.target === over && onClose) onClose(); });
const toggles = () => [['sound', 'Sound'], ['music', 'Music'], ['assist', 'Steering assist']].map(([k, n]) => `<label class="tog">${n}<input type="checkbox" data-k="${k}" ${store[k] ? 'checked' : ''}></label>`).join('');
const wireTog = () => sheet.querySelectorAll('.tog input').forEach(i => i.onchange = () => { const k = i.dataset.k; if (k === 'sound') { setSound(i.checked); if (i.checked) snd.music(L.cup, mode !== 'race'); } else store.save(k, i.checked); if (k === 'music') snd.setMusic(i.checked); if (k === 'assist') S.assist = i.checked; if (mode === 'menu') drawMenu(); });
function settings() { openSheet(`<h2>Settings</h2>${toggles()}<div class="row"><button class="btn" id="ok">Done</button></div>`, closeSheet); wireTog(); $('#ok').onclick = closeSheet; }
function pause() { if (mode !== 'race' || paused || S.mode === 'done') return; paused = true; for (const k in key) key[k] = 0; openSheet(`<h2>Paused</h2>${toggles()}<div class="row"><button class="btn alt" id="q">Clubhouse</button><button class="btn alt" id="rs">Restart</button></div><div class="row"><button class="btn" id="ok">Keep racing</button></div>`, resume); wireTog(); $('#ok').onclick = resume; $('#q').onclick = toMenu; $('#rs').onclick = race; }
function resume() { paused = false; closeSheet(); }
$('#pause').onclick = pause; document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

async function table(level, back) {
  const c = level === 'all' ? L : COURSES[level - 1]; openSheet(`<h2>High scores</h2><div class="seg"><button data-l="${c.id}" aria-pressed="${level !== 'all'}">${esc(c.name)}</button><button data-l="all" aria-pressed="${level === 'all'}">All courses</button></div><div class="tw" id="tab"><p>Fetching the board…</p></div><div class="row"><button class="btn" id="ok">${back ? 'Back' : 'Done'}</button></div>`, back || closeSheet);
  sheet.querySelectorAll('.seg button').forEach(b => b.onclick = () => table(b.dataset.l === 'all' ? 'all' : +b.dataset.l, back)); $('#ok').onclick = back || closeSheet; const el = $('#tab');
  try { const { rows } = await fetchTable(level); if (!el.isConnected) return; el.innerHTML = rows.length ? '<table>' + rows.map((r, i) => `<tr class="${r.name === store.name && store.name ? 'me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td class="n">${level === 'all' ? r.courses + (r.courses === 1 ? ' course' : ' courses') : fmt(r.time_ms / 1000)}</td><td>${(+r.score).toLocaleString()}</td></tr>`).join('') + '</table>' : '<p>Nobody has posted a score here yet. Be the first.</p>'; } catch (e) { if (el.isConnected) el.innerHTML = `<p>${esc(e.name === 'AbortError' ? 'The score table took too long to answer.' : e instanceof TypeError ? 'The score table is not reachable right now.' : e.message)}</p>`; }
}
let result = null;
function finish() {
  const p = S.finPlace, sc = S.score, before = cupsDone(), old = store.best[L.id], good = p <= 3, nb = !old || sc.total > old.score, wasPassed = passed(L.id);
  const best = { ...store.best, [L.id]: { score: Math.max(sc.total, old?.score || 0), place: Math.min(p, old?.place || 9), time: Math.min(S.time, old?.time || 1e9) } }; store.save('best', best); const after = cupsDone(), won = after > before ? CARTS.find(c => c.cup === after) : null;
  result = { r: { level: L.id, time: +S.time.toFixed(3), place: p, air: +S.air.toFixed(2), clean: !S.hitFolk, cart: CARTS[cartIx].id }, p, sc, good, nb, won, wasPassed, folk: S.hitFolk || 0, time: S.time, air: S.air, sent: null }; snd.sfx.finish(good); if (won) snd.sfx.unlock();
  setTimeout(() => { if (mode === 'race' && S.mode === 'done') showResult(); }, 2600);
}
function showResult() {
  const q = result, st = Math.max(0, 4 - q.p), last = ci === COURSES.length - 1, row = (a, b) => `<tr><td>${a}</td><td>${b.toLocaleString()}</td></tr>`; setMode('done');
  openSheet(`<h2>${q.p === 1 ? (last ? 'Club champion!' : 'You won!') : q.good ? ord(q.p) + ' place!' : ord(q.p) + ' place'}</h2><div class="stars" aria-label="${st} of 3 stars">${starHtml(st)}</div>${q.good ? '' : `<p>${q.wasPassed ? 'Beaten this time.' : 'Finish in the top three to open the next course.'}</p>`}
  <table>${row('Finish', q.sc.place)}${row(`Time, ${fmt(q.time)}`, q.sc.time)}${row(`Air, ${q.air.toFixed(1)} s`, q.sc.air)}${row(q.folk ? `Golfers flattened: ${q.folk}` : 'No golfers harmed', q.sc.clean)}<tr class="sum"><td>Score${q.nb ? ', new best' : ''}</td><td>${q.sc.total.toLocaleString()}</td></tr></table>
  ${q.won ? `<div class="new">New cart: ${q.won.name}</div>` : ''}<form class="sub"><input id="nm" maxlength="14" placeholder="Your name" aria-label="Your name" autocomplete="nickname" value="${esc(store.name)}"><button class="btn alt">Post score</button></form><p id="subm" role="status">${q.sent || ''}</p>
  <div class="row"><button class="btn alt" id="q">Clubhouse</button><button class="btn alt" id="rs">Again</button></div><div class="row"><button class="btn alt" id="hs">High scores</button>${passed(L.id) && !last ? '<button class="btn" id="nx">Next course</button>' : ''}</div>`);
  $('#q').onclick = toMenu; $('#rs').onclick = race; $('#hs').onclick = () => table(L.id, showResult); if ($('#nx')) $('#nx').onclick = async () => { closeSheet(); if (q.won && owned(q.won)) { cartIx = CARTS.indexOf(q.won); store.save('cart', q.won.id); } if (await load(ci + 1)) race(); };
  sheet.querySelector('.sub').onsubmit = async e => { e.preventDefault(); const n = $('#nm').value.trim(), m = $('#subm'), b = sheet.querySelector('.sub .btn'); if (!n) { m.textContent = 'Type a name first.'; return; } store.save('name', n); b.disabled = true; m.textContent = 'Posting…'; try { const r = await submit(q.r); store.save('name', r.name === 'Golfer' ? n : r.name); q.sent = `Posted. You are ${ord2(r.rank)} in the world on ${esc(L.name)}.`; } catch (x) { q.sent = null; m.textContent = x instanceof TypeError || x.name === 'AbortError' ? 'The score table is not reachable right now. Try again in a moment.' : x.message; b.disabled = false; return; } if (m.isConnected) m.textContent = q.sent; };
}
const ord2 = n => { const t = n % 100, u = n % 10; return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][u] || 'th'); };

/* ---------- input: the same strip, pedals and keys as ClassicTruckRace, plus a boost button ---------- */
const key = {}, btn = { g: 0, b: 0 }, pad = { on: 0, s: 0 }, ctl = { s: 0, l: 0, g: 0, b: 0 }, padEl = $('#pad'), knob = $('#knob'); let knobR = 40; new ResizeObserver(() => { knobR = Math.max(20, padEl.clientWidth / 2 - 46); }).observe(padEl);
const SR = 80; function padMove(e) { let d = e.clientX - pad.x0; if (Math.abs(d) > SR) { pad.x0 += d - Math.sign(d) * SR; d = Math.sign(d) * SR; } const u = Math.abs(d) < 5 ? 0 : (d - Math.sign(d) * 5) / (SR - 5); pad.s = 0.35 * u + 0.65 * u * Math.abs(u); }
padEl.addEventListener('pointerdown', e => { if (pad.on) return; padEl.setPointerCapture(e.pointerId); pad.id = e.pointerId; pad.x0 = e.clientX; pad.on = 1; padMove(e); padEl.classList.add('on'); e.preventDefault(); }); padEl.addEventListener('pointermove', e => { if (pad.on && e.pointerId === pad.id) padMove(e); });
const padUp = e => { if (e.pointerId === pad.id) knobReset(); }, knobReset = () => { pad.on = 0; pad.s = 0; padEl.classList.remove('on'); }; padEl.addEventListener('pointerup', padUp); padEl.addEventListener('pointercancel', padUp);
for (const [id, k] of [['gas', 'g'], ['brk', 'b']]) { const el = $('#' + id), off = () => { btn[k] = 0; el.classList.remove('on'); }; el.addEventListener('pointerdown', e => { btn[k] = 1; el.classList.add('on'); e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (_) { /* pointer already gone */ } }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(n, off); }
$('#boost').addEventListener('pointerdown', e => { e.preventDefault(); if (!paused) S.useItem(); }); document.addEventListener('contextmenu', e => { if (mode === 'race') e.preventDefault(); });
const KM = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'fwd', KeyW: 'fwd', ArrowDown: 'back', KeyS: 'back', Space: 'gas', KeyJ: 'gas', ShiftLeft: 'brake', ShiftRight: 'brake', KeyK: 'brake' };
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (mode !== 'race') return; if (e.code === 'Escape' || e.code === 'KeyP') { paused ? resume() : pause(); return; } if (paused) return; const k = KM[e.code]; if (k) { key[k] = 1; e.preventDefault(); } if (['KeyE', 'KeyB', 'KeyL', 'Enter'].includes(e.code) && !e.repeat) { S.useItem(); e.preventDefault(); } if (e.code === 'KeyR' && !e.repeat) race(); });
addEventListener('keyup', e => { const k = KM[e.code]; if (k) key[k] = 0; }); addEventListener('blur', () => { for (const k in key) key[k] = 0; });
let gpB = 0; function gamepad() { const g = navigator.getGamepads && [...navigator.getGamepads()].find(p => p && p.connected); if (!g) return null; const x = Math.abs(g.axes[0]) > 0.12 ? g.axes[0] : (g.buttons[15]?.pressed ? 1 : 0) - (g.buttons[14]?.pressed ? 1 : 0), b = g.buttons, use = b[2]?.pressed || b[3]?.pressed || b[5]?.pressed; if (use && !gpB) S.useItem(); gpB = use; return { s: x, g: b[0]?.pressed || b[7]?.value > 0.3 ? 1 : 0, b: b[1]?.pressed || b[6]?.value > 0.3 ? 1 : 0 }; }
function readInput(dt) {
  if (DBG && window.GCR.auto) { Object.assign(ctl, autopilot(S)); return; } const gp = gamepad(), kl = (key.fwd ? 1 : 0) - (key.back ? 1 : 0), ks = (key.right ? 1 : 0) - (key.left ? 1 : 0), ts = pad.on ? pad.s : ks || (gp ? gp.s : 0), r = pad.on ? 22 : gp && gp.s ? 16 : 6;
  ctl.s += (ts - ctl.s) * Math.min(1, r * dt); ctl.l += ((S.tk.air > 0.12 ? kl : 0) - ctl.l) * Math.min(1, 6 * dt); ctl.g = key.gas || key.fwd || btn.g || gp?.g ? 1 : 0; ctl.b = key.brake || key.back || btn.b || gp?.b ? 1 : 0; if (ctl.b && !key.gas && !btn.g) ctl.g = 0;
}

/* ---------- words and icons ---------- */
function pop(t, c = '') { const p = $('#pop'); p.textContent = t; p.className = c; void p.offsetWidth; p.classList.add('go'); }
let noteT = 0; function note(t) { const n = $('#note'); n.textContent = t; n.classList.add('on'); noteT = 1.6; }
const ICON = { tee: '<path d="M17 20h14l-5 7v15h-4V27z" fill="#ff5a3c"/><circle cx="24" cy="12" r="9" fill="#fff" stroke="#16331f" stroke-width="2"/>', drink: '<path d="M16 14h16l-2 28H18z" fill="#35c8ff"/><path d="M15 9h18v6H15z" fill="#16331f"/><path d="M26 19l-8 11h6l-2 8 8-11h-6z" fill="#fff"/>', driver: '<path d="M38 4l4 3-20 29-5-3z" fill="#8d99a3"/><path d="M6 33q2-7 12-5l7 6q0 9-10 9T6 33z" fill="#a35bff" stroke="#16331f" stroke-width="2"/>', gold: '<circle cx="24" cy="24" r="17" fill="#ffc933" stroke="#a36b00" stroke-width="3"/><path d="M24 12l3.6 7.6 8.4 1-6.2 5.8 1.7 8.3L24 30.6l-7.5 4.1 1.7-8.3L12 20.6l8.4-1z" fill="#fff"/>' };
function hudSlot() { const s = S.tk.slot; $('#bico').innerHTML = s.length ? ICON[s[0]] : ''; $('#boost').classList.toggle('has', !!s.length); $('#bnum').textContent = s.length > 1 ? s.length : ''; }

/* ---------- map ---------- */
let mapBg = null, mapF = null; function map0() { const c = document.createElement('canvas'), n = 220; c.width = c.height = n; const g = c.getContext('2d'); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const e = T.loop ? T.N : T.PRE + T.n; for (let i = T.PRE; i < e; i++) { x0 = Math.min(x0, T.X[i]); x1 = Math.max(x1, T.X[i]); z0 = Math.min(z0, T.Z[i]); z1 = Math.max(z1, T.Z[i]); } const k = (n - 36) / Math.max(x1 - x0, z1 - z0), ox = n / 2 + (x0 + x1) / 2 * k, oz = n / 2 + (z0 + z1) / 2 * k; mapF = (x, z) => [ox - x * k, oz - z * k]; const line = (w, s) => { g.beginPath(); for (let i = T.PRE; i < e; i += 4) g.lineTo(...mapF(T.X[i], T.Z[i])); if (T.loop) g.closePath(); g.lineWidth = w; g.strokeStyle = s; g.stroke(); }; g.lineJoin = g.lineCap = 'round'; line(15, 'rgba(12,48,26,.75)'); line(8, '#fff'); const [a, b] = mapF(...(T.loop ? [T.X[0], T.Z[0]] : [T.X[e - 1], T.Z[e - 1]])); g.fillStyle = '#e2342b'; g.fillRect(a - 7, b - 7, 14, 14); mapBg = c; }
const mg = $('#map').getContext('2d'); function drawMap() { mg.clearRect(0, 0, 220, 220); mg.drawImage(mapBg, 0, 0); for (let i = carts.length - 1; i >= 0; i--) { const o = carts[i].o, [x, y] = mapF(o.x, o.z); mg.beginPath(); mg.arc(x, y, i ? 7 : 11, 0, 7); mg.fillStyle = i ? '#' + tc.set(o.who.shirt).getHexString() : '#ffc933'; mg.fill(); mg.lineWidth = 3; mg.strokeStyle = '#16331f'; mg.stroke(); } }

/* ---------- events from the race ---------- */
const near = o => 1 / (1 + (Math.hypot(o.x - S.tk.x, o.z - S.tk.z) / 14) ** 2); let lastPlace = 8;
function splashFx(x, y, z) { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = 1.5 + Math.random() * 4; puff(x, y + 0.2, z, { c: i % 3 ? 0xdff6ff : 0x9fe0f2, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: 4 + Math.random() * 6, g: 15, l: 0.9, s: 0.5 + Math.random() * 0.6, a: 0.85, gr: 1.2 }); } }
function events() {
  for (const e of S.ev) switch (e.t) {
    case 'count': pop(e.n ? String(e.n) : 'GO!', e.n ? '' : 'y'); snd.sfx.count(e.n); break;
    case 'boost': if (e.o.me) { pop(BOOSTS[e.key].name + '!', 'y'); snd.sfx.boost(); shake = 0.35; hudSlot(); } break; case 'pad': snd.sfx.pad(); break; case 'item': e.key ? snd.sfx.item() : snd.sfx.full(); hudSlot(); if (e.key && !store.seen.includes(e.key)) { store.save('seen', [...store.seen, e.key]); note(`${BOOSTS[e.key].name}! ${coarse ? 'Tap the yellow button' : 'Press E'} to use it`); } break;
    case 'golfer': { const v = e.me ? 1 : near(e.g) * 0.7; if (v > 0.05) snd.sfx.golfer(v); if (e.me) { pop(['FORE!', 'WHOOPS!', 'SORRY!', 'PLAY THROUGH!', 'MULLIGAN!'][Math.random() * 5 | 0], 'r'); shake = 0.5; } for (let i = 0; i < 9; i++) puff(e.g.x, e.g.y + 1, e.g.z, { c: 0xffffff, vx: (Math.random() - 0.5) * 6, vy: Math.random() * 4, vz: (Math.random() - 0.5) * 6, l: 0.5, s: 0.5 }); break; }
    case 'fore': if (Math.random() < 0.6) snd.sfx.fore(near(e.g) * 1.6); break;
    case 'splash': { const v = e.o.me ? 1 : near(e); splashFx(e.x, Math.max(e.y, T.waterAt(e.x, e.z) ?? e.y), e.z); if (v > 0.05) snd.sfx.splash(v); if (e.o.me) pop('SPLASH!', 'r'); break; }
    case 'ob': pop('OUT OF BOUNDS!', 'r'); break; case 'bump': snd.sfx.bump(e.v); shake = Math.max(shake, Math.min(0.5, e.v * 0.06)); break; case 'clang': snd.sfx.clang(); shake = 0.25; break;
    case 'crash': snd.sfx.crash(e.v); shake = Math.min(1, e.v * 0.08); if (e.v > 6) pop(e.tree ? 'TIMBER!' : 'KNOCK KNOCK!', 'r'); if (e.tree) for (let i = 0; i < 14; i++) puff(e.tree.x + (Math.random() - 0.5) * 3, e.tree.y + 3 + Math.random() * 2, e.tree.z + (Math.random() - 0.5) * 3, { c: T.T.leaf[i % 3], vy: -0.5, vx: Math.random() - 0.5, g: 2, l: 1.4, s: 0.22, gr: 1, a: 1 }); break;
    case 'land': snd.sfx.land(e.air); shake = Math.max(shake, Math.min(0.55, e.air * 0.35)); if (e.bad) pop('OOF!', 'r'); else if (e.air > 1.35) pop('HUGE AIR!', 'y'); else if (e.air > 0.85) pop('BIG AIR!', 'y'); for (let i = 0; i < 8; i++) puff(S.tk.x + (Math.random() - 0.5) * 2, S.tk.y + 0.15, S.tk.z + (Math.random() - 0.5) * 2, { c: dust(S.tk.ground), vx: S.tk.vx * 0.4 + (Math.random() - 0.5) * 4, vz: S.tk.vz * 0.4 + (Math.random() - 0.5) * 4, vy: 1, l: 0.6, s: 0.6 }); break;
    case 'rustle': snd.sfx.rustle(); break; case 'finish': pop(S.finPlace === 1 ? 'WINNER!' : ord(S.finPlace) + '!', 'y'); finish(); for (let i = 0; i < 130; i++) puff(S.tk.x + (Math.random() - 0.5) * 14, S.tk.y + 5 + Math.random() * 6, S.tk.z + (Math.random() - 0.5) * 14 + S.tk.vz * 0.4, { c: [0xe2342b, 0xffc933, 0x2f8dff, 0x35c86f, 0xffffff][i % 5], vx: S.tk.vx * 0.5 + Math.random() * 3, vz: S.tk.vz * 0.5 + Math.random() * 3, vy: Math.random() * 3, g: 4, l: 2.6, s: 0.2, gr: 1, a: 1 }); break;
  } S.ev.length = 0;
}
const dust = g => g === 'sand' ? T.T.sand : g === 'road' ? 0xe9e4da : T.T.dry ? 0xd9b27a : 0x8fb35c;

/* ---------- drawing carts ---------- */
function drawCarts(dt) {
  wheels.begin(); let fi = [0, 0]; carts.forEach((c, i) => {
    const o = c.o, hid = o.resp > 0; c.root.visible = !hid; if (hid) return; const fw = i ? o.v : o.fw; c.root.position.set(o.x, o.y, o.z); c.root.rotation.set(o.pg, o.h + (o.dv || 0), o.rz, 'YXZ'); if (i) { o.pitch += (clamp((c.pv ?? fw) - fw, -0.3, 0.3) * 0.5 - o.pitch) * Math.min(1, 6 * dt); c.pv = fw; }
    const idle = o.spec.ev ? 0 : Math.sin(clock * (34 + i)) * 0.004; c.body.rotation.set(o.pitch, 0, o.roll); c.body.position.y = idle + (o.off && o.air === 0 ? Math.abs(Math.sin(clock * 21)) * 0.045 * Math.min(1, fw / 9) : 0);
    // driver leans, head looks into the bend, clubs rattle on their own spring
    const w = clamp((o.w || 0) * 0.35, -0.3, 0.3); c.driver.rotation.z = w * 0.35; c.driver.position.x = w * 0.12; c.head.rotation.set(-o.pitch * 0.6, w * 1.6, w * 0.5); c.head.position.y = c.head.userData.y ?? (c.head.userData.y = c.head.position.y); c.head.position.y += clamp(-(o.vy || 0) * 0.008, -0.03, 0.05) * (o.air > 0 ? 1 : 0.4);
    const tx = clamp(-o.pitch * 1.4 + (o.air > 0 ? 0.12 : 0), -0.35, 0.35), tz = clamp(-o.roll * 1.3 - w * 0.5, -0.35, 0.35); c.cv += ((tx - c.cx) * 130 - c.cv * 5) * dt; c.cw += ((tz - (c.cz || 0)) * 130 - c.cw * 5) * dt; c.cx += c.cv * dt; c.cz = (c.cz || 0) + c.cw * dt; const bz = Math.min(1, Math.abs(fw) / 12) * 0.018; c.clubs.rotation.set(clamp(c.cx, -0.4, 0.4) + Math.sin(clock * 31 + i) * bz, 0, clamp(c.cz, -0.4, 0.4) + Math.cos(clock * 27 + i) * bz);
    for (const q of c.wheels) q.a += fw / q.r * dt; wheels.put(c, clamp(-(i ? o.steer : ctl.s) * 0.45 - (o.dv || 0) * 0.8, -0.55, 0.55));
    const b = o.bt > 0; if (b) for (const q of [-1, 1]) { O.position.set(q * 0.36, 0.42 + c.up, c.pipe[2] + 0.1); O.rotation.set(0, 0, 0); O.scale.set(1.1, 1.1, 1.3 + Math.random() * 1.2); O.updateMatrix(); const m = flames[o.spec.ev ? 0 : 1]; m.setMatrixAt(fi[o.spec.ev ? 0 : 1]++, O.matrix.premultiply(c.root.matrixWorld)); }
    if (mode === 'menu' || S.mode === 'grid') return; const s = Math.sin(o.h), k = Math.cos(o.h), far = i && near(o) < 0.03; if (far) return; const bk = (x, z) => [o.x + k * x + s * z, o.z - s * x + k * z];
    if (!o.spec.ev && Math.random() < dt * (b ? 30 : 9)) { const [x, z] = bk(0.36, c.pipe[2]); puff(x, o.y + 0.45, z, { lit: b, c: b ? 0xffa040 : 0xd6d6d6, vx: s * fw * 0.6, vz: k * fw * 0.6, vy: 0.8, l: 0.5, s: 0.22, gr: 3, a: 0.45 }); }
    if (o.spec.ev && b && Math.random() < dt * 40) { const [x, z] = bk((Math.random() - 0.5) * 0.8, c.pipe[2]); puff(x, o.y + 0.5, z, { lit: 1, c: 0x9ff0ff, vx: s * fw * 0.5, vz: k * fw * 0.5, vy: 1.5, l: 0.35, s: 0.18, gr: 0.4, a: 0.9 }); }
    const gs = i ? 'road' : o.ground, sl = Math.abs(o.dv || 0) > 0.17 || (!i && ctl.b && fw > 8), offr = gs === 'sand' || gs === 'rough'; if (o.air === 0 && Math.abs(fw) > 4 && (sl || offr) && Math.random() < dt * (gs === 'sand' ? 60 : 26)) { const [x, z] = bk(Math.random() < 0.5 ? 0.6 : -0.6, -0.95); puff(x, o.y + 0.12, z, { c: dust(gs), vx: s * fw * 0.35 + Math.random() - 0.5, vz: k * fw * 0.35 + Math.random() - 0.5, vy: gs === 'sand' ? 2.4 : 1, l: 0.7, s: gs === 'sand' ? 0.8 : 0.5, gr: 2.4, a: 0.5 }); }
  }); wheels.end(); flames.forEach((m, i) => { m.count = fi[i]; m.instanceMatrix.needsUpdate = true; });
}

/* ---------- camera ---------- */
const cp = new THREE.Vector3(), look = new THREE.Vector3(), V = new THREE.Vector3(), V2 = new THREE.Vector3(); let portrait = false, baseFov = 60, lkY = 0, airCam = 0, orb = 0.6, Wd = 1, Hh = 1;
function camera(dt) {
  const tk = S.tk, sp = Math.abs(tk.fw);
  if (mode === 'menu' || mode === 'load') { orb += dt * 0.25; const r = portrait ? 6.4 : 6.2, a = tk.h + 0.9 + Math.sin(orb * 0.6) * 0.9; cam.position.set(tk.x + Math.sin(a) * r, tk.y + 2.1, tk.z + Math.cos(a) * r); cam.position.y = Math.max(cam.position.y, T.H(cam.position.x, cam.position.z) + 0.8); V.set(tk.x, tk.y + (portrait ? -0.9 : 0.9), tk.z); if (!portrait) { const s = 1.5; V.x -= Math.cos(a) * -s; V.z += Math.sin(a) * -s; } cam.lookAt(V); fov(portrait ? 60 : 46); return; }
  if (S.mode === 'done') { orb += dt * 0.5; const a = tk.h + Math.PI * 0.8 + orb; V.set(tk.x + Math.sin(a) * 8, tk.y + 3.2, tk.z + Math.cos(a) * 8); cp.lerp(V, 1 - Math.exp(-2.5 * dt)); look.lerp(V2.set(tk.x, tk.y + (portrait ? 0 : 1), tk.z), 1 - Math.exp(-6 * dt)); }
  else { const f0 = Math.sin(tk.h), f1 = Math.cos(tk.h), big = tk.air > 0.45 ? 1 : 0; airCam += (big - airCam) * Math.min(1, 2.5 * dt); const back = (portrait ? 7.8 : 6.4) + airCam * 2.4, up = (portrait ? 4.5 : 2.9) + Math.min(sp, 40) * 0.03 + airCam * 1.5, ah = (portrait ? 5 : 4.5) + Math.min(sp, 40) * 0.3; V.set(tk.x - f0 * back, tk.y + up, tk.z - f1 * back); cp.lerp(V, 1 - Math.exp(-(sp > 5 ? 7 : 5) * dt)); const lx = tk.x + f0 * ah, lz = tk.z + f1 * ah; lkY += (clamp(T.H(lx, lz) - tk.y, -4, 2) * 0.5 * (1 - airCam) - lkY) * Math.min(1, 3 * dt); look.set(lx, tk.y + (portrait ? -0.9 : 0.9) + lkY, lz); orb = 0; }
  const gy = T.H(cp.x, cp.z) + 1.1; if (cp.y < gy) cp.y = gy; cam.position.copy(cp); if (shake > 0.01) { cam.position.x += (Math.random() - 0.5) * shake * 0.6; cam.position.y += (Math.random() - 0.5) * shake * 0.6; } shake *= Math.exp(-5 * dt); cam.lookAt(look); fov(baseFov + Math.min(16, sp * 0.4) + (tk.bt > 0 ? 9 : 0) + airCam * 4, dt);
}
function fov(f, dt) { if (dt) f = cam.fov + (f - cam.fov) * Math.min(1, 5 * dt); if (Math.abs(cam.fov - f) > 0.02) { cam.fov = f; cam.updateProjectionMatrix(); } }
const lc = $('#lines'), lx = lc.getContext('2d'); let drew = false;
function speedLines(v, b) { if (drew) { lx.clearRect(0, 0, Wd, Hh); drew = false; } if (mode !== 'race' || (v < 25 && !b)) return; drew = true; const a = b ? 0.55 : Math.min(0.32, (v - 25) / 22), cx = Wd / 2, cy = Hh * 0.45, M = Math.hypot(Wd, Hh) / 2; lx.strokeStyle = `rgba(255,255,255,${a})`; lx.lineWidth = 2; lx.beginPath(); for (let i = 0; i < (b ? 38 : 22); i++) { const t = Math.random() * 6.283, r = M * (0.55 + Math.random() * 0.25); lx.moveTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r); lx.lineTo(cx + Math.cos(t) * M * 1.05, cy + Math.sin(t) * M * 1.05); } lx.stroke(); }
function size() { Wd = innerWidth; Hh = innerHeight; R.setPixelRatio(dpr); R.setSize(Wd, Hh, false); const a = Wd / Hh; cam.aspect = a; portrait = a < 0.95; baseFov = clamp(2 * Math.atan(Math.tan(33 * DEG) / a) / DEG, 52, 78); cam.fov = baseFov; cam.updateProjectionMatrix(); lc.width = Wd; lc.height = Hh; pm.uniforms.h.value = Hh * dpr; } addEventListener('resize', size);

/* ---------- frame ---------- */
let hudT = 0, birdT = 3; const tx = {}, put = (id, v) => { if (tx[id] !== v) { tx[id] = v; $(id).innerHTML = v; } };
function frame(dt) {
  clock += dt; uTime.value = clock; if (!S) return;
  if (!paused) { if (mode === 'race') readInput(dt); else if (mode === 'menu') { ctl.s = Math.sin(clock * 0.5) * 0.5; ctl.g = ctl.b = ctl.l = 0; } const n = Math.max(1, Math.ceil(dt / (1 / 90))); for (let i = 0; i < n; i++) S.step(dt / n, ctl); events(); stepPuffs(dt); drawCarts(dt); }
  camera(dt); const tk = S.tk, sp = Math.abs(tk.fw), d = W.sky.sun; cam.getWorldDirection(V); people.update(cam.position.x, cam.position.z, V.x, V.z); W.sc.update(S, clock); W.sky.dome.position.set(cam.position.x, 0, cam.position.z);
  { const g = 80 / sun.shadow.mapSize.x * 4, fx = mode === 'race' ? 16 : 0, x = Math.round((tk.x + Math.sin(tk.h) * fx) / g) * g, z = Math.round((tk.z + Math.cos(tk.h) * fx) / g) * g; sun.target.position.set(x, tk.y, z); sun.position.set(x + d.x * 120, tk.y + d.y * 120, z + d.z * 120); }
  if (mode === 'race') {
    if (S.place !== lastPlace && S.mode === 'race') lastPlace = S.place; const q = S.finPlace || S.place, o = ord(q); put('#place', q + '<sup>' + o.slice(-2) + '</sup>'); $('#place').classList.toggle('p1', q === 1); put('#lap', T.loop ? `Lap ${S.lap || 1} of ${L.laps}` : 'One-way run'); put('#time', fmt(S.time)); put('#spd b', String(Math.round(sp * 2.237))); $('#prog').style.width = clamp(tk.p / S.total, 0, 1) * 100 + '%'; knob.style.transform = `translateX(${ctl.s * knobR}px)`; if ((hudT -= dt) < 0) { hudT = 0.08; drawMap(); if (tk.slot.length !== hudN) { hudN = tk.slot.length; hudSlot(); } }
    if (noteT > 0 && (noteT -= dt) <= 0) $('#note').classList.remove('on');
  }
  speedLines(sp, tk.bt > 0);
  if (snd.ready()) {
    let nr = null, nd = 1e9; for (const r of S.riv) { const q = Math.hypot(r.x - tk.x, r.z - tk.z); if (q < nd) { nd = q; nr = r; } } const on = paused ? 0 : 1, race = mode === 'race';
    snd.engine({ ev: tk.spec.ev, u: sp / tk.spec.top, load: race ? ctl.g : 0, on: on * (race ? 1 : 0.35), boost: tk.bt > 0, rev: nr.spec.ev, ru: nr.v / nr.spec.top, rv: on * (race ? 1 / (1 + nd / 9) : 0), skid: on * (race && tk.air === 0 && tk.ground === 'road' ? clamp((Math.abs(tk.dv) - 0.16) * 0.5 + (Math.abs(tk.lt) - 2.5) / 16, 0, 0.2) : 0), wind: on * (race ? clamp((sp - 14) / 200, 0, 0.12) + (tk.air > 0.2 ? 0.04 : 0) : 0) });
    if ((birdT -= dt) < 0) { birdT = 2 + Math.random() * 6; if (!paused && !T.T.night) snd.sfx.bird(); } for (const g of S.golfers) if (g.kind === 'swing' && !g.down && Math.abs(g.x - tk.x) < 40) { const a = (S.clock + g.ph) % 5.2, l = swingT[g.look] || 0; if (l < 2.86 && a >= 2.86 && a - l < 0.5) snd.sfx.swing(near(g)); swingT[g.look] = a; }
  }
}
let hudN = 0, last = performance.now(), slow = 0, frames = 0, acc = 0;
function loop(now) {
  requestAnimationFrame(loop); let dt = Math.min(0.05, (now - last) / 1000); acc += now - last; last = now; if (DBG && window.GCR.manual) return; frame(dt); if (S) R.render(scene, cam);
  if (++frames >= 60) { const ms = acc / frames; frames = 0; acc = 0; if (!document.hidden && mode === 'race' && !paused) { slow = ms > 21 ? slow + 1 : 0; if (slow >= 2) { slow = 0; if (dpr > 1) { dpr = Math.max(1, dpr - 0.35); size(); } else if (sun.shadow.mapSize.x > 1024) { sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; } } } }
}
if (DBG) window.GCR = { S: () => S, T: () => T, load, race, frame, render: () => R.render(scene, cam), info: () => R.info, cam, scene, setCart: i => { cartIx = i; newSim(); }, toMenu, finish, store, THREE, setCup: c => { cup = c; drawMenu(); } };

/* ---------- start ---------- */
(async () => {
  let i = 0; while (i < COURSES.length - 1 && passed(COURSES[i].id)) i++; const w = +qs.get('course'); if (w >= 1 && w <= 32 && unlocked(w - 1)) i = w - 1; cup = COURSES[i].cup; size(); try { await document.fonts.load('700 40px Fredoka'); } catch (e) { /* fall back to the system font */ } await load(i); drawMenu(); setMode('menu'); size(); requestAnimationFrame(loop);
  const a = $('#ask'); a.hidden = false; const done = on => { a.hidden = true; setSound(on); snd.setMusic(store.music); if (on) snd.music(L.cup, true); drawMenu(); $('#go').focus({ preventScroll: true }); }; $('#snd1').onclick = () => done(true); $('#snd0').onclick = () => done(false); $(store.sound ? '#snd1' : '#snd0').focus({ preventScroll: true });
})();
