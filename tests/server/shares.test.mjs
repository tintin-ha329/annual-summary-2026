import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../../server/app.mjs';
import { createShareStore } from '../../server/shares.mjs';
import { verifiedQuotes, sourcesFor } from '../../server/facts.mjs';
import { cases } from '../../eval/cases.mjs';
import { validateGenerateRequest } from '../../server/validate.mjs';

const snapshot = {
  title: '我的年报', keywords: ['阅读'], opening: '序', cover: null,
  sections: [{ heading: '一', body: '正文', images: [] }], closing: '尾声', futureMessage: '',
};

test('snapshot API rejects hidden fields and external images, enforces expiry and separate revocation keys', async t => {
  let now = 0;
  const shares = createShareStore(':memory:', () => now);
  const server = createApp({ shares }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.close(); shares.close(); });
  const root = 'http://127.0.0.1:' + server.address().port + '/api/shares';
  const post = (body, path = '', headers = {}) => fetch(root + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
  assert.equal((await post({ ...snapshot, inputFingerprint: 'private' })).status, 400);
  assert.equal((await post({ ...snapshot, cover: 'https://example.org/tracker' })).status, 400);
  assert.equal((await post(snapshot, '', { origin: 'https://untrusted.invalid' })).status, 403);
  const response = await post(snapshot);
  assert.equal(response.status, 201);
  const { id, key, expires } = await response.json();
  const link = root + '/' + id;
  const read = await fetch(link);
  assert.equal(read.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await read.json(), { snapshot, expires });
  assert.equal((await post({ key: 'wrong' }, '/' + id + '/revoke')).status, 404);
  assert.equal((await fetch(link)).status, 200);
  assert.equal((await post({ key }, '/' + id + '/revoke')).status, 204);
  assert.equal((await fetch(link)).status, 404);
  const other = await (await post(snapshot)).json();
  assert.notEqual(other.id, id);
  now = 7 * 86400000;
  assert.equal((await fetch(root + '/' + other.id)).status, 404);
});

test('all synthetic cases pass validation, verified quotes must come from their stated source', () => {
  const style = { tone: 'plain', structure: 'chronological', length: 'short' };
  for (const sample of cases) {
    const { value } = validateGenerateRequest({ mode: 'full', input: sample.input, style });
    const sources = sourcesFor(value.input);
    assert.ok(!sources.some(s => s.source === 'p1'));
    const valid = { id: 0, kind: '已发生', quote: sources[0].text };
    const items = verifiedQuotes(value.input, { items: [valid, { ...valid, id: 55 }, { ...valid, quote: '虚构细节' }] });
    assert.equal(items.length, 1);
    assert.throws(() => verifiedQuotes(value.input, { items: [] }), { code: 'AI_NO_FACTS' });
  }
});
