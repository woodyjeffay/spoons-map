// GET /api/entry?id=...  -> one entry's pubs, so the map can show their territory.
import { redis, BOARD, entryKey, limit, clientIp, send, ID_RE } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return send(res, 405, { error: 'Use GET.' }); }
  const id = String(req.query.id || '');
  if (!ID_RE.test(id)) return send(res, 400, { error: 'Bad id.' });
  if (!(await limit.read.limit(clientIp(req))).success) return send(res, 429, { error: 'Slow down a little.' });

  // values come back as an array in the order asked for
  const [fields, rank] = await Promise.all([redis.hmget(entryKey(id), 'name', 'n', 'km2', 'v'), redis.zrevrank(BOARD, id)]);
  const [name, n, km2, v] = fields || [];
  if (!name) return send(res, 404, { error: 'No such entry.' });
  return send(res, 200, {
    id, name, n: Number(n), km2: Number(km2), rank: rank == null ? null : Number(rank) + 1,
    visits: String(v || '').split(',').filter(Boolean),
  }, 'public, s-maxage=15, stale-while-revalidate=60');
}
