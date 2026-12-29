import test from 'node:test';
import assert from 'node:assert/strict';
import { countFactChars, validateGenerateRequest } from '../../server/validate.mjs';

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

test('section mode accepts a report with long local photo ids', () => {
  const result = validateGenerateRequest({
    mode: 'section',
    input: {
      freeText: '今年记录了一些值得写下来的事情，这样已经超过二十个字了。',
      guided: [],
      events: [],
      photos: [{ id: 'p1', caption: '', dateText: '', location: '', association: '' }],
    },
    style,
    report: {
      titles: ['标题一', '标题二', '标题三'],
      title: '标题一',
      keywords: ['日常'],
      opening: '开篇',
      sections: [
        {
          id: 'local-section-id',
          heading: '小标题',
          body: '正文',
          photoIds: ['p-12345678-1234-1234-1234-123456789012'],
        },
      ],
      closing: '结语',
      futureMessage: '寄语',
      moments: '朋友圈',
    },
    sectionIndex: 0,
  });
  assert.equal(result.ok, true);
  assert.equal(result.value.mode, 'section');
  assert.equal(result.value.report.sections.length, 1);
});

test('section mode requires an existing target section', () => {
  const result = validateGenerateRequest({
    mode: 'section',
    input: {
      freeText: '今年记录了一些值得写下来的事情，这样已经超过二十个字了。',
      guided: [],
      events: [],
      photos: [],
    },
    style,
    report: {
      sections: [{ heading: '小标题', body: '正文', photoIds: [] }],
    },
    sectionIndex: 3,
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, 'BAD_REQUEST');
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
