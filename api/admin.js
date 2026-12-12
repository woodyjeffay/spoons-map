// DELETE /api/admin?id=...  with header  Authorization: Bearer <ADMIN_TOKEN>
// Removes an entry (for offensive names or obvious junk). ADMIN_TOKEN is a Vercel env var.
import { redis, BOARD, entryKey, nameKey, send, safeEqual, ID_RE, limit, clientIp } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'DELETE') { res.setHeader('Allow', 'DELETE'); return send(res, 405, { error: 'Use DELETE.' }); }
  if (!(await limit.write.limit('admin:' + clientIp(req))).success) return send(res, 429, { error: 'Slow down.' });
  const want = process.env.ADMIN_TOKEN;
  const got = String(req.headers.authorization || '').replace(/^Bearer /, '');
  if (!want || want.length < 20 || !safeEqual(got, want)) return send(res, 401, { error: 'Not allowed.' });

  const id = String(req.query.id || '');
  if (!ID_RE.test(id)) return send(res, 400, { error: 'Bad id.' });
  const name = await redis.hget(entryKey(id), 'name');
  const tx = redis.multi();
  tx.zrem(BOARD, id);
  tx.del(entryKey(id));
  await tx.exec();
  if (name && (await redis.get(nameKey(name))) === id) await redis.del(nameKey(name));
  return send(res, 200, { removed: id, name });
}
