import { GUIDED_QUESTIONS } from '../data/options';
import type {
  AIInput,
  AILetterRaw,
  AIReportRaw,
  AISectionRaw,
  DraftState,
  GenerateRequest,
  GenerateSectionRequest,
  Report,
  ReportSection,
  SectionRevision,
  StyleCore,
} from '../types';
import { uid } from './ids';

export class AIRequestError extends Error {
  code: string;
  retryAfter?: number;
  requestId?: string;

  constructor(message: string, code: string, extra?: { retryAfter?: number; requestId?: string }) {
    super(message);
    this.name = 'AIRequestError';
    this.code = code;
    this.retryAfter = extra?.retryAfter;
    this.requestId = extra?.requestId;
  }
}

export function styleCore(style: DraftState['style']): StyleCore {
  return { tone: style.tone, structure: style.structure, length: style.length };
}

export function associationLabel(link: string, events: DraftState['events']): string {
  if (!link) return '';
  if (link.startsWith('month:')) {
    const month = Number(link.slice(6));
    return Number.isInteger(month) && month >= 1 && month <= 12 ? `关联月份：${month} 月` : '';
  }
  if (link.startsWith('event:')) {
    const event = events.find((item) => item.id === link.slice(6));
    if (!event || !event.description.trim()) return '';
    return `关联事件：${event.month ? `${event.month} 月 · ` : ''}${event.description.trim()}`;
  }
  return '';
}

export interface BuiltAIInput {
  input: AIInput;
  photoToAi: Map<string, string>;
  aiToPhoto: Map<string, string>;
}

export function buildAIInput(
  state: Pick<DraftState, 'freeText' | 'guided' | 'events' | 'photos'>,
): BuiltAIInput {
  const photoToAi = new Map<string, string>();
  const aiToPhoto = new Map<string, string>();
  const photos = state.photos.map((photo, index) => {
    const aiId = `p${index + 1}`;
    photoToAi.set(photo.id, aiId);
    aiToPhoto.set(aiId, photo.id);
    return {
      id: aiId,
      caption: photo.caption.trim(),
      dateText: photo.dateText.trim(),
      location: photo.location.trim(),
      association: associationLabel(photo.link, state.events),
    };
  });

  const guided = GUIDED_QUESTIONS.map((question) => ({
    question: question.question,
    answer: (state.guided[question.id] ?? '').trim(),
  })).filter((item) => item.answer.length > 0);

  const events = state.events
    .map((event) => ({ month: event.month, description: event.description.trim() }))
    .filter((event) => event.description.length > 0);

  return {
    input: {
      freeText: state.freeText.trim(),
      guided,
      events,
      photos,
    },
    photoToAi,
    aiToPhoto,
  };
}

/** Mirrors server/validate.mjs countFactChars. */
export function countFactChars(input: AIInput): number {
  const pieces = [
    input.freeText,
    ...input.guided.map((item) => item.answer),
    ...input.events.map((item) => item.description),
    ...input.photos.flatMap((item) => [
      item.caption,
      item.dateText,
      item.location,
    ]),
  ];
  return Array.from(pieces.join('').replace(/[\s\u0000-\u001f\u007f\u200b-\u200d]/g, '')).length;
}

export function fingerprintOf(state: Pick<DraftState, 'freeText' | 'guided' | 'events' | 'photos' | 'style'>): string {
  const { input } = buildAIInput(state);
  return JSON.stringify({ input, style: styleCore(state.style) });
}

interface GenerateResponse<T> {
  ok?: boolean;
  error?: string;
  code?: string;
  retryAfter?: number;
  requestId?: string;
  report?: T;
  section?: T;
  letter?: T;
}

const CLIENT_TIMEOUT_MS = 135_000;

async function postGenerate<T>(payload: GenerateRequest): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    window.clearTimeout(timer);
    if (controller.signal.aborted) {
      throw new AIRequestError(
        '生成超时了，你的内容仍然保留在本机，请再试一次。',
        'CLIENT_TIMEOUT',
      );
    }
    throw new AIRequestError(
      '网络连接失败，你的内容仍然保留在本机，请检查网络后再试。',
      'NETWORK_ERROR',
    );
  }
  window.clearTimeout(timer);

  let data: GenerateResponse<T> | null = null;
  try {
    data = (await response.json()) as GenerateResponse<T>;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const fallback =
      response.status === 429
        ? '生成得有点频繁，请稍后再试。'
        : response.status === 413
          ? '内容太长了，请精简后再试。'
          : response.status >= 500
            ? '服务暂时不可用，请稍后再试。'
            : '生成失败，请稍后再试。';
    throw new AIRequestError(
      typeof data?.error === 'string' && data.error ? data.error : fallback,
      typeof data?.code === 'string' ? data.code : `HTTP_${response.status}`,
      {
        retryAfter: typeof data?.retryAfter === 'number' ? data.retryAfter : undefined,
        requestId: typeof data?.requestId === 'string' ? data.requestId : undefined,
      },
    );
  }

  if (payload.mode === 'full' && !data?.report) {
    throw new AIRequestError('AI 返回的内容格式不完整，请再试一次。', 'BAD_RESPONSE');
  }
  if (payload.mode === 'section' && !data?.section) {
    throw new AIRequestError('AI 返回的内容格式不完整，请再试一次。', 'BAD_RESPONSE');
  }
  if (payload.mode === 'letter' && !data?.letter) {
    throw new AIRequestError('AI 返回的内容格式不完整，请再试一次。', 'BAD_RESPONSE');
  }
  return (payload.mode === 'full' ? data?.report : payload.mode === 'section' ? data?.section : data?.letter) as T;
}

