import { DEFAULT_STYLE, GUIDED_QUESTIONS, LIMITS } from '../data/options';
import type {
  ArticleLength,
  DraftState,
  PersistedDraft,
  PhotoAsset,
  PhotoMeta,
  Report,
  ReportSection,
  Step,
  Structure,
  TemplateId,
  Tone,
  YearEvent,
} from '../types';
import { uid } from './ids';

export const DRAFT_STORAGE_KEY = 'annual2026:draft:v1';
export const AUTOSAVE_STORAGE_KEY = 'annual2026:autosave';

type Rec = Record<string, unknown>;

function isRecord(value: unknown): value is Rec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function parseStep(value: unknown, fallback: Step): Step {
  const n = typeof value === 'number' ? value : Number(value);
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  return fallback;
}

function parseLink(value: unknown): string {
  if (typeof value !== 'string') return '';
  if (value === '') return '';
  if (/^month:([1-9]|1[0-2])$/.test(value)) return value;
  if (/^event:.+/.test(value)) return value.slice(0, 200);
  return '';
}

function parsePhotoMeta(value: unknown): PhotoMeta | null {
  if (!isRecord(value) || !isString(value.id) || !value.id) return null;
  return {
    id: value.id,
    name: text(value.name, '照片'),
    width: Math.max(1, Math.round(finiteNumber(value.width, 1))),
    height: Math.max(1, Math.round(finiteNumber(value.height, 1))),
    size: Math.max(0, Math.round(finiteNumber(value.size, 0))),
    caption: text(value.caption),
    dateText: text(value.dateText),
    location: text(value.location),
    link: parseLink(value.link),
    createdAt: finiteNumber(value.createdAt, Date.now()),
  };
}

function parseEvent(value: unknown): YearEvent | null {
  if (!isRecord(value)) return null;
  const description = text(value.description).trim();
  if (!description) return null;
  const monthNumber = finiteNumber(value.month, NaN);
  return {
    id: isString(value.id) && value.id ? value.id : uid('e-'),
    month: Number.isInteger(monthNumber) && monthNumber >= 1 && monthNumber <= 12 ? monthNumber : null,
    description: description.slice(0, LIMITS.eventDescription),
  };
}

function parseSection(value: unknown): ReportSection | null {
  if (!isRecord(value)) return null;
  const body = text(value.body);
  if (!body.trim()) return null;
  return {
    id: isString(value.id) && value.id ? value.id : uid('s-'),
    heading: text(value.heading).trim() || '片段',
    body,
    photoIds: Array.isArray(value.photoIds) ? value.photoIds.filter(isString) : [],
  };
}

function parseReport(value: unknown): Report | null {
  if (!isRecord(value)) return null;
  const titles = (Array.isArray(value.titles) ? value.titles : [])
    .filter(isString)
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 3);
  const title = text(value.title).trim() || titles[0] || '';
  const opening = text(value.opening);
  if (!title || !opening.trim()) return null;

  const sections = (Array.isArray(value.sections) ? value.sections : [])
    .map(parseSection)
    .filter((section): section is ReportSection => section !== null);
  if (sections.length === 0) return null;

  const keywords = (Array.isArray(value.keywords) ? value.keywords : [])
    .filter(isString)
    .map((item) => item.trim())
    .filter(Boolean);

  return {
    titles: titles.length > 0 ? titles : [title],
    title,
    keywords,
    opening,
    sections,
    closing: text(value.closing),
    futureMessage: text(value.futureMessage),
    moments: text(value.moments),
    generatedAt: finiteNumber(value.generatedAt, Date.now()),
    inputFingerprint: text(value.inputFingerprint),
  };
}

