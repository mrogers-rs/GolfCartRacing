/* Saved progress on this device, and the global table in Cloudflare (functions/api/scores.js). */
const get = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } }, set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: play on without saving */ } };
export const store = { best: get('gcr-best', {}), sound: get('gcr-sound', true), music: get('gcr-music', true), assist: get('gcr-assist', false), cart: get('gcr-cart', 'fairway'), name: get('gcr-name', ''), pid: get('gcr-pid', null), seen: get('gcr-seen', []), save(k, v) { this[k] = v; set('gcr-' + k, v); } };
if (!store.pid) store.save('pid', Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''));
async function call(url, o) { const c = new AbortController(), t = setTimeout(() => c.abort(), 8000); try { const r = await fetch(url, { ...o, signal: c.signal }), j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error(j?.error || 'The score table is not reachable right now.'); return j; } finally { clearTimeout(t); } }
export const fetchTable = level => call('api/scores?level=' + level);
export const submit = o => call('api/scores', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ player: store.pid, name: store.name, ...o }) });
