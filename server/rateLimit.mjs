import { createHash, randomBytes } from 'node:crypto';

function secondsUntilUtcMidnight(now) {
  const d = new Date(now);
  const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return Math.max(1, Math.ceil((next - now) / 1000));
}

function utcDay(now) {
  return new Date(now).toISOString().slice(0, 10);
}

/**
 * In-memory, privacy-friendly rate limiter.
 * - No persistent storage, no raw IP in the map (hashed with a per-process random salt).
 * - Resets on restart and at UTC midnight.
 */
export function createRateLimiter(options, nowFn = () => Date.now()) {
  const {
    perIpWindowLimit,
    perIpWindowMs,
    perIpDailyLimit,
    globalDailyLimit,
  } = options;

  const salt = randomBytes(16).toString('hex');
  const buckets = new Map();
  let global = { day: '', count: 0 };

  function hashIp(ip) {
    return createHash('sha256').update(salt).update(String(ip || 'unknown')).digest('hex').slice(0, 20);
  }

  function prune(now) {
    if (buckets.size < 5000) return;
    const day = utcDay(now);
    for (const [key, rec] of buckets) {
      if (rec.day !== day) buckets.delete(key);
    }
    if (buckets.size > 20000) buckets.clear();
  }

  function check(ip) {
    const now = nowFn();
    const day = utcDay(now);
    prune(now);

    if (global.day !== day) global = { day, count: 0 };

    const key = hashIp(ip);
    let rec = buckets.get(key);
    if (!rec) {
      rec = { windowStart: now, windowCount: 0, day, dayCount: 0 };
    }
    if (now - rec.windowStart >= perIpWindowMs) {
      rec.windowStart = now;
      rec.windowCount = 0;
    }
    if (rec.day !== day) {
      rec.day = day;
      rec.dayCount = 0;
    }

    const retryAfterWindow = Math.max(1, Math.ceil((rec.windowStart + perIpWindowMs - now) / 1000));
    const retryAfterDay = secondsUntilUtcMidnight(now);

    if (rec.windowCount >= perIpWindowLimit) {
      buckets.set(key, rec);
      return { allowed: false, scope: 'ip-window', retryAfter: retryAfterWindow };
    }
    if (rec.dayCount >= perIpDailyLimit) {
      buckets.set(key, rec);
      return { allowed: false, scope: 'ip-day', retryAfter: retryAfterDay };
    }
    if (global.count >= globalDailyLimit) {
      buckets.set(key, rec);
      return { allowed: false, scope: 'global-day', retryAfter: retryAfterDay };
    }

    rec.windowCount += 1;
    rec.dayCount += 1;
    buckets.set(key, rec);
    global.count += 1;
    return { allowed: true, remainingDay: perIpDailyLimit - rec.dayCount };
  }

  return { check, hashIp };
}
