import { z } from 'zod';
import { config } from './config.mjs';

const styleSchema = z.object({
  tone: z.enum(['warm', 'plain', 'humorous', 'literary', 'concise']),
  structure: z.enum(['chronological', 'thematic', 'growth', 'letter']),
  length: z.enum(['short', 'medium', 'long']),
});

const guidedSchema = z.object({
  question: z.string().max(200).default(''),
  answer: z.string().max(2000).default(''),
});

const eventSchema = z.object({
  month: z.number().int().min(1).max(12).nullable().default(null),
  description: z.string().max(500).default(''),
});

const photoSchema = z.object({
  id: z.string().regex(/^p\d{1,2}$/),
  caption: z.string().max(200).default(''),
  dateText: z.string().max(60).default(''),
  location: z.string().max(60).default(''),
  association: z.string().max(300).default(''),
});

const reportSchema = z.object({
  titles: z.array(z.string().max(200)).max(5).optional().default([]),
  title: z.string().max(200).optional().default(''),
  keywords: z.array(z.string().max(80)).max(12).optional().default([]),
  opening: z.string().max(6000).optional().default(''),
  sections: z
    .array(
      z.object({
        heading: z.string().max(200).optional().default(''),
        body: z.string().max(12000).optional().default(''),
        photoIds: z.array(z.string().max(200)).max(30).optional().default([]),
      }),
    )
    .max(12)
    .optional()
    .default([]),
  closing: z.string().max(6000).optional().default(''),
  futureMessage: z.string().max(6000).optional().default(''),
  moments: z.string().max(3000).optional().default(''),
});

const requestSchema = z.object({
  mode: z.enum(['full', 'section']),
  input: z.object({
    freeText: z.string().max(8000).default(''),
    guided: z.array(guidedSchema).max(12).default([]),
    events: z.array(eventSchema).max(30).default([]),
    photos: z.array(photoSchema).max(20).default([]),
  }),
  style: styleSchema,
  report: reportSchema.optional(),
  sectionIndex: z.number().int().min(0).max(20).optional(),
});

function cleanText(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
}

function normalizeReport(report) {
  if (!report) return undefined;
  return {
    titles: report.titles.map(cleanText).filter(Boolean).slice(0, 5),
    title: cleanText(report.title),
    keywords: report.keywords.map(cleanText).filter(Boolean).slice(0, 12),
    opening: cleanText(report.opening),
    sections: report.sections.map((section) => ({
      heading: cleanText(section.heading),
      body: cleanText(section.body),
      photoIds: section.photoIds.map(cleanText).filter(Boolean).slice(0, 30),
    })),
    closing: cleanText(report.closing),
    futureMessage: cleanText(report.futureMessage),
    moments: cleanText(report.moments),
  };
}

function normalizeInput(input) {
  const freeText = cleanText(input.freeText);
  const guided = input.guided
    .map((item) => ({ question: cleanText(item.question), answer: cleanText(item.answer) }))
    .filter((item) => item.answer.length > 0)
    .slice(0, 12);
  const events = input.events
    .map((item) => ({ month: item.month, description: cleanText(item.description) }))
    .filter((item) => item.description.length > 0)
    .slice(0, 30);

  const seen = new Set();
  const photos = [];
  for (const item of input.photos) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    photos.push({
      id: item.id,
      caption: cleanText(item.caption),
      dateText: cleanText(item.dateText),
      location: cleanText(item.location),
      association: cleanText(item.association),
    });
    if (photos.length >= 20) break;
  }

  return { freeText, guided, events, photos };
}

/** Count the user-provided text that is sent to the model. Mirrored in the browser. */
export function countFactChars(input) {
  const pieces = [
    input.freeText,
    ...input.guided.map((item) => item.answer),
    ...input.events.map((item) => item.description),
    ...input.photos.flatMap((item) => [item.caption, item.dateText, item.location, item.association]),
  ];
  return pieces.join('').replace(/\s/g, '').length;
}

function invalid(code, message) {
  return { ok: false, code, message };
}

export function validateGenerateRequest(body) {
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return invalid('BAD_REQUEST', '请求内容格式有误，请刷新页面后重试。');
  }

  const data = parsed.data;
  const value = {
    mode: data.mode,
    input: normalizeInput(data.input),
    style: data.style,
    report: normalizeReport(data.report),
    sectionIndex: data.sectionIndex,
  };

  const chars = countFactChars(value.input);
  if (chars < config.input.minChars) {
    return invalid('TOO_SHORT', '写下的内容还太少，再多记录一点，至少 20 个字。');
  }
  if (chars > config.input.maxChars) {
    return invalid('TOO_LONG', `内容有点长，请精简到 ${config.input.maxChars} 字以内再生成。`);
  }

  if (value.mode === 'section') {
    if (
      !value.report ||
      typeof value.sectionIndex !== 'number' ||
      !value.report.sections[value.sectionIndex]
    ) {
      return invalid('BAD_REQUEST', '要重写的段落不存在，请刷新页面后重试。');
    }
  }

  return { ok: true, value, chars };
}
