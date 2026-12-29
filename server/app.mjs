import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { config } from './config.mjs';
import { AppError } from './errors.mjs';
import { validateGenerateRequest } from './validate.mjs';
import { generateFull, generateLetterPolish, generateSection } from './ai.mjs';
import { createRateLimiter } from './rateLimit.mjs';
import { createShareStore, shareRouter } from './shares.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function logEvent(event) {
  console.log(JSON.stringify(event));
}

const CSP = [
  "default-src 'self'",
  "img-src 'self' blob: data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval' blob:",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "connect-src 'self' blob: data:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

function formatWait(seconds) {
  if (seconds < 90) return `${seconds} 秒`;
  return `${Math.ceil(seconds / 60)} 分钟`;
}

function originAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  if (config.allowedOrigins.includes(origin)) return true;
  try {
    const url = new URL(origin);
    return url.host === req.headers.host;
  } catch {
    return false;
  }
}

export function createApp(options = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy ? 1 : false);

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Content-Security-Policy', CSP);
    if (req.secure) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // CORS is only opened for explicitly allow-listed origins. Same-origin calls need none.
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Vary', 'Origin');
      if (config.allowedOrigins.includes(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  const shares = options.shares ?? createShareStore(process.env.SHARE_DB || '.annual-data/shares.sqlite');
  app.use('/api/shares', shareRouter(originAllowed, shares));
  app.use('/api', express.json({ limit: '256kb' }));

  app.get('/api/health', (req, res) => {
    const commit = process.env.RENDER_GIT_COMMIT;
    res.json({
      ok: true,
      ...(commit && /^[a-f0-9]{40}$/.test(commit) ? { commit } : {}),
      aiConfigured: !config.ai.mock && Boolean(config.ai.apiKey),
    });
  });

  const limiter =
    options.limiter ??
    createRateLimiter(options.limits ?? config.limits);

  app.post('/api/generate', async (req, res) => {
    const startedAt = Date.now();
    const requestId = randomBytes(6).toString('hex');
    let mode = 'unknown';
    try {
      if (!originAllowed(req)) {
        throw new AppError('FORBIDDEN_ORIGIN', 403, '仅本站页面可以发起生成请求。');
      }

      const checked = validateGenerateRequest(req.body);
      if (!checked.ok) {
        throw new AppError(checked.code, 400, checked.message);
      }
      const { value } = checked;
      mode = value.mode;

      const limit = limiter.check(req.ip || req.socket.remoteAddress || 'unknown');
      if (!limit.allowed) {
        if (limit.scope === 'global-day') {
          const error = new AppError(
            'GLOBAL_LIMITED',
            503,
            '今天的站点生成额度已经用完，请明天再来。你的草稿仍保存在本机。',
            { retryAfter: limit.retryAfter },
          );
          throw error;
        }
        const message =
          limit.scope === 'ip-day'
            ? '你今天的生成次数已达上限，请明天再试。你的草稿仍保存在本机。'
            : `生成得有点频繁，请在 ${formatWait(limit.retryAfter)} 后再试。`;
        const error = new AppError('RATE_LIMITED', 429, message, {
          retryAfter: limit.retryAfter,
        });
        throw error;
      }

      let result;
      if (value.mode === 'full') {
        result = await generateFull({ input: value.input, style: value.style });
      } else if (value.mode === 'section') {
        result = await generateSection(value);
      } else {
        result = await generateLetterPolish({ text: value.text });
      }

      logEvent({
        event: 'generate',
        requestId,
        mode,
        status: 200,
        durationMs: Date.now() - startedAt,
      });

      if (value.mode === 'full') {
        res.json({ ok: true, report: result, requestId });
      } else if (value.mode === 'section') {
        res.json({ ok: true, section: result, requestId });
      } else {
        res.json({ ok: true, letter: result, requestId });
      }
    } catch (error) {
      const isAppError = error instanceof AppError;
      const status = isAppError ? error.status : 500;
      const code = isAppError ? error.code : 'INTERNAL_ERROR';
      const message = isAppError
        ? error.publicMessage
        : '服务器开小差了，请稍后重试。你的内容仍然保留在本机。';

      if (isAppError) {
        if (error.retryAfter) res.setHeader('Retry-After', String(error.retryAfter));
      } else {
        // Never log request bodies, prompts, responses, or user content.
        logEvent({
          event: 'generate_error',
          requestId,
          mode,
          status,
          code,
          errorName: error?.name || 'Error',
          stack: config.dev ? error?.stack : undefined,
        });
      }

      logEvent({
        event: 'generate',
        requestId,
        mode,
        status,
        code,
        durationMs: Date.now() - startedAt,
      });

      res.status(status).json({
        ok: false,
        code,
        error: message,
        requestId,
        ...(isAppError && error.retryAfter ? { retryAfter: error.retryAfter } : {}),
      });
    }
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ ok: false, code: 'NOT_FOUND', error: '接口不存在。' });
  });

  if (!config.dev) {
    const distDir = path.resolve(__dirname, '..', 'dist');
    const indexFile = path.join(distDir, 'index.html');

    app.use(
      express.static(distDir, {
        index: false,
        setHeaders(res, filePath) {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          }
        },
      }),
    );

    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      if (req.path.startsWith('/api')) return next();
      if (path.extname(req.path)) return res.status(404).end();
      if (!fs.existsSync(indexFile)) {
        return res.status(503).type('text/plain').send('前端尚未构建，请先运行 pnpm build。');
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.sendFile(indexFile);
    });
  }

  // JSON parser / static file errors and other unexpected failures.
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({
        ok: false,
        code: 'PAYLOAD_TOO_LARGE',
        error: '内容太大了，请精简后再试。',
      });
    }
    if (error?.type === 'entity.parse.failed' || error instanceof SyntaxError) {
      return res.status(400).json({
        ok: false,
        code: 'BAD_JSON',
        error: '请求内容格式有误，请刷新页面后重试。',
      });
    }
    logEvent({
      event: 'server_error',
      name: error?.name || 'Error',
      stack: config.dev ? error?.stack : undefined,
    });
    return res.status(500).json({
      ok: false,
      code: 'INTERNAL_ERROR',
      error: '服务器开小差了，请稍后重试。',
    });
  });

  return app;
}
