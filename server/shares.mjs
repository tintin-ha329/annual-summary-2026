import express from 'express';
import { randomBytes, createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { createRateLimiter } from './rateLimit.mjs';

const week = 7 * 24 * 60 * 60 * 1000;
const idPattern = /^[\w-]{24}$/;
const jpeg = z.string().max(420000).regex(/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+={0,2}$/);
const page = z.strictObject({
  title: z.string().trim().min(1).max(60),
  keywords: z.array(z.string().max(20)).max(6),
  opening: z.string().max(5000),
  cover: jpeg.nullable(),
  sections: z.array(z.strictObject({
    heading: z.string().max(80), body: z.string().max(8000), images: z.array(jpeg).max(12),
  })).min(1).max(8),
  closing: z.string().max(5000),
  futureMessage: z.string().max(5000),
}).refine(data => data.sections.reduce((n, s) => n + s.images.length, data.cover ? 1 : 0) <= 12);

function digest(key) {
  return createHash('sha256').update(key).digest('hex');
}

export function createShareStore(filename, now = Date.now) {
  if (filename !== ':memory:') mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS snapshots (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, expires INTEGER NOT NULL, data TEXT NOT NULL, bytes INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS expires_idx ON snapshots(expires);`);
  const prune = () => db.prepare('DELETE FROM snapshots WHERE expires <= ?').run(now());
  prune();
  const timer = setInterval(prune, 3600000);
  timer.unref();
  return {
    create(snapshot) {
      prune();
      const data = JSON.stringify(snapshot);
      const bytes = Buffer.byteLength(data);
      const used = db.prepare('SELECT coalesce(sum(bytes),0) AS used FROM snapshots').get().used;
      if (used + bytes > 512 * 1024 * 1024) return null;
      const id = randomBytes(18).toString('base64url');
      const key = randomBytes(32).toString('base64url');
      const expires = now() + week;
      db.prepare('INSERT INTO snapshots VALUES (?, ?, ?, ?, ?)').run(id, digest(key), expires, data, bytes);
      return { id, key, expires };
    },
    read(id) {
      const row = db.prepare('SELECT data, expires FROM snapshots WHERE id = ? AND expires > ?').get(id, now());
      return row && { snapshot: JSON.parse(row.data), expires: row.expires };
    },
    revoke(id, key) {
      return db.prepare('DELETE FROM snapshots WHERE id = ? AND owner = ?').run(id, digest(key)).changes === 1;
    },
    close() { clearInterval(timer); db.close(); },
  };
}

export function shareRouter(originAllowed, store) {
  const router = express.Router();
  const limit = createRateLimiter({
    perIpWindowLimit: 8, perIpWindowMs: 600000, perIpDailyLimit: 30, globalDailyLimit: 500,
  });
  const missing = res => res.status(404).json({ error: '链接不存在、已过期或已撤销。' });
  router.use((req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (!originAllowed(req)) return res.status(403).json({ error: '请从本站操作。' });
    next();
  });
  router.post('/', (req, res, next) => {
    const quota = limit.check(req.ip);
    if (!quota.allowed) return res.status(429).json({ error: '创建过于频繁，请稍后再试。' });
    next();
  }, express.json({ limit: '3mb' }), (req, res) => {
    const parsed = page.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: '请检查标题和正文，或取消分享照片后再试。' });
    const receipt = store.create(parsed.data);
    if (!receipt) return res.status(503).json({ error: '分享空间暂满，请稍后再试。' });
    res.status(201).json(receipt);
  });
  router.get('/:id', (req, res) => {
    const item = idPattern.test(req.params.id) && store.read(req.params.id);
    return item ? res.json(item) : missing(res);
  });
  router.post('/:id/revoke', express.json({ limit: '1kb' }), (req, res) => {
    if (!idPattern.test(req.params.id) || typeof req.body?.key !== 'string' ||
        !store.revoke(req.params.id, req.body.key)) return missing(res);
    return res.status(204).end();
  });
  return router;
}
