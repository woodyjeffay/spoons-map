// Shared helpers for the leaderboard API. Files starting with _ are not routes.
import { Redis } from '@upstash/redis';
import { Ratelimit } from '@upstash/ratelimit';
import { createHash, timingSafeEqual } from 'node:crypto';
import pubs from '../pubs.json' with { type: 'json' };

// The database is shared with another project, so every key lives under this prefix.
export const P = 'spoons:';
export const BOARD = P + 'lb';
export const entryKey = id => P + 'e:' + id;
export const nameKey = name => P + 'n:' + name.toLowerCase();

export const redis = new Redis({
  url: process.env.KV_REST_API_URL,
  token: process.env.KV_REST_API_TOKEN,
  automaticDeserialization: false, // keep every value a plain string
});

// Territory sizes come from the server's own copy of the data; the client's numbers are never trusted.
export const AREA = new Map(pubs.map(p => [p.id, p.a]));

export const limit = {
  write: new Ratelimit({ redis, prefix: P + 'rl:w', limiter: Ratelimit.slidingWindow(20, '10 m') }),
  create: new Ratelimit({ redis, prefix: P + 'rl:c', limiter: Ratelimit.slidingWindow(3, '1 d') }),
  read: new Ratelimit({ redis, prefix: P + 'rl:r', limiter: Ratelimit.slidingWindow(120, '1 m') }),
};

export const clientIp = req =>
  String(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || 'unknown').trim();

export const sha256 = s => createHash('sha256').update(s).digest('hex');

export function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

export const ID_RE = /^[a-f0-9]{24}$/;

// 2–24 characters: letters, numbers, spaces and . ' _ -
export function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  const n = raw.normalize('NFKC').replace(/\s+/g, ' ').trim();
  if (n.length < 2 || n.length > 24) return null;
  if (!/^[\p{L}\p{N}][\p{L}\p{N} .'_-]*$/u.test(n)) return null;
  return n;
}

// Only accept writes from pages on this same site.
export function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

export function send(res, status, body, cache = 'no-store') {
  res.setHeader('Cache-Control', cache);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.status(status).json(body);
}

// Score sorts by land first, then by pub count (always under 1000).
export const score = (km2, n) => km2 * 1000 + n;
