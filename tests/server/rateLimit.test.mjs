import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateLimiter } from '../../server/rateLimit.mjs';

test('per-IP window blocks and resets after the window', () => {
  let now = Date.UTC(2026, 0, 1, 0, 0, 0);
  const limiter = createRateLimiter(
    {
      perIpWindowLimit: 2,
      perIpWindowMs: 1000,
      perIpDailyLimit: 10,
      globalDailyLimit: 100,
    },
    () => now,
  );

  assert.equal(limiter.check('203.0.113.1').allowed, true);
  assert.equal(limiter.check('203.0.113.1').allowed, true);
  const blocked = limiter.check('203.0.113.1');
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.scope, 'ip-window');
  assert.ok(blocked.retryAfter >= 1);

  assert.equal(limiter.check('203.0.113.2').allowed, true);

  now += 1000;
  assert.equal(limiter.check('203.0.113.1').allowed, true);
});

test('daily per-IP and global limits reset at UTC midnight', () => {
  let now = Date.UTC(2026, 0, 1, 23, 59, 0);
  const limiter = createRateLimiter(
    {
      perIpWindowLimit: 10,
      perIpWindowMs: 60000,
      perIpDailyLimit: 2,
      globalDailyLimit: 3,
    },
    () => now,
  );

  assert.equal(limiter.check('198.51.100.10').allowed, true);
  assert.equal(limiter.check('198.51.100.10').allowed, true);
  const ipDaily = limiter.check('198.51.100.10');
  assert.equal(ipDaily.allowed, false);
  assert.equal(ipDaily.scope, 'ip-day');

  assert.equal(limiter.check('198.51.100.11').allowed, true);
  const globalBlocked = limiter.check('198.51.100.11');
  assert.equal(globalBlocked.allowed, false);
  assert.equal(globalBlocked.scope, 'global-day');

  now = Date.UTC(2026, 0, 2, 0, 1, 0);
  assert.equal(limiter.check('198.51.100.10').allowed, true);
});

test('hashed IPs are not stored as raw addresses', () => {
  const limiter = createRateLimiter(
    {
      perIpWindowLimit: 10,
      perIpWindowMs: 60000,
      perIpDailyLimit: 10,
      globalDailyLimit: 100,
    },
    () => Date.now(),
  );
  const hashed = limiter.hashIp('203.0.113.50');
  assert.notEqual(hashed, '203.0.113.50');
  assert.equal(hashed.length, 20);
  assert.notEqual(limiter.hashIp('203.0.113.50'), limiter.hashIp('203.0.113.51'));
});
