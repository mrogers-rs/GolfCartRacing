/* Global high scores on Cloudflare Pages Functions + D1 (binding: DB). Schema in schema.sql.
   GET  /api/scores?level=all|1..32   top 50. "all" adds up each player's best score on every course.
   POST /api/scores {player, name, level, time, place, air, clean, cart}   keeps a player's best per course.
   The score is worked out here from the race result, never taken from the browser. */
import { COURSE_LEN } from '../../shared/course-lengths.js';

const PLACE_PTS = [5000, 3600, 2600, 1800, 1200, 800, 400, 200], LEVELS = COURSE_LEN.length, MAX_SPEED = 45; // m/s average, faster than any cart can hold
const json = (o, status = 200, cache) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': cache || 'no-store' } });
const hash = async s => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).slice(0, 16), b => b.toString(16).padStart(2, '0')).join('');
const BLOCK = /f+u+c+k|sh[i1]t|c+u+n+t|n[i1]gg|f[a4]gg|b[i1]tch|r[a4]pe|n[a4]z[i1]|wh[o0]re|sl[u]t|d[i1]ck|c[o0]ck|p[u]ssy/i;
export const cleanName = n => { const s = String(n ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} .'_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14); return !s || BLOCK.test(s.replace(/[ .'_-]/g, '')) ? 'Golfer' : s; };
export function scoreOf({ level, time, place, air, clean }) { const par = COURSE_LEN[level - 1] / 25; return Math.round((PLACE_PTS[place - 1] + Math.max(0, Math.round((par * 1.25 - time) * 60)) + Math.min(3000, Math.round(air * 120)) + (clean ? 1000 : 0)) * (1 + (level - 1) * 0.04)); }
export function validate(b) {
  if (!b || typeof b !== 'object' || !/^[0-9a-f]{32}$/.test(b.player || '')) return 'Bad request';
  if (!Number.isInteger(b.level) || b.level < 1 || b.level > LEVELS || !Number.isInteger(b.place) || b.place < 1 || b.place > 8) return 'Bad request';
  if (!Number.isFinite(b.time) || b.time < COURSE_LEN[b.level - 1] / MAX_SPEED || b.time > 1800 || !Number.isFinite(b.air) || b.air < 0 || b.air > b.time * 0.6 || !/^[a-z0-9]{1,12}$/.test(b.cart || '')) return 'That result does not add up';
  return null;
}
export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: 'The score table is not connected yet.' }, 503);
  const q = new URL(request.url).searchParams.get('level') || 'all', lv = +q; let r;
  if (q === 'all') r = await env.DB.prepare('SELECT p.name, SUM(s.score) AS score, COUNT(*) AS courses FROM scores s JOIN players p ON p.id = s.player GROUP BY s.player ORDER BY score DESC, MIN(s.created_at) LIMIT 50').all();
  else if (Number.isInteger(lv) && lv >= 1 && lv <= LEVELS) r = await env.DB.prepare('SELECT p.name, s.score, s.time_ms, s.cart FROM scores s JOIN players p ON p.id = s.player WHERE s.level = ? ORDER BY s.score DESC, s.created_at LIMIT 50').bind(lv).all();
  else return json({ error: 'Bad request' }, 400);
  return json({ rows: r.results });
}
export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: 'The score table is not connected yet.' }, 503);
  if (+(request.headers.get('content-length') || 0) > 2000) return json({ error: 'Bad request' }, 413);
  const b = await request.json().catch(() => null), bad = validate(b); if (bad) return json({ error: bad }, 400);
  const now = Date.now(), ip = await hash('gcr|' + (request.headers.get('cf-connecting-ip') || '')), id = await hash('gcr|' + b.player);
  const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM submissions WHERE ip_hash = ? AND created_at > ?').bind(ip, now - 600000).first('n'); if (n >= 40) return json({ error: 'Too many scores at once. Try again in a few minutes.' }, 429);
  const score = scoreOf(b), name = cleanName(b.name);
  await env.DB.batch([
    env.DB.prepare('INSERT INTO submissions (ip_hash, created_at) VALUES (?, ?)').bind(ip, now), env.DB.prepare('DELETE FROM submissions WHERE created_at < ?').bind(now - 3600000),
    env.DB.prepare('INSERT INTO players (id, name, created_at) VALUES (?1, ?2, ?3) ON CONFLICT(id) DO UPDATE SET name = ?2').bind(id, name, now),
    env.DB.prepare('INSERT INTO scores (player, level, score, time_ms, place, cart, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ON CONFLICT(player, level) DO UPDATE SET score = ?3, time_ms = ?4, place = ?5, cart = ?6, created_at = ?7 WHERE ?3 > scores.score').bind(id, b.level, score, Math.round(b.time * 1000), b.place, b.cart, now),
  ]);
  const rk = await env.DB.prepare('SELECT 1 + COUNT(*) AS rank FROM scores WHERE level = ?1 AND score > (SELECT score FROM scores WHERE player = ?2 AND level = ?1)').bind(b.level, id).first('rank');
  return json({ ok: true, score, name, rank: rk });
}
