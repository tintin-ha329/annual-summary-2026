import test from 'node:test';
import assert from 'node:assert/strict';
import { countFactChars, validateGenerateRequest } from '../../server/validate.mjs';

import { buildLetterMessages, buildSectionMessages } from '../../server/prompts.mjs';

const style = { tone: 'warm', structure: 'chronological', length: 'medium' };

test('countFactChars counts user facts without counting question labels', () => {
  const input = {
    freeText: '今年春天  去了一次南京',
    guided: [{ question: '很长的问题不计入', answer: '和一个朋友' }],
    events: [{ month: 6, description: '看了日落' }],
    photos: [{ id: 'p1', caption: '海边', dateText: '2026.06', location: '青岛', association: '关联月份：6 月' }],
  };
  const chars = countFactChars(input);
  assert.ok(chars > 20);
  assert.equal(countFactChars({ ...input, guided: [] }) < chars, true);
});

test('rejects input shorter than the minimum', () => {
  const result = validateGenerateRequest({
    mode: 'full',
    input: { freeText: '太短了', guided: [], events: [], photos: [] },
    style,
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'TOO_SHORT');
});

test('accepts a valid full request and keeps photo order', () => {
  const result = validateGenerateRequest({
    mode: 'full',
    input: {
      freeText: '今年六月和朋友去海边看日出，第一次自己剪了头发。',
      guided: [{ question: '今年的变化？', answer: '更敢一个人做决定了。' }],
      events: [{ month: 6, description: '去海边看日出' }],
      photos: [
        { id: 'p1', caption: '海边日出', dateText: '2026.06', location: '青岛', association: '6 月' },
        { id: 'p2', caption: '', dateText: '', location: '', association: '' },
      ],
    },
    style,
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.mode, 'full');
  assert.equal(result.value.input.photos[0].id, 'p1');
  assert.equal(result.value.input.photos[1].id, 'p2');
  assert.ok(result.chars >= 20);
});

test('rejects photo ids outside the pN namespace', () => {
  const result = validateGenerateRequest({
    mode: 'full',
    input: {
      freeText: '今年记录了一些值得写下来的事情，这样已经超过二十个字了。',
      guided: [],
      events: [],
      photos: [{ id: 'photo-1', caption: 'a', dateText: '', location: '', association: '' }],
    },
    style,
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'BAD_REQUEST');
});

test('only the target heading, body and style can reach the rewrite model', () => {
  const target = { heading: '小标题', body: '手改正文' };
  const request = { mode: 'section', target, style };
  const result = validateGenerateRequest(request);
  assert.deepEqual(result.value, request);
  const privateFields = { input: { freeText: '不要发送' }, report: { opening: '不要发送' } };
  assert.equal(validateGenerateRequest({ ...request, ...privateFields }).ok, false);
  assert.equal(validateGenerateRequest({ ...request, target: { ...target, photoIds: [] } }).ok, false);
  assert.equal(validateGenerateRequest({ ...request, target: { ...target, body: '  ' } }).ok, false);
  const prompt = JSON.stringify(buildSectionMessages({ ...request, ...privateFields }));
  assert.match(prompt, /手改正文/);
  assert.doesNotMatch(prompt, /不要发送/);
});

test('local revisions keep only the target, style and one normalized revision instruction', () => {
  const base = { mode: 'section', target: { heading: '小标题', body: '手改正文' }, style };
  for (const kind of ['concise', 'less_sentimental', 'less_template', 'coherent', 'keep_voice']) {
    const result = validateGenerateRequest({ ...base, revision: { kind } });
    assert.equal(result.ok, true);
    assert.deepEqual(result.value, { ...base, revision: { kind } });
    const prompt = JSON.stringify(buildSectionMessages(result.value));
    assert.match(prompt, /手改正文/);
    assert.doesNotMatch(prompt, /不要发送/);
  }

  const custom = validateGenerateRequest({
    ...base,
    revision: { kind: 'custom', instruction: '  更口语一点  ' },
  });
  assert.equal(custom.ok, true);
  assert.deepEqual(custom.value.revision, { kind: 'custom', instruction: '更口语一点' });
  assert.match(JSON.stringify(buildSectionMessages(custom.value)), /更口语一点/);

  assert.equal(
    validateGenerateRequest({
      ...base,
      revision: { kind: 'concise' },
      input: { freeText: '不要发送' },
    }).ok,
    false,
  );
});

test('custom revision instructions are required and preset revisions reject stray text', () => {
  const base = { mode: 'section', target: { heading: '小标题', body: '手改正文' }, style };
  assert.equal(
    validateGenerateRequest({ ...base, revision: { kind: 'custom', instruction: '   ' } }).ok,
    false,
  );
  assert.equal(
    validateGenerateRequest({ ...base, revision: { kind: 'custom', instruction: '字'.repeat(201) } }).ok,
    false,
  );
  assert.equal(
    validateGenerateRequest({ ...base, revision: { kind: 'concise', instruction: '多余的话' } }).ok,
    false,
  );
  assert.equal(validateGenerateRequest({ ...base, revision: { kind: 'unknown' } }).ok, false);
});

test('letter polish carries only the letter text', () => {
  const request = { mode: 'letter', text: '  亲爱的自己：今年的日落很好。  ' };
  const result = validateGenerateRequest(request);
  assert.equal(result.ok, true);
  assert.deepEqual(result.value, { mode: 'letter', text: '亲爱的自己：今年的日落很好。' });
  assert.equal(
    validateGenerateRequest({
      ...request,
      tone: 'warm',
      input: { freeText: '不要发送' },
      report: { opening: '不要发送' },
    }).ok,
    false,
  );
  assert.equal(validateGenerateRequest({ mode: 'letter', text: '   ' }).ok, false);
  const prompt = JSON.stringify(buildLetterMessages({ text: '亲爱的自己：今年的日落很好。', report: { secret: '不要发送' } }));
  assert.match(prompt, /亲爱的自己/);
  assert.doesNotMatch(prompt, /不要发送/);
});

test('automatic photo references do not inflate the material count', () => {
  const photo = { caption: '海边', location: '', dateText: '', association: '关联事件：' + '重复'.repeat(20) };
  assert.equal(countFactChars({ freeText: '  🌳 ', guided: [], events: [], photos: [photo] }), 3);
});

test('rejects overly long input', () => {
  const result = validateGenerateRequest({
    mode: 'full',
    input: {
      freeText: '字'.repeat(8000),
      guided: [
        { question: '问题一', answer: '字'.repeat(2000) },
        { question: '问题二', answer: '字'.repeat(2000) },
        { question: '问题三', answer: '字'.repeat(500) },
      ],
      events: [],
      photos: [],
    },
    style,
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'TOO_LONG');
});
