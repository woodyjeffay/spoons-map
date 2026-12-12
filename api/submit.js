// POST /api/submit  { name, visits: [pubId...], id?, token? }
// Creates or updates a leaderboard entry. A new entry gets a secret token, which only
// its creator's browser holds; updates must present it. Totals are computed here.
import { randomBytes } from 'node:crypto';
import {
  redis, AREA, BOARD, entryKey, nameKey, limit, clientIp, sha256, safeEqual, ID_RE,
  cleanName, sameOrigin, send, score,
} from './_lib.js';

const MAX_BODY = 16 * 1024;

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { error: 'Use POST.' }); }
  if (!sameOrigin(req)) return send(res, 403, { error: 'Submissions are only accepted from the map itself.' });
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) return send(res, 415, { error: 'Send JSON.' });
  if (Number(req.headers['content-length'] || 0) > MAX_BODY) return send(res, 413, { error: 'Too much data.' });

  const ip = clientIp(req);
  if (!(await limit.write.limit(ip)).success) return send(res, 429, { error: 'Too many updates. Try again in a few minutes.' });

  const b = req.body;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return send(res, 400, { error: 'Bad request.' });

  const name = cleanName(b.name);
  if (!name) return send(res, 400, { error: "Pick a name of 2–24 letters or numbers (spaces and . ' _ - are fine)." });

  if (!Array.isArray(b.visits) || b.visits.length > AREA.size * 2) return send(res, 400, { error: 'Bad list of pubs.' });
  const ids = [...new Set(b.visits.filter(v => typeof v === 'string' && AREA.has(v)))];
  if (!ids.length) return send(res, 400, { error: 'Mark at least one pub as visited first.' });
  const n = ids.length;
  const km2 = ids.reduce((s, id) => s + AREA.get(id), 0);

  let id, token = null, isNew = false;
  if (b.id != null) {
    if (typeof b.id !== 'string' || !ID_RE.test(b.id) || typeof b.token !== 'string' || b.token.length > 100)
      return send(res, 403, { error: 'That entry could not be updated.' });
    const stored = await redis.hget(entryKey(b.id), 'tok');
    if (!stored || !safeEqual(stored, sha256(b.token))) return send(res, 403, { error: 'That entry could not be updated.' });
    id = b.id;
  } else {
    if (!(await limit.create.limit(ip)).success) return send(res, 429, { error: 'Too many new entries from your connection today.' });
    id = randomBytes(12).toString('hex');
    token = randomBytes(24).toString('base64url');
    isNew = true;
  }

  // One entry per name (case-insensitive), so nobody can pose as someone else.
  const nk = nameKey(name);
  const got = await redis.set(nk, id, { nx: true });
  if (got !== 'OK' && (await redis.get(nk)) !== id) return send(res, 409, { error: 'Someone already has that name. Try another.' });

  const now = String(Date.now());
  if (!isNew) {
    const old = await redis.hget(entryKey(id), 'name');
    if (old && old.toLowerCase() !== name.toLowerCase() && (await redis.get(nameKey(old))) === id) await redis.del(nameKey(old));
  }
  const fields = { name, v: ids.join(','), n: String(n), km2: String(km2), updated: now };
  if (isNew) Object.assign(fields, { tok: sha256(token), created: now });

  const tx = redis.multi();
  tx.hset(entryKey(id), fields);
  tx.zadd(BOARD, { score: score(km2, n), member: id });
  tx.zrevrank(BOARD, id);
  tx.zcard(BOARD);
  const out = await tx.exec();
  const rank = Number(out[2]) + 1, total = Number(out[3]);

  return send(res, isNew ? 201 : 200, { id, ...(token ? { token } : {}), name, n, km2, rank, total });
}
