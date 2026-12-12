// GET /api/leaderboard  -> the top 100 entries, largest territory first.
import { redis, BOARD, entryKey, limit, clientIp, send } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return send(res, 405, { error: 'Use GET.' }); }
  if (!(await limit.read.limit(clientIp(req))).success) return send(res, 429, { error: 'Slow down a little.' });

  const ids = await redis.zrange(BOARD, 0, 99, { rev: true });
  const tx = redis.multi();
  for (const id of ids) tx.hmget(entryKey(id), 'name', 'n', 'km2');
  tx.zcard(BOARD);
  const out = ids.length ? await tx.exec() : [await redis.zcard(BOARD)];
  const total = Number(out[out.length - 1]);
  const rows = ids.map((id, i) => {
    const [name, n, km2] = out[i] || [];
    return { rank: i + 1, id, name: name || '', n: Number(n) || 0, km2: Number(km2) || 0 };
  }).filter(r => r.name);

  return send(res, 200, { total, rows }, 'public, s-maxage=10, stale-while-revalidate=30');
}
