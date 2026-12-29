import { AppError } from './errors.mjs';

function badOutput() {
  return new AppError('AI_BAD_OUTPUT', 502, 'AI 返回的内容格式不完整，请再试一次。');
}

function cleanText(value, max, multiline = true) {
  let s = typeof value === 'string' ? value : value == null ? '' : String(value);
  s = s
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  if (!multiline) {
    s = s.replace(/\s+/g, ' ');
  } else {
    s = s.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  }
  return s.trim().slice(0, max);
}

function stripWrappingQuotes(value) {
  return value.replace(/^[“”"'‘’「」『』《》]+|[“”"'‘’「」『』《》]+$/g, '').trim();
}

function pick(obj, keys) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) return obj[key];
  }
  return undefined;
}

function asTextArray(value) {
  if (value == null) return [];
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'string') return item;
        if (item && typeof item === 'object') return pick(item, ['title', 'text', 'word', 'keyword', 'name']);
        return '';
      })
      .map((item) => cleanText(item, 200, false))
      .filter(Boolean);
  }
  if (typeof value === 'string') return [cleanText(value, 200, false)].filter(Boolean);
  return [];
}

function asKeywordArray(value) {
  if (typeof value === 'string') {
    return value
      .split(/[、,，\n]/)
      .map((item) => cleanText(item, 40, false))
      .filter(Boolean);
  }
  return asTextArray(value).slice(0, 20);
}

function unwrap(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    if (raw.report && typeof raw.report === 'object' && !Array.isArray(raw.report)) return raw.report;
    if (raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)) return raw.data;
  }
  return raw;
}

function normalizePhotoId(value) {
  const s = String(value ?? '').trim().toLowerCase();
  if (/^p\d{1,2}$/.test(s)) return s;
  if (/^\d{1,2}$/.test(s)) return `p${s}`;
  return null;
}

function photoIdArray(value, allowed) {
  const list = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,\s，、]/)
      : [];
  const ids = [];
  for (const item of list) {
    const id = normalizePhotoId(item);
    if (id && allowed.has(id) && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

export function sanitizeFull(rawInput, photoIds = []) {
  const raw = unwrap(rawInput);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw badOutput();

  const allowed = new Set(photoIds.map((id) => normalizePhotoId(id)).filter(Boolean));

  const titlePool = [
    ...asTextArray(pick(raw, ['titles', 'titleCandidates', 'alternativeTitles', 'title_options'])),
    ...asTextArray(pick(raw, ['title'])),
  ]
    .map((title) => stripWrappingQuotes(title).slice(0, 60))
    .filter(Boolean);
  const fallbackTitles = ['2026 的片段', '写给 2026', '未完待续的这一年', '2026 手记', '下一页 2027'];
  const titles = [];
  for (const candidate of [...titlePool, ...fallbackTitles]) {
    if (!titles.includes(candidate)) titles.push(candidate);
    if (titles.length === 3) break;
  }

  const keywordPool = asKeywordArray(pick(raw, ['keywords', 'keyword']))
    .map((keyword) => stripWrappingQuotes(keyword).slice(0, 20))
    .filter(Boolean);
  const fallbackKeywords = ['2026', '日常', '记忆', '未完待续', '生活'];
  const keywords = [];
  for (const candidate of keywordPool) {
    if (!keywords.includes(candidate)) keywords.push(candidate);
    if (keywords.length === 6) break;
  }
  if (keywords.length < 3) {
    for (const candidate of fallbackKeywords) {
      if (!keywords.includes(candidate)) keywords.push(candidate);
      if (keywords.length >= 3) break;
    }
  }

  const opening = cleanText(pick(raw, ['opening', 'intro', 'introduction']), 5000);
  if (!opening) throw badOutput();

  const rawSections = pick(raw, ['sections', 'bodySections', 'chapters', 'paragraphs']);
  if (!Array.isArray(rawSections)) throw badOutput();

  const rawPhotoList = Array.isArray(photoIds) ? photoIds : [];
  const sections = [];
  const usedPhotos = new Set();

  for (const item of rawSections) {
    if (sections.length >= 8) break;
    let headingValue;
    let bodyValue;
    let photoValue;
    if (typeof item === 'string') {
      bodyValue = item;
    } else if (item && typeof item === 'object') {
      headingValue = pick(item, ['heading', 'title', 'subtitle']);
      bodyValue = pick(item, ['body', 'content', 'text']);
      photoValue = pick(item, ['photoIds', 'photos', 'images']);
    }
    const body = cleanText(bodyValue, 8000);
    if (!body) continue;
    const heading = cleanText(headingValue, 80, false) || '片段';
    const ids = photoIdArray(photoValue, allowed).filter((id) => !usedPhotos.has(id));
    ids.forEach((id) => usedPhotos.add(id));
    sections.push({ heading, body, photoIds: ids });
  }

  if (sections.length === 0) throw badOutput();

  // Make sure every uploaded photo appears at most once, and that photos the model
  // left out still get a place (in the user's chosen order).
  const orderedIds = rawPhotoList.map((id) => normalizePhotoId(id)).filter((id) => id && allowed.has(id));
  const uniqueOrderedIds = [...new Set(orderedIds)];
  const unplaced = uniqueOrderedIds.filter((id) => !usedPhotos.has(id));
  unplaced.forEach((id, index) => {
    sections[index % sections.length].photoIds.push(id);
    usedPhotos.add(id);
  });

  const closing = cleanText(pick(raw, ['closing', 'outro', 'ending', 'conclusion']), 5000);
  const futureMessage = cleanText(
    pick(raw, [
      'futureMessage',
      'messageTo2027',
      'future_message',
      'message_to_2027',
      'to2027',
      'letterTo2027',
    ]),
    5000,
  );
  const moments = cleanText(
    pick(raw, ['moments', 'moment', 'wechatMoments', 'shareText', 'momentText', 'friendCircle']),
    1500,
  );

  if (!closing || !futureMessage || !moments) throw badOutput();

  return {
    titles,
    keywords,
    opening,
    sections,
    closing,
    futureMessage,
    moments,
  };
}

export function sanitizeSection(rawInput) {
  let raw = rawInput;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    if (raw.section && typeof raw.section === 'object' && !Array.isArray(raw.section)) raw = raw.section;
    else if (raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)) raw = raw.data;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw badOutput();
  const heading = cleanText(pick(raw, ['heading', 'title', 'subtitle']), 80, false);
  const body = cleanText(pick(raw, ['body', 'content', 'text']), 8000);
  if (!heading || !body) throw badOutput();
  return { heading, body };
}

export function sanitizeLetter(rawInput) {
  let raw = rawInput;
  if (typeof raw === 'string') raw = { text: raw };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    if (raw.letter && typeof raw.letter === 'object' && !Array.isArray(raw.letter)) raw = raw.letter;
    else if (raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)) raw = raw.data;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw badOutput();
  const text = cleanText(pick(raw, ['text', 'letter', 'body', 'content']), 5000);
  if (!text) throw badOutput();
  return { text };
}

export const __test = { cleanText, normalizePhotoId };
