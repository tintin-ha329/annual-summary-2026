import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeFull, sanitizeLetter, sanitizeSection, __test } from '../../server/sanitize.mjs';

function rawReport(overrides = {}) {
  return {
    titles: ['一年的碎片', '在寻常里'],
    keywords: ['日常'],
    opening: '这是一段开篇。',
    sections: [
      { heading: '第一段', body: '第一段正文。', photoIds: ['p1', 'p9', 'p1'] },
      { heading: '第二段', body: '第二段正文。', photoIds: [] },
    ],
    closing: '结语。',
    futureMessage: '给 2027 的话。',
    moments: '朋友圈文案。',
    ...overrides,
  };
}

test('sanitizeFull fills missing titles to exactly three', () => {
  const report = sanitizeFull(rawReport(), ['p1', 'p2']);
  assert.equal(report.titles.length, 3);
  assert.equal(new Set(report.titles).size, 3);
  assert.equal(report.title, undefined);
});

test('sanitizeFull restores keyword count to at least three without padding to six', () => {
  const one = sanitizeFull(rawReport(), ['p1']);
  assert.equal(one.keywords.length, 3);
  assert.equal(one.keywords[0], '日常');

  const raw = rawReport({ keywords: ['甲', '乙', '丙', '丁', '戊'] });
  const kept = sanitizeFull(raw, ['p1']);
  assert.deepEqual(kept.keywords, ['甲', '乙', '丙', '丁', '戊']);
});

test('sanitizeFull drops unknown photo ids, dedupes, and places every photo once', () => {
  const report = sanitizeFull(rawReport(), ['p1', 'p2', 'p3']);
  const ids = report.sections.flatMap((section) => section.photoIds);
  assert.deepEqual(ids.sort(), ['p1', 'p2', 'p3']);
  assert.deepEqual(report.sections[0].photoIds, ['p1', 'p2']);
  assert.deepEqual(report.sections[1].photoIds, ['p3']);
  assert.equal(ids.length, new Set(ids).size);
});

test('sanitizeFull accepts tolerant field names from a model', () => {
  const report = sanitizeFull(
    {
      titleCandidates: ['标题甲', '标题乙', '标题丙'],
      keyword: '关键词一、关键词二、关键词三',
      intro: '开篇内容。',
      bodySections: [
        { title: '小标题', content: '正文内容。', photos: ['1'] },
      ],
      outro: '结语。',
      messageTo2027: '未来寄语。',
      wechatMoments: '分享文案。',
    },
    ['p1'],
  );
  assert.deepEqual(report.titles, ['标题甲', '标题乙', '标题丙']);
  assert.deepEqual(report.keywords, ['关键词一', '关键词二', '关键词三']);
  assert.equal(report.sections[0].photoIds[0], 'p1');
  assert.equal(report.futureMessage, '未来寄语。');
  assert.equal(report.moments, '分享文案。');
});

test('sanitizeFull rejects missing mandatory content', () => {
  assert.throws(() => sanitizeFull({}, []), /格式不完整/);
  assert.throws(() => sanitizeFull({ opening: 'x', sections: [] }, []), /格式不完整/);
});

test('sanitizeSection trims and accepts wrapped or alternative keys', () => {
  const a = sanitizeSection({ heading: ' 新的标题 ', body: ' 新的正文 ' });
  assert.deepEqual(a, { heading: '新的标题', body: '新的正文' });
  const b = sanitizeSection({ section: { title: '标题', content: '正文' } });
  assert.deepEqual(b, { heading: '标题', body: '正文' });
  assert.throws(() => sanitizeSection({ heading: '', body: '' }), /格式不完整/);
});

test('sanitizeLetter accepts plain or wrapped letter text and rejects empty output', () => {
  assert.deepEqual(sanitizeLetter({ text: '  写给未来的一封信。  ' }), { text: '写给未来的一封信。' });
  assert.deepEqual(sanitizeLetter({ letter: { text: '你好。' } }), { text: '你好。' });
  assert.deepEqual(sanitizeLetter('直接传来的文本。'), { text: '直接传来的文本。' });
  assert.throws(() => sanitizeLetter({ text: '   ' }), /格式不完整/);
});

test('normalizePhotoId only accepts pN or numeric ids', () => {
  assert.equal(__test.normalizePhotoId('P3'), 'p3');
  assert.equal(__test.normalizePhotoId('7'), 'p7');
  assert.equal(__test.normalizePhotoId('p100'), null);
  assert.equal(__test.normalizePhotoId('abc'), null);
});
