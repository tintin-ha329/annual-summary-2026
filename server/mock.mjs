/**
 * Dev-only deterministic AI mock. Enable with MOCK_AI=1.
 * It never calls an external service and must not be used for the public site.
 */

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function snippet(text, max = 34) {
  const s = String(text || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function firstFact(input) {
  return (
    snippet(input.freeText) ||
    snippet(input.guided[0]?.answer) ||
    snippet(input.events[0]?.description) ||
    snippet(input.photos.find((p) => p.caption)?.caption) ||
    '一些零散但真实的时刻'
  );
}

function buildSections(input, first, length) {
  const base = [
    {
      heading: '先把这些时刻收好',
      body: `回头看，${first}。这些片段当时未必显得重要，现在放在一起，才有了它们的形状。\n\n你写下的东西并不完整，但已经足够辨认这一年的轮廓。`,
      photoIds: [],
    },
    {
      heading: '在寻常里留下的刻度',
      body: '有些变化发生时没有声音。你没有为每一件事找到意义，它们只是发生，然后留在了这里。\n\n这一年并不总是明亮，但它确实是你自己走过来的。',
      photoIds: [],
    },
    {
      heading: '下一页还没有写完',
      body: '还有一些事停在中途，一些话没有说出口。把它们也放进这份总结，不是为了给它们一个结论。\n\n2026 还没有结束，你可以继续写。',
      photoIds: [],
    },
  ];
  if (length === 'short') return base.slice(0, 2);
  if (length === 'long') {
    base.push({
      heading: '关于还没想明白的部分',
      body: '这一年也有一些没有答案的问题。它们没有被解决，却让你更清楚自己在意的到底是什么。\n\n所以这份总结不需要一个漂亮的句号。',
      photoIds: [],
    });
    return base;
  }
  return base;
}

export async function mockFull({ input, style, delayMs }) {
  await delay(delayMs);
  const first = firstFact(input);
  const sections = buildSections(input, first, style.length);
  const photoIds = input.photos.map((p) => p.id);
  photoIds.forEach((id, index) => {
    sections[index % sections.length].photoIds.push(id);
  });
  const titles = ['把零碎的日子收好', '2026，未完待续', '在寻常里留下刻度'];
  const bodyText = sections.map((s) => s.body).join('');
  const isShort = style.length === 'short';

  return {
    titles,
    keywords: ['日常', '变化', '未完待续'],
    opening: `2026 年，你留下了这些线索：${first}。把它们放在一起，不是为了给这一年下一个结论，只是想让它们不再散落。`,
    sections: sections.map((s) => ({ ...s, photoIds: [...s.photoIds] })),
    closing: '这一年没有被整理得很整齐，但它已经在这里了。',
    futureMessage: isShort
      ? '2027，继续把日子过成自己的，不必急着作答。'
      : '2027，希望你还愿意记录，还愿意对没有答案的事情保持耐心。不必急着成为更厉害的人，先把日子过得诚实一点。',
    moments: `2026，把零碎的日子收好。${bodyText.includes('还没有') ? '有些页还没有写完，' : ''}未完待续。`,
  };
}

function sentencesOf(body) {
  return (body.match(/[^。！？!?]+[。！？!?]?/g) || []).map((item) => item.trim()).filter(Boolean);
}

function removeLastSentence(body) {
  const sentences = sentencesOf(body);
  if (sentences.length > 1) return sentences.slice(0, -1).join('');
  return body.slice(0, Math.max(10, Math.ceil(body.length * 0.75))).trim();
}

function mockRevisionBody(body, revision) {
  const original = body.trim();
  const shorten = () => removeLastSentence(original);
  const calm = () => {
    const next = original
      .replace(/[！!]/g, '。')
      .replace(/(非常|特别|真的|实在太|无比)/g, '');
    return next.trim() === original ? removeLastSentence(original) : next;
  };
  const detemplate = () => {
    const next = original
      .replace(/这一年/g, '2026')
      .replace(/或许/g, '可能')
      .replace(/其实/g, '')
      .replace(/总的来说[，,]?/g, '')
      .replace(/岁月/g, '日子')
      .replace(/成长/g, '变化')
      .replace(/未来可期/g, '');
    return next.trim() === original ? removeLastSentence(original) : next;
  };
  const connect = () => {
    const parts = original.split(/\n{2,}/).filter(Boolean);
    if (parts.length > 1) return `${parts[0]}\n\n也是在这些时刻里，${parts.slice(1).join('\n\n')}`;
    return `回头看，${original}`;
  };

  let next = original;
  switch (revision.kind) {
    case 'concise':
      next = shorten();
      break;
    case 'less_sentimental':
      next = calm();
      break;
    case 'less_template':
      next = detemplate();
      break;
    case 'coherent':
      next = connect();
      break;
    case 'keep_voice':
      break;
    case 'custom': {
      const instruction = String(revision.instruction || '');
      if (/短|精简|压缩|简洁/.test(instruction)) next = shorten();
      else if (/不煽情|克制|冷静|少.*情绪/.test(instruction)) next = calm();
      else if (/模板|套话|自然/.test(instruction)) next = detemplate();
      else if (/连贯|衔接|顺/.test(instruction)) next = connect();
      else next = removeLastSentence(original);
      if (next.trim() === original) next = removeLastSentence(original);
      break;
    }
    default:
      next = original;
  }
  if (!next || !next.trim()) next = original;
  if (next.trim() === original && revision.kind !== 'keep_voice') next = removeLastSentence(original);
  if (!next || !next.trim()) next = original;
  return next.trim();
}

export async function mockSection({ target, delayMs, revision }) {
  await delay(delayMs);
  const body = target.body;
  if (revision) {
    return {
      heading: target.heading || '那些片段',
      body: mockRevisionBody(body, revision),
    };
  }
  return {
    heading: target.heading || '那些片段',
    body: `换一个入口来看，${body.replace(/^你/, '')}\n\n这一版把同一段经历放回了它本来该在的位置。`,
  };
}

export async function mockLetterPolish({ text, delayMs }) {
  await delay(delayMs);
  const original = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!original) return { text: '' };
  if (!/^(亲爱的|给未来|未来的我|致未来|写给自己|2027)/.test(original)) {
    return { text: `亲爱的自己：\n\n${original}` };
  }
  const polished = original
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/！{2,}/g, '！')
    .replace(/。{2,}/g, '。');
  return { text: polished || original };
}
