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

const revisionSchema = z.strictObject({
  kind: z.enum(['concise', 'less_sentimental', 'less_template', 'coherent', 'keep_voice', 'custom']),
  instruction: z.string().max(200).default(''),
});

const sectionSchema = z.strictObject({
  mode: z.literal('section'),
  style: styleSchema,
  target: z.strictObject({ heading: z.string().max(80), body: z.string().max(8000) }),
  revision: revisionSchema.optional(),
});

const requestSchema = z.strictObject({
  mode: z.literal('full'),
  input: z.object({
    freeText: z.string().max(8000).default(''),
    guided: z.array(guidedSchema).max(12).default([]),
    events: z.array(eventSchema).max(30).default([]),
    photos: z.array(photoSchema).max(20).default([]),
  }),
  style: styleSchema,
});

const letterSchema = z.strictObject({
  mode: z.literal('letter'),
  text: z.string().max(5000),
});

function cleanText(value) {
  return String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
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
    ...input.photos.flatMap((item) => [item.caption, item.dateText, item.location]),
  ];
  return Array.from(pieces.join('').replace(/[\s\u0000-\u001f\u007f\u200b-\u200d]/g, '')).length;
}

function invalid(code, message) {
  return { ok: false, code, message };
}

export function validateGenerateRequest(body) {
  if (body?.mode === 'letter') {
    const parsed = letterSchema.safeParse(body);
    if (!parsed.success) {
      return invalid('BAD_REQUEST', '请检查要润色的信件内容，刷新页面后再试。');
    }
    const text = cleanText(parsed.data.text);
    if (!text) {
      return invalid('BAD_REQUEST', '先写一点内容，再润色这封信。');
    }
    return { ok: true, value: { mode: 'letter', text } };
  }
  if (body?.mode === 'section') {
    const parsed = sectionSchema.safeParse(body);
    if (!parsed.success || !cleanText(parsed.data.target.body)) {
      return invalid('BAD_REQUEST', '请检查要重写的段落，刷新页面后再试。');
    }
    const { target, style, revision } = parsed.data;
    let cleanRevision;
    if (revision) {
      const instruction = cleanText(revision.instruction);
      if (revision.kind === 'custom') {
        if (!instruction) {
          return invalid('BAD_REQUEST', '请填写自定义修改指令。');
        }
        cleanRevision = { kind: revision.kind, instruction };
      } else {
        if (instruction) {
          return invalid('BAD_REQUEST', '这个修改方式不需要额外指令。');
        }
        cleanRevision = { kind: revision.kind };
      }
    }
    return { ok: true, value: {
      mode: 'section',
      style,
      target: { heading: cleanText(target.heading), body: cleanText(target.body) },
      ...(cleanRevision ? { revision: cleanRevision } : {}),
    } };
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return invalid('BAD_REQUEST', '请求内容格式有误，请刷新页面后重试。');
  }

  const data = parsed.data;
  const value = {
    mode: data.mode,
    input: normalizeInput(data.input),
    style: data.style,
  };

  const chars = countFactChars(value.input);
  if (chars < config.input.minChars) {
    return invalid('TOO_SHORT', '写下的内容还太少，再多记录一点，至少 20 个字。');
  }
  if (chars > config.input.maxChars) {
    return invalid('TOO_LONG', `内容有点长，请精简到 ${config.input.maxChars} 字以内再生成。`);
  }

  return { ok: true, value, chars };
}
