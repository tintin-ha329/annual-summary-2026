import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const args = process.argv.slice(2);
const dev = args.includes('--dev');

function intEnv(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export const config = {
  dev,
  port: dev ? 8787 : intEnv('PORT', 3000),
  host: (process.env.HOST || '0.0.0.0').trim(),
  trustProxy: process.env.TRUST_PROXY === '1',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  ai: {
    mock: process.env.MOCK_AI === '1',
    apiKey: (process.env.DEEPSEEK_API_KEY || '').trim(),
    baseUrl: (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, ''),
    model: (process.env.DEEPSEEK_MODEL || 'deepseek-flash').trim(),
    timeoutMs: intEnv('AI_TIMEOUT_MS', 120000),
  },
  limits: {
    perIpWindowLimit: intEnv('PER_IP_WINDOW_LIMIT', 12),
    perIpWindowMs: intEnv('PER_IP_WINDOW_MS', 600000),
    perIpDailyLimit: intEnv('PER_IP_DAILY_LIMIT', 60),
    globalDailyLimit: intEnv('GLOBAL_DAILY_LIMIT', 400),
  },
  input: {
    minChars: 20,
    maxChars: 12000,
  },
  mockDelayMs: intEnv('MOCK_DELAY_MS', 450),
};
