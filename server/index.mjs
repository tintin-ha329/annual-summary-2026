import { createApp } from './app.mjs';
import { config } from './config.mjs';

const app = createApp();
if (!config.dev && config.ai.mock) {
  console.warn('[server] WARNING: MOCK_AI=1 in production mode; do not use this for the public site.');
}
if (!config.ai.mock && !config.ai.apiKey) {
  console.warn('[server] WARNING: DEEPSEEK_API_KEY is empty; /api/generate will return 503.');
}
const server = app.listen(config.port, config.host, () => {
  const mode = config.dev ? 'dev' : 'prod';
  const ai = config.ai.mock ? 'mock' : config.ai.apiKey ? 'deepseek' : 'not-configured';
  const displayHost = config.host.includes(':') ? `[${config.host}]` : config.host;
  console.log(`[server] listening on http://${displayHost}:${config.port} (${mode}, ai=${ai})`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