export async function generateFullReport(state: DraftState): Promise<Report> {
  const { input, aiToPhoto } = buildAIInput(state);
  const raw = await postGenerate<AIReportRaw>({
    mode: 'full',
    input,
    style: styleCore(state.style),
  });

  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.sections) || raw.sections.length === 0) {
    throw new AIRequestError('AI 返回的内容格式不完整，请再试一次。', 'BAD_RESPONSE');
  }

  const titles = (Array.isArray(raw.titles) ? raw.titles : [])
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim())
    .slice(0, 3);
  if (titles.length === 0) titles.push('我的 2026');

  const usedPhotoIds = new Set<string>();
  const sections: ReportSection[] = raw.sections
    .filter((section) => section && typeof section === 'object' && typeof section.body === 'string')
    .map((section) => {
      const photoIds: string[] = [];
      for (const aiPhotoId of Array.isArray(section.photoIds) ? section.photoIds : []) {
        const localId = aiToPhoto.get(aiPhotoId);
        if (localId && !usedPhotoIds.has(localId)) {
          usedPhotoIds.add(localId);
          photoIds.push(localId);
        }
      }
      return {
        id: uid('s-'),
        heading: typeof section.heading === 'string' && section.heading.trim() ? section.heading.trim() : '片段',
        body: section.body.trim(),
        photoIds,
      };
    })
    .filter((section) => section.body.length > 0);

  if (sections.length === 0) {
    throw new AIRequestError('AI 返回的内容格式不完整，请再试一次。', 'BAD_RESPONSE');
  }

  const keywords = (Array.isArray(raw.keywords) ? raw.keywords : [])
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim());

  // The cover photo is shown once, on the cover. Keep it out of the body sections
  // so each photo is used at most once across the whole report.
  const reservedPhotoId = state.coverPhotoId ?? state.photos[0]?.id ?? null;
  if (reservedPhotoId) {
    for (const section of sections) {
      section.photoIds = section.photoIds.filter((photoId) => photoId !== reservedPhotoId);
    }
  }

  return {
    titles,
    title: titles[0],
    keywords,
    opening: typeof raw.opening === 'string' ? raw.opening.trim() : '',
    sections,
    closing: typeof raw.closing === 'string' ? raw.closing.trim() : '',
    futureMessage: typeof raw.futureMessage === 'string' ? raw.futureMessage.trim() : '',
    moments: typeof raw.moments === 'string' ? raw.moments.trim() : '',
    generatedAt: Date.now(),
    inputFingerprint: fingerprintOf(state),
  };
}

export async function regenerateSectionText(
  state: DraftState,
  sectionIndex: number,
  revision?: SectionRevision,
): Promise<AISectionRaw> {
  if (!state.report) {
    throw new AIRequestError('还没有可以编辑的年度总结。', 'NO_REPORT');
  }
  const target = state.report.sections[sectionIndex];
  if (!target?.body.trim()) throw new AIRequestError('先写一点正文，再换一版。', 'NO_SECTION');
  // Never serialize Report here: inputFingerprint itself contains the original materials.
  const payload: GenerateSectionRequest = {
    mode: 'section',
    style: styleCore(state.style),
    target: { heading: target.heading, body: target.body },
  };
  if (revision) {
    payload.revision =
      revision.kind === 'custom'
        ? { kind: 'custom', instruction: (revision.instruction || '').trim() }
        : { kind: revision.kind };
  }
  const raw = await postGenerate<AISectionRaw>(payload);
  if (!raw || typeof raw.heading !== 'string' || typeof raw.body !== 'string') {
    throw new AIRequestError('AI 返回的内容格式不完整，请再试一次。', 'BAD_RESPONSE');
  }
  return { heading: raw.heading.trim(), body: raw.body.trim() };
}

export async function polishLetterText(text: string): Promise<string> {
  const raw = await postGenerate<AILetterRaw>({ mode: 'letter', text });
  if (!raw || typeof raw.text !== 'string') {
    throw new AIRequestError('AI 返回的内容格式不完整，请再试一次。', 'BAD_RESPONSE');
  }
  const polished = raw.text.trim();
  if (!polished) {
    throw new AIRequestError('AI 没有返回润色后的内容，请再试一次。', 'BAD_RESPONSE');
  }
  return polished;
}