export function parseStoredDraft(raw: string | null): PersistedDraft | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(value) || value.version !== 1) return null;

  const step = parseStep(value.step, 1);
  const report = parseReport(value.report);
  let maxStep = parseStep(value.maxStep, step);
  if (maxStep < step) maxStep = step;
  if (report) maxStep = 5;

  const guided: Record<string, string> = {};
  if (isRecord(value.guided)) {
    for (const question of GUIDED_QUESTIONS) {
      const answer = value.guided[question.id];
      if (isString(answer) && answer.trim()) guided[question.id] = answer;
    }
  }

  const events = (Array.isArray(value.events) ? value.events : [])
    .map(parseEvent)
    .filter((event): event is YearEvent => event !== null)
    .slice(0, LIMITS.maxEvents);

  const photos = (Array.isArray(value.photos) ? value.photos : [])
    .map(parsePhotoMeta)
    .filter((photo): photo is PhotoMeta => photo !== null)
    .slice(0, 20);

  const style = isRecord(value.style) ? value.style : {};
  return {
    version: 1,
    step,
    maxStep,
    freeText: text(value.freeText),
    guided,
    events,
    photos,
    coverPhotoId: isString(value.coverPhotoId) ? value.coverPhotoId : null,
    style: {
      tone: oneOf<Tone>(style.tone, ['warm', 'plain', 'humorous', 'literary', 'concise'], DEFAULT_STYLE.tone),
      structure: oneOf<Structure>(
        style.structure,
        ['chronological', 'thematic', 'growth', 'letter'],
        DEFAULT_STYLE.structure,
      ),
      length: oneOf<ArticleLength>(style.length, ['short', 'medium', 'long'], DEFAULT_STYLE.length),
      template: oneOf<TemplateId>(style.template, ['journal', 'magazine', 'film'], DEFAULT_STYLE.template),
    },
    report,
    consent: value.consent === true,
  };
}

export function serializeDraft(state: DraftState): PersistedDraft {
  return {
    version: 1,
    step: state.step,
    maxStep: state.maxStep,
    freeText: state.freeText,
    guided: state.guided,
    events: state.events,
    photos: state.photos.map(({ blob: _blob, url: _url, ...meta }) => meta),
    coverPhotoId: state.coverPhotoId,
    style: state.style,
    report: state.report,
    consent: state.consent,
  };
}

export function createEmptyDraft(): DraftState {
  return {
    step: 1,
    maxStep: 1,
    freeText: '',
    guided: {},
    events: [],
    photos: [],
    coverPhotoId: null,
    style: { ...DEFAULT_STYLE },
    report: null,
    consent: false,
  };
}

export function hydrateDraft(persisted: PersistedDraft, blobs: Map<string, Blob>): DraftState {
  const photos: PhotoAsset[] = [];
  for (const meta of persisted.photos) {
    const blob = blobs.get(meta.id);
    if (!blob) continue;
    photos.push({ ...meta, blob, url: URL.createObjectURL(blob) });
  }
  const validPhotoIds = new Set(photos.map((photo) => photo.id));

  let report = persisted.report;
  if (report) {
    report = {
      ...report,
      sections: report.sections.map((section) => ({
        ...section,
        photoIds: section.photoIds.filter((id) => validPhotoIds.has(id)),
      })),
    };
  }

  let coverPhotoId = persisted.coverPhotoId;
  if (!coverPhotoId || !validPhotoIds.has(coverPhotoId)) {
    coverPhotoId = photos[0]?.id ?? null;
  }

  if (report && coverPhotoId) {
    report = {
      ...report,
      sections: report.sections.map((section) => ({
        ...section,
        photoIds: section.photoIds.filter((photoId) => photoId !== coverPhotoId),
      })),
    };
  }

  return {
    step: persisted.step,
    maxStep: report ? 5 : persisted.maxStep,
    freeText: persisted.freeText,
    guided: persisted.guided,
    events: persisted.events,
    photos,
    coverPhotoId,
    style: persisted.style,
    report,
    consent: persisted.consent,
  };
}

export function hasContent(
  state: Pick<DraftState, 'freeText' | 'guided' | 'events' | 'photos' | 'report'>,
): boolean {
  return (
    state.freeText.trim().length > 0 ||
    Object.values(state.guided).some((answer) => answer.trim().length > 0) ||
    state.events.some((event) => event.description.trim().length > 0) ||
    state.photos.length > 0 ||
    state.report !== null
  );
}

export function readLocalStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocalStorage(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function removeLocalStorage(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage restrictions (private mode, quota, etc.).
  }
}
