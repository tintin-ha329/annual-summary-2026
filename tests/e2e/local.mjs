import { once } from 'node:events';

process.env.MOCK_AI = '1';
process.env.SHARE_DB = ':memory:';
process.env.MOCK_DELAY_MS = '350';
const { createApp } = await import('../../server/app.mjs');
const server = createApp().listen(0, '127.0.0.1');
await once(server, 'listening');
process.env.BASE_URL = 'http://127.0.0.1:' + server.address().port;
try {
  await import('./run.mjs');
  if (!process.exitCode) await import('./album.mjs');
  if (!process.exitCode) await import('./local-revision.mjs');
  if (!process.exitCode) await import('./heic.mjs');
} finally {
  server.close();
}
