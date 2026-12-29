export type Tone = 'warm' | 'plain' | 'humorous' | 'literary' | 'concise';
export type Structure = 'chronological' | 'thematic' | 'growth' | 'letter';
export type ArticleLength = 'short' | 'medium' | 'long';
export type TemplateId = 'journal' | 'magazine' | 'film';
export type Step = 1 | 2 | 3 | 4 | 5;

export interface StyleSettings {
  tone: Tone;
  structure: Structure;
  length: ArticleLength;
  template: TemplateId;
}

export type StyleCore = Pick<StyleSettings, 'tone' | 'structure' | 'length'>;

export interface YearEvent {
  id: string;
  month: number | null;
  description: string;
}

export interface PhotoMeta {
  id: string;
  name: string;
  width: number;
  height: number;
  size: number;
  caption: string;
  dateText: string;
  location: string;
  /** '' | 'month:3' | 'event:<eventId>' */
  link: string;
  createdAt: number;
}

export interface PhotoAsset extends PhotoMeta {
  blob: Blob;
  url: string;
}

export interface ReportSection {
  id: string;
  heading: string;
  body: string;
  photoIds: string[];
}

export interface Report {
  titles: string[];
  title: string;
  keywords: string[];
  opening: string;
  sections: ReportSection[];
  closing: string;
  futureMessage: string;
  moments: string;
  generatedAt: number;
  inputFingerprint: string;
}

export interface GuidedAnswer {
  question: string;
  answer: string;
}

export interface AIPhotoInput {
  id: string;
  caption: string;
  dateText: string;
  location: string;
  association: string;
}

export interface AIInput {
  freeText: string;
  guided: GuidedAnswer[];
  events: { month: number | null; description: string }[];
  photos: AIPhotoInput[];
}

export interface AIReportRaw {
  titles: string[];
  keywords: string[];
  opening: string;
  sections: { heading: string; body: string; photoIds: string[] }[];
  closing: string;
  futureMessage: string;
  moments: string;
}

export interface AISectionRaw {
  heading: string;
  body: string;
}

export interface DraftState {
  step: Step;
  maxStep: Step;
  freeText: string;
  guided: Record<string, string>;
  events: YearEvent[];
  photos: PhotoAsset[];
  coverPhotoId: string | null;
  style: StyleSettings;
  report: Report | null;
  consent: boolean;
}

export interface PersistedDraft {
  version: 1;
  step: Step;
  maxStep: Step;
  freeText: string;
  guided: Record<string, string>;
  events: YearEvent[];
  photos: PhotoMeta[];
  coverPhotoId: string | null;
  style: StyleSettings;
  report: Report | null;
  consent: boolean;
}

export interface GenerateFullRequest {
  mode: 'full';
  input: AIInput;
  style: StyleCore;
}

export interface GenerateSectionRequest {
  mode: 'section';
  input: AIInput;
  style: StyleCore;
  report: Report;
  sectionIndex: number;
}
