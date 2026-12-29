import { TEMPLATE_FOOTERS, TEMPLATE_KICKERS } from '../data/options';
import { photoMetaText } from './reportText';
import type {
  PhotoAsset,
  PhotoWallLayout,
  Report,
  ReportSection,
  TemplateId,
} from '../types';

export interface ExportImageResult {
  blob: Blob;
  width: number;
  height: number;
}

export class ExportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExportError';
  }
}

const SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const SERIF = '"Songti SC", "STSong", "Noto Serif SC", "SimSun", Georgia, serif';
const HAND = '"Kaiti SC", "STKaiti", "KaiTi", "AR PL UKai CN", "Songti SC", serif';
const MONO = '"Courier New", "SFMono-Regular", Menlo, Consolas, monospace';

const EXPORT_WIDTH = 1080;
const MAX_CANVAS_DIMENSION = 8192;
const MAX_CANVAS_AREA = 14_000_000;
const CARD_MIN_HEIGHT = 1350;
const SHARE_CARD_34_HEIGHT = 1440;
const STORY_CARD_916_HEIGHT = 1920;
const ANNUAL_COVER_MIN_HEIGHT = 1440;

function fontString(size: number, family: string, weight: number | string = 400): string {
  return `${weight} ${Math.round(size)}px ${family}`;
}

interface Theme {
  id: TemplateId;
  bg: string;
  ink: string;
  muted: string;
  accent: string;
  rule: string;
  padding: number;
  paddingBottom: number;
  titleFont: string;
  headingFont: string;
  bodyFont: string;
  labelFont: string;
  captionFont: string;
  titleSize: number;
  headingSize: number;
  bodySize: number;
  openingSize: number;
  lineHeightFactor: number;
  paragraphGap: number;
  captionSize: number;
  metaSize: number;
}

const THEMES: Record<TemplateId, Theme> = {
  journal: {
    id: 'journal',
    bg: '#f7f1e5',
    ink: '#332f28',
    muted: '#7a7263',
    accent: '#6f7857',
    rule: '#d9cdb9',
    padding: 88,
    paddingBottom: 84,
    titleFont: HAND,
    headingFont: HAND,
    bodyFont: SERIF,
    labelFont: SANS,
    captionFont: HAND,
    titleSize: 82,
    headingSize: 50,
    bodySize: 33,
    openingSize: 36,
    lineHeightFactor: 1.95,
    paragraphGap: 26,
    captionSize: 22,
    metaSize: 18,
  },
  magazine: {
    id: 'magazine',
    bg: '#fbfaf6',
    ink: '#1f1d19',
    muted: '#7b756a',
    accent: '#7a8263',
    rule: '#d8d4c9',
    padding: 96,
    paddingBottom: 90,
    titleFont: SERIF,
    headingFont: SERIF,
    bodyFont: SERIF,
    labelFont: SANS,
    captionFont: SANS,
    titleSize: 72,
    headingSize: 54,
    bodySize: 31,
    openingSize: 34,
    lineHeightFactor: 1.86,
    paragraphGap: 22,
    captionSize: 20,
    metaSize: 17,
  },
  film: {
    id: 'film',
    bg: '#22211d',
    ink: '#f1e8d5',
    muted: '#b9ae98',
    accent: '#cdb682',
    rule: '#4b4639',
    padding: 80,
    paddingBottom: 80,
    titleFont: SERIF,
    headingFont: SERIF,
    bodyFont: SERIF,
    labelFont: MONO,
    captionFont: MONO,
    titleSize: 78,
    headingSize: 46,
    bodySize: 31,
    openingSize: 34,
    lineHeightFactor: 1.95,
    paragraphGap: 26,
    captionSize: 19,
    metaSize: 16,
  },
};

type DrawOp =
  | {
      kind: 'text';
      text: string;
      x: number;
      y: number;
      font: string;
      fill: string;
    }
  | {
      kind: 'rect';
      x: number;
      y: number;
      width: number;
      height: number;
      fill?: string;
      stroke?: string;
      lineWidth?: number;
      radius?: number;
      shadow?: boolean;
    }
  | {
      kind: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke: string;
      lineWidth: number;
      dash?: number[];
    }
  | {
      kind: 'image';
      img: HTMLImageElement;
      x: number;
      y: number;
      width: number;
      height: number;
      radius?: number;
    };

const TOKEN_PATTERN =
  /[\u2e80-\u9fff\uf900-\ufaff\u3000-\u303f\uff00-\uffef]|[A-Za-z0-9]+(?:['’\-][A-Za-z0-9]+)*|\s+|./gu;

const NO_LINE_START = new Set([
  '，',
  '。',
  '！',
  '？',
  '；',
  '：',
  '、',
  '）',
  '》',
  '」',
  '』',
  '】',
  '…',
  '”',
  '’',
  ',',
  '.',
  '!',
  '?',
  ';',
  ':',
  '%',
  ')',
  ']',
  '}',
]);

function tokenize(line: string): string[] {
  const tokens: string[] = [];
  for (const match of line.matchAll(TOKEN_PATTERN)) tokens.push(match[0]);
  return tokens;
}

function linesHeight(paragraphs: string[][], lineHeight: number, paragraphGap = 0): number {
  let total = 0;
  paragraphs.forEach((lines, index) => {
    total += lines.length * lineHeight;
    if (index < paragraphs.length - 1) total += paragraphGap;
  });
  return total;
}

class Painter {
  readonly width: number;
  readonly padding: number;
  readonly contentWidth: number;
  y: number;
  ops: DrawOp[] = [];
  private measureCtx: CanvasRenderingContext2D;

  constructor(width: number, padding: number) {
    const measureCanvas = document.createElement('canvas');
    const ctx = measureCanvas.getContext('2d');
    if (!ctx) throw new ExportError('浏览器无法创建画布，请换一个浏览器再试。');
    this.measureCtx = ctx;
    this.width = width;
    this.padding = padding;
    this.contentWidth = width - padding * 2;
    this.y = padding;
  }

  measure(text: string, font: string): number {
    this.measureCtx.font = font;
    return this.measureCtx.measureText(text).width;
  }

  wrap(text: string, font: string, maxWidth: number): string[][] {
    this.measureCtx.font = font;
    const normalized = text.replace(/\r\n?/g, '\n').trim();
    if (!normalized) return [];
    const paragraphs = normalized
      .split(/\n{2,}/)
      .map((item) => item.trim())
      .filter(Boolean);
    const result: string[][] = [];

    for (const paragraph of paragraphs) {
      const lines: string[] = [];
      for (const rawLine of paragraph.split('\n')) {
        const lineText = rawLine.trim();
        if (!lineText) continue;
        let current = '';
        for (const token of tokenize(lineText)) {
          if (/^\s+$/.test(token)) {
            if (current) current += ' ';
            continue;
          }
          if (this.measure(current + token, font) <= maxWidth) {
            current += token;
            continue;
          }
          if (current.trim() && NO_LINE_START.has(token)) {
            // Avoid starting a line with closing punctuation; a single glyph of
            // overflow is less noticeable than a line-leading punctuation mark.
            current += token;
            continue;
          }
          if (current.trim()) {
            lines.push(current.trimEnd());
            current = '';
          }
          if (this.measure(token, font) <= maxWidth) {
            current = token;
            continue;
          }
          for (const char of Array.from(token)) {
            if (this.measure(current + char, font) > maxWidth && current) {
              lines.push(current);
              current = '';
            }
            current += char;
          }
        }
        if (current.trim()) lines.push(current.trimEnd());
      }
      if (lines.length > 0) result.push(lines);
    }
    return result;
  }

  linesAt(
    paragraphs: string[][],
    options: {
      x: number;
      y: number;
      font: string;
      color: string;
      lineHeight: number;
      paragraphGap?: number;
      align?: CanvasTextAlign;
      width?: number;
    },
  ): number {
    const { x, y, font, color, lineHeight, paragraphGap = 0, align = 'left' } = options;
    const width = options.width ?? this.contentWidth;
    let cursor = y;
    paragraphs.forEach((lines, paragraphIndex) => {
      lines.forEach((line) => {
        const lineWidth = this.measure(line, font);
        let drawX = x;
        if (align === 'center') drawX = x + (width - lineWidth) / 2;
        else if (align === 'right') drawX = x + width - lineWidth;
        this.ops.push({ kind: 'text', text: line, x: drawX, y: cursor, font, fill: color });
        cursor += lineHeight;
      });
      if (paragraphIndex < paragraphs.length - 1) cursor += paragraphGap;
    });
    return cursor;
  }

  paragraphs(
    text: string,
    options: {
      x: number;
      maxWidth: number;
      font: string;
      color: string;
      lineHeight: number;
      paragraphGap?: number;
      align?: CanvasTextAlign;
    },
  ): void {
    const wrapped = this.wrap(text, options.font, options.maxWidth);
    if (wrapped.length === 0) return;
    this.y = this.linesAt(wrapped, {
      x: options.x,
      y: this.y,
      font: options.font,
      color: options.color,
      lineHeight: options.lineHeight,
      paragraphGap: options.paragraphGap,
      align: options.align,
      width: options.maxWidth,
    });
  }

  textAt(
    text: string,
    options: {
      x: number;
      y: number;
      font: string;
      color: string;
      align?: CanvasTextAlign;
      width?: number;
    },
  ): void {
    const width = options.width ?? this.contentWidth;
    const textWidth = this.measure(text, options.font);
    let drawX = options.x;
    if (options.align === 'center') drawX = options.x + (width - textWidth) / 2;
    else if (options.align === 'right') drawX = options.x + width - textWidth;
    this.ops.push({
      kind: 'text',
      text,
      x: drawX,
      y: options.y,
      font: options.font,
      fill: options.color,
    });
  }

  rect(options: {
    x: number;
    y: number;
    width: number;
    height: number;
    fill?: string;
    stroke?: string;
    lineWidth?: number;
    radius?: number;
    shadow?: boolean;
  }): void {
    this.ops.push({ kind: 'rect', ...options });
  }

  line(options: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    stroke: string;
    lineWidth?: number;
    dash?: number[];
  }): void {
    this.ops.push({
      kind: 'line',
      x1: options.x1,
      y1: options.y1,
      x2: options.x2,
      y2: options.y2,
      stroke: options.stroke,
      lineWidth: options.lineWidth ?? 1,
      dash: options.dash,
    });
  }

  image(
    img: HTMLImageElement,
    options: { x: number; y: number; width: number; height: number; radius?: number },
  ): void {
    this.ops.push({ kind: 'image', img, ...options });
  }

  space(px: number): void {
    this.y += px;
  }
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  if (r === 0) {
    ctx.rect(x, y, width, height);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  const naturalWidth = img.naturalWidth;
  const naturalHeight = img.naturalHeight;
  if (!naturalWidth || !naturalHeight) return;
  const scale = Math.max(width / naturalWidth, height / naturalHeight);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  const sourceX = (naturalWidth - sourceWidth) / 2;
  const sourceY = (naturalHeight - sourceHeight) / 2;
  ctx.drawImage(
    img,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    x,
    y,
    width,
    height,
  );
}

function addGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  template: TemplateId,
): void {
  const tile = document.createElement('canvas');
  tile.width = 160;
  tile.height = 160;
  const tileCtx = tile.getContext('2d');
  if (!tileCtx) return;
  const imageData = tileCtx.createImageData(160, 160);
  const dark = template !== 'film';
  for (let index = 0; index < imageData.data.length; index += 4) {
    imageData.data[index] = dark ? 82 : 240;
    imageData.data[index + 1] = dark ? 72 : 226;
    imageData.data[index + 2] = dark ? 52 : 198;
    imageData.data[index + 3] = Math.floor(Math.random() * (dark ? 14 : 15));
  }
  tileCtx.putImageData(imageData, 0, 0);
  const pattern = ctx.createPattern(tile, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

function paintOps(ctx: CanvasRenderingContext2D, ops: DrawOp[]): void {
  for (const op of ops) {
    if (op.kind === 'text') {
      ctx.font = op.font;
      ctx.fillStyle = op.fill;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(op.text, op.x, op.y);
      continue;
    }
    if (op.kind === 'line') {
      ctx.save();
      ctx.strokeStyle = op.stroke;
      ctx.lineWidth = op.lineWidth;
      if (op.dash) ctx.setLineDash(op.dash);
      ctx.beginPath();
      ctx.moveTo(op.x1, op.y1);
      ctx.lineTo(op.x2, op.y2);
      ctx.stroke();
      ctx.restore();
      continue;
    }
    if (op.kind === 'rect') {
      ctx.save();
      if (op.shadow) {
        ctx.shadowColor = 'rgba(48, 37, 20, 0.28)';
        ctx.shadowBlur = 26;
        ctx.shadowOffsetY = 12;
      }
      roundRectPath(ctx, op.x, op.y, op.width, op.height, op.radius ?? 0);
      if (op.fill) {
        ctx.fillStyle = op.fill;
        ctx.fill();
      }
      if (op.stroke) {
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = op.stroke;
        ctx.lineWidth = op.lineWidth ?? 1;
        ctx.stroke();
      }
      ctx.restore();
      continue;
    }
    if (op.kind === 'image') {
      ctx.save();
      if (op.radius && op.radius > 0) {
        roundRectPath(ctx, op.x, op.y, op.width, op.height, op.radius);
        ctx.clip();
      }
      drawImageCover(ctx, op.img, op.x, op.y, op.width, op.height);
      ctx.restore();
    }
  }
}

function phaseScale(width: number, height: number): number {
  if (height <= 0 || width <= 0) return 1;
  return Math.max(
    0.05,
    Math.min(1, MAX_CANVAS_DIMENSION / height, Math.sqrt(MAX_CANVAS_AREA / (width * height))),
  );
}

interface LoadedPhoto {
  img: HTMLImageElement;
  photo: PhotoAsset;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new ExportError('有照片加载失败了，请重试一次。'));
    img.src = url;
  });
}

async function loadPhotoMap(photos: PhotoAsset[]): Promise<Map<string, LoadedPhoto>> {
  try {
    if (document.fonts?.ready) await document.fonts.ready;
  } catch {
    // System fonts are used; ignore font loading failures.
  }
  const entries = await Promise.all(
    photos.map(async (photo) => {
      const img = await loadImage(photo.url);
      return [photo.id, { img, photo }] as const;
    }),
  );
  return new Map(entries);
}

function pickHero(
  photoMap: Map<string, LoadedPhoto>,
  coverPhotoId: string | null,
): LoadedPhoto | null {
  if (coverPhotoId) {
    const selected = photoMap.get(coverPhotoId);
    if (selected) return selected;
  }
  const first = photoMap.values().next().value;
  return first ?? null;
}

interface CaptionLayout {
  caption: string[][];
  meta: string[][];
  captionFont: string;
  metaFont: string;
  captionLineHeight: number;
  metaLineHeight: number;
  gap: number;
  height: number;
}

function measureCaption(
  p: Painter,
  photo: PhotoAsset,
  width: number,
  theme: Theme,
): CaptionLayout {
  const captionFont = fontString(theme.captionSize, theme.captionFont);
  const metaFont = fontString(theme.metaSize, theme.labelFont);
  const captionLineHeight = Math.round(theme.captionSize * 1.45);
  const metaLineHeight = Math.round(theme.metaSize * 1.45);
  const captionText = photo.caption.trim();
  const metaText = photoMetaText(photo);
  const caption = captionText ? p.wrap(captionText, captionFont, width) : [];
  const meta = metaText ? p.wrap(metaText, metaFont, width) : [];
  const gap = caption.length > 0 && meta.length > 0 ? 6 : 0;
  return {
    caption,
    meta,
    captionFont,
    metaFont,
    captionLineHeight,
    metaLineHeight,
    gap,
    height: linesHeight(caption, captionLineHeight) + gap + linesHeight(meta, metaLineHeight),
  };
}

function drawCaption(
  p: Painter,
  layout: CaptionLayout,
  options: {
    x: number;
    y: number;
    width: number;
    align?: CanvasTextAlign;
    theme: Theme;
    captionColor?: string;
    metaColor?: string;
  },
): number {
  let cursor = options.y;
  const captionColor = options.captionColor ?? options.theme.ink;
  const metaColor = options.metaColor ?? options.theme.muted;
  if (layout.caption.length > 0) {
    cursor = p.linesAt(layout.caption, {
      x: options.x,
      y: cursor,
      font: layout.captionFont,
      color: captionColor,
      lineHeight: layout.captionLineHeight,
      align: options.align,
      width: options.width,
    });
  }
  if (layout.meta.length > 0) {
    cursor = p.linesAt(layout.meta, {
      x: options.x,
      y: cursor + layout.gap,
      font: layout.metaFont,
      color: metaColor,
      lineHeight: layout.metaLineHeight,
      align: options.align,
      width: options.width,
    });
  }
  return cursor;
}

interface ChipsOptions {
  x: number;
  y: number;
  maxWidth: number;
  font: string;
  size: number;
  color: string;
  fill?: string;
  stroke?: string;
  paddingX: number;
  paddingY: number;
  gapX: number;
  gapY: number;
  radius: number;
  align?: CanvasTextAlign;
}

function drawChips(p: Painter, items: string[], options: ChipsOptions): number {
  if (items.length === 0) return options.y;
  const chipHeight = options.size + options.paddingY * 2;
  const rows: { text: string; width: number }[][] = [];
  let row: { text: string; width: number }[] = [];
  let rowWidth = 0;

  const flush = () => {
    if (row.length > 0) rows.push(row);
    row = [];
    rowWidth = 0;
  };

  for (const item of items) {
    const chipWidth = p.measure(item, options.font) + options.paddingX * 2;
    const nextWidth = row.length > 0 ? rowWidth + options.gapX + chipWidth : chipWidth;
    if (row.length > 0 && nextWidth > options.maxWidth) flush();
    rowWidth = row.length > 0 ? rowWidth + options.gapX + chipWidth : chipWidth;
    row.push({ text: item, width: chipWidth });
  }
  flush();

  let cursorY = options.y;
  for (const currentRow of rows) {
    const totalWidth =
      currentRow.reduce((sum, chip) => sum + chip.width, 0) + options.gapX * (currentRow.length - 1);
    let cursorX =
      options.align === 'center'
        ? options.x + (options.maxWidth - totalWidth) / 2
        : options.x;
    for (const chip of currentRow) {
      p.rect({
        x: cursorX,
        y: cursorY,
        width: chip.width,
        height: chipHeight,
        fill: options.fill,
        stroke: options.stroke,
        radius: options.radius,
        lineWidth: 1,
      });
      p.ops.push({
        kind: 'text',
        text: chip.text,
        x: cursorX + options.paddingX,
        y: cursorY + options.paddingY,
        font: options.font,
        fill: options.color,
      });
      cursorX += chip.width + options.gapX;
    }
    cursorY += chipHeight + options.gapY;
  }
  return cursorY - options.gapY;
}

// ---------------------------------------------------------------------------
// Journal
// ---------------------------------------------------------------------------

function drawJournalHero(
  p: Painter,
  theme: Theme,
  x: number,
  width: number,
  hero: LoadedPhoto,
  withCaption: boolean,
): void {
  const pad = 18;
  const imageWidth = width - pad * 2;
  const imageHeight = imageWidth * 0.75;
  const captionFont = fontString(theme.captionSize, theme.captionFont);
  const metaFont = fontString(theme.metaSize, theme.labelFont);
  const caption = withCaption ? p.wrap(hero.photo.caption.trim(), captionFont, imageWidth) : [];
  const metaText = photoMetaText(hero.photo);
  const meta = withCaption && metaText ? p.wrap(metaText, metaFont, imageWidth) : [];
  const captionLineHeight = Math.round(theme.captionSize * 1.4);
  const metaLineHeight = Math.round(theme.metaSize * 1.4);
  const captionGap = caption.length > 0 && meta.length > 0 ? 6 : 0;
  const captionHeight =
    linesHeight(caption, captionLineHeight) + captionGap + linesHeight(meta, metaLineHeight);
  const frameHeight = pad + imageHeight + 16 + captionHeight + 34;

  p.rect({
    x,
    y: p.y,
    width,
    height: frameHeight,
    fill: '#fffdf7',
    shadow: true,
    radius: 2,
  });
  p.image(hero.img, {
    x: x + pad,
    y: p.y + pad,
    width: imageWidth,
    height: imageHeight,
    radius: 1,
  });
  p.rect({ x: x + 16, y: p.y - 12, width: 92, height: 28, fill: 'rgba(202,184,148,0.62)', radius: 2 });
  p.rect({
    x: x + width - 108,
    y: p.y - 12,
    width: 92,
    height: 28,
    fill: 'rgba(202,184,148,0.62)',
    radius: 2,
  });

  let captionY = p.y + pad + imageHeight + 16;
  captionY = p.linesAt(caption, {
    x: x + pad,
    y: captionY,
    font: captionFont,
    color: theme.muted,
    lineHeight: captionLineHeight,
    width: imageWidth,
  });
  if (meta.length > 0) {
    p.linesAt(meta, {
      x: x + pad,
      y: captionY + captionGap,
      font: metaFont,
      color: theme.muted,
      lineHeight: metaLineHeight,
      width: imageWidth,
    });
  }
  p.y += frameHeight;
}

function drawJournalPhotos(p: Painter, theme: Theme, items: LoadedPhoto[]): void {
  if (items.length === 0) return;
  const gap = 36;
  const cellWidth = (p.contentWidth - gap) / 2;
  const pad = 16;
  const imageWidth = cellWidth - pad * 2;
  const imageHeight = imageWidth * 0.75;

  for (let start = 0; start < items.length; start += 2) {
    const rowItems = items.slice(start, start + 2);
    const layouts = rowItems.map((item) => {
      const caption = measureCaption(p, item.photo, imageWidth, theme);
      return {
        item,
        caption,
        frameHeight: pad + imageHeight + 14 + caption.height + 28,
      };
    });
    const rowHeight = Math.max(...layouts.map((layout) => layout.frameHeight));

    layouts.forEach((layout, index) => {
      const single = layouts.length === 1;
      const x = single ? (p.width - cellWidth) / 2 : p.padding + index * (cellWidth + gap);
      const y = p.y;
      p.rect({
        x,
        y,
        width: cellWidth,
        height: layout.frameHeight,
        fill: '#fffdf7',
        shadow: true,
        radius: 2,
      });
      p.image(layout.item.img, {
        x: x + pad,
        y: y + pad,
        width: imageWidth,
        height: imageHeight,
        radius: 1,
      });
      p.rect({ x: x + 12, y: y - 11, width: 78, height: 26, fill: 'rgba(202,184,148,0.58)', radius: 2 });
      drawCaption(p, layout.caption, {
        x: x + pad,
        y: y + pad + imageHeight + 14,
        width: imageWidth,
        theme,
        captionColor: theme.muted,
        metaColor: theme.muted,
      });
    });
    p.y += rowHeight + 36;
  }
}

function drawJournalCover(p: Painter, theme: Theme, report: Report, hero: LoadedPhoto | null): void {
  p.space(40);
  p.textAt(TEMPLATE_KICKERS.journal, {
    x: p.padding,
    y: p.y,
    font: fontString(22, SANS, 500),
    color: theme.muted,
    align: 'center',
    width: p.contentWidth,
  });
  p.space(46);
  p.paragraphs(report.title, {
    x: p.padding + 30,
    maxWidth: p.contentWidth - 60,
    font: fontString(82, HAND),
    color: theme.ink,
    lineHeight: Math.round(82 * 1.32),
    align: 'center',
  });
  p.space(10);
  p.line({
    x1: p.width / 2 - 96,
    y1: p.y,
    x2: p.width / 2 + 96,
    y2: p.y,
    stroke: theme.accent,
    lineWidth: 2,
  });
  p.space(30);
  p.y = drawChips(p, report.keywords, {
    x: p.padding,
    y: p.y,
    maxWidth: p.contentWidth,
    font: fontString(23, SANS, 500),
    size: 23,
    color: theme.ink,
    fill: 'rgba(255,253,247,0.6)',
    stroke: theme.rule,
    paddingX: 18,
    paddingY: 10,
    gapX: 12,
    gapY: 12,
    radius: 999,
    align: 'center',
  });
  p.space(46);
  if (hero) {
    const width = Math.min(p.contentWidth - 40, 760);
    drawJournalHero(p, theme, (p.width - width) / 2, width, hero, true);
    p.space(24);
  }
}

function drawJournalSection(
  p: Painter,
  theme: Theme,
  section: ReportSection,
  index: number,
  items: LoadedPhoto[],
): void {
  p.space(58);
  p.textAt(String(index + 1).padStart(2, '0'), {
    x: p.padding,
    y: p.y,
    font: fontString(22, SANS, 600),
    color: theme.accent,
  });
  p.space(40);
  p.paragraphs(section.heading, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(50, HAND),
    color: theme.ink,
    lineHeight: 68,
  });
  p.space(26);
  if (items.length > 0) {
    drawJournalPhotos(p, theme, items);
    p.space(14);
  }
  p.paragraphs(section.body, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(33, SERIF),
    color: theme.ink,
    lineHeight: Math.round(33 * 1.95),
    paragraphGap: 26,
  });
  p.space(8);
}

function drawJournalEnding(p: Painter, theme: Theme, report: Report): void {
  p.space(58);
  p.paragraphs(report.closing, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(33, SERIF),
    color: theme.ink,
    lineHeight: 64,
    paragraphGap: 26,
  });
  p.space(46);

  const noteX = p.padding + 24;
  const noteWidth = p.contentWidth - 48;
  const textFont = fontString(30, SERIF);
  const labelFont = fontString(30, HAND);
  const innerX = noteX + 32;
  const innerWidth = noteWidth - 64;
  const textParagraphs = p.wrap(report.futureMessage, textFont, innerWidth);
  const textHeight = linesHeight(textParagraphs, 58, 20);
  const labelHeight = 42;
  const boxHeight = 32 * 2 + labelHeight + 14 + textHeight;
  const boxY = p.y;
  p.rect({
    x: noteX,
    y: boxY,
    width: noteWidth,
    height: boxHeight,
    fill: 'rgba(255,253,247,0.55)',
    stroke: 'rgba(111,120,87,0.34)',
    radius: 8,
    lineWidth: 1.5,
  });
  p.textAt('给 2027 的自己', {
    x: innerX,
    y: boxY + 32,
    font: labelFont,
    color: theme.accent,
  });
  p.linesAt(textParagraphs, {
    x: innerX,
    y: boxY + 32 + labelHeight + 14,
    font: textFont,
    color: theme.ink,
    lineHeight: 58,
    paragraphGap: 20,
    width: innerWidth,
  });
  p.y = boxY + boxHeight + 16;
  p.space(50);
  p.line({
    x1: p.width / 2 - 60,
    y1: p.y,
    x2: p.width / 2 + 60,
    y2: p.y,
    stroke: theme.accent,
    lineWidth: 1.5,
  });
  p.space(28);
  p.textAt(TEMPLATE_FOOTERS.journal, {
    x: p.padding,
    y: p.y,
    font: fontString(24, HAND),
    color: theme.accent,
    align: 'center',
    width: p.contentWidth,
  });
  p.space(36);
}

// ---------------------------------------------------------------------------
// Magazine
// ---------------------------------------------------------------------------

function drawMagazineKeywords(p: Painter, theme: Theme, keywords: string[]): void {
  if (keywords.length === 0) return;
  p.textAt('年度关键词', {
    x: p.padding,
    y: p.y,
    font: fontString(20, SANS, 600),
    color: theme.accent,
  });
  p.space(32);
  p.paragraphs(keywords.join('  /  '), {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(24, SANS),
    color: theme.ink,
    lineHeight: 38,
  });
}

function drawMagazinePhotoFull(
  p: Painter,
  theme: Theme,
  item: LoadedPhoto,
  withCaption: boolean,
): void {
  const imageHeight = p.contentWidth / 1.5;
  p.image(item.img, {
    x: p.padding,
    y: p.y,
    width: p.contentWidth,
    height: imageHeight,
  });
  p.y += imageHeight;
  if (!withCaption) return;
  const caption = measureCaption(p, item.photo, p.contentWidth, theme);
  if (caption.height <= 0) return;
  p.space(16);
  drawCaption(p, caption, {
    x: p.padding,
    y: p.y,
    width: p.contentWidth,
    theme,
    captionColor: theme.ink,
    metaColor: theme.muted,
  });
  p.y += caption.height;
}

function drawMagazineCover(
  p: Painter,
  theme: Theme,
  report: Report,
  hero: LoadedPhoto | null,
): void {
  p.space(32);
  p.textAt(TEMPLATE_KICKERS.magazine, {
    x: p.padding,
    y: p.y,
    font: fontString(22, SANS, 600),
    color: theme.muted,
  });
  p.space(100);
  p.textAt('2026', {
    x: p.padding,
    y: p.y,
    font: fontString(168, SERIF, 600),
    color: theme.ink,
  });
  p.space(184);
  p.line({
    x1: p.padding,
    y1: p.y,
    x2: p.width - p.padding,
    y2: p.y,
    stroke: theme.ink,
    lineWidth: 2,
  });
  p.space(34);
  p.paragraphs(report.title, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(theme.titleSize, SERIF, 500),
    color: theme.ink,
    lineHeight: Math.round(theme.titleSize * 1.24),
  });
  p.space(28);
  drawMagazineKeywords(p, theme, report.keywords);
  p.space(36);
  if (hero) {
    drawMagazinePhotoFull(p, theme, hero, true);
    p.space(10);
  }
}

function drawMagazineSection(
  p: Painter,
  theme: Theme,
  report: Report,
  section: ReportSection,
  index: number,
  items: LoadedPhoto[],
): void {
  p.space(64);
  p.line({
    x1: p.padding,
    y1: p.y,
    x2: p.width - p.padding,
    y2: p.y,
    stroke: theme.rule,
    lineWidth: 1.5,
  });
  p.space(30);
  p.textAt(
    `${String(index + 1).padStart(2, '0')}  /  ${String(report.sections.length).padStart(2, '0')}`,
    {
      x: p.padding,
      y: p.y,
      font: fontString(20, SANS, 600),
      color: theme.accent,
    },
  );
  p.space(38);
  p.paragraphs(section.heading, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(theme.headingSize, SERIF, 500),
    color: theme.ink,
    lineHeight: Math.round(theme.headingSize * 1.25),
  });
  p.space(26);
  if (items.length > 0) {
    items.forEach((item, itemIndex) => {
      drawMagazinePhotoFull(p, theme, item, true);
      if (itemIndex < items.length - 1) p.space(32);
    });
    p.space(32);
  }
  p.paragraphs(section.body, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(theme.bodySize, SERIF),
    color: theme.ink,
    lineHeight: Math.round(theme.bodySize * theme.lineHeightFactor),
    paragraphGap: theme.paragraphGap,
  });
  p.space(12);
}

function drawMagazineEnding(p: Painter, theme: Theme, report: Report): void {
  p.space(56);
  p.line({
    x1: p.padding,
    y1: p.y,
    x2: p.width - p.padding,
    y2: p.y,
    stroke: theme.rule,
    lineWidth: 1.5,
  });
  p.space(36);
  p.paragraphs(report.closing, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(34, SERIF),
    color: theme.ink,
    lineHeight: 64,
    paragraphGap: 24,
  });
  p.space(50);
  p.line({
    x1: p.padding,
    y1: p.y,
    x2: p.width - p.padding,
    y2: p.y,
    stroke: theme.rule,
    lineWidth: 1.5,
  });
  p.space(28);
  p.textAt('TO 2027', {
    x: p.padding,
    y: p.y,
    font: fontString(20, SANS, 600),
    color: theme.accent,
  });
  p.space(30);
  p.paragraphs(report.futureMessage, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(32, SERIF),
    color: theme.ink,
    lineHeight: 62,
    paragraphGap: 22,
  });
  p.space(58);
  p.line({
    x1: p.padding,
    y1: p.y,
    x2: p.width - p.padding,
    y2: p.y,
    stroke: theme.rule,
    lineWidth: 1.5,
  });
  p.space(24);
  p.textAt(TEMPLATE_FOOTERS.magazine, {
    x: p.padding,
    y: p.y,
    font: fontString(18, SANS, 500),
    color: theme.muted,
  });
  p.space(30);
}

// ---------------------------------------------------------------------------
// Film
// ---------------------------------------------------------------------------

function drawFilmFrame(
  p: Painter,
  img: HTMLImageElement,
  x: number,
  y: number,
  outerWidth: number,
): { bottom: number; innerWidth: number; innerHeight: number } {
  const innerWidth = outerWidth - 20;
  const innerHeight = innerWidth / 1.5;
  const strip = 28;
  const frameHeight = strip * 2 + innerHeight;
  p.rect({
    x,
    y,
    width: outerWidth,
    height: frameHeight,
    fill: '#13120f',
    stroke: 'rgba(241,232,213,0.16)',
    radius: 4,
    lineWidth: 1,
  });
  p.image(img, {
    x: x + 10,
    y: y + strip,
    width: innerWidth,
    height: innerHeight,
    radius: 1,
  });
  for (let holeX = x + 16; holeX <= x + outerWidth - 22; holeX += 30) {
    p.rect({
      x: holeX,
      y: y + 10,
      width: 14,
      height: 8,
      fill: 'rgba(226,216,194,0.72)',
      radius: 2,
    });
    p.rect({
      x: holeX,
      y: y + strip + innerHeight + 10,
      width: 14,
      height: 8,
      fill: 'rgba(226,216,194,0.72)',
      radius: 2,
    });
  }
  return { bottom: y + frameHeight, innerWidth, innerHeight };
}

function drawFilmCaptions(
  p: Painter,
  theme: Theme,
  item: LoadedPhoto,
  x: number,
  y: number,
  width: number,
  align: CanvasTextAlign = 'center',
): number {
  const caption = measureCaption(p, item.photo, width, theme);
  if (caption.height <= 0) return y;
  return drawCaption(p, caption, {
    x,
    y,
    width,
    align,
    theme,
    captionColor: theme.ink,
    metaColor: theme.muted,
  });
}

function drawFilmCover(p: Painter, theme: Theme, report: Report, hero: LoadedPhoto | null): void {
  p.space(28);
  p.textAt(TEMPLATE_KICKERS.film, {
    x: p.padding,
    y: p.y,
    font: fontString(20, MONO, 500),
    color: theme.accent,
    align: 'center',
    width: p.contentWidth,
  });
  p.space(42);
  p.paragraphs(report.title, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(78, SERIF, 500),
    color: theme.ink,
    lineHeight: 102,
    align: 'center',
  });
  p.space(26);
  p.y = drawChips(p, report.keywords, {
    x: p.padding,
    y: p.y,
    maxWidth: p.contentWidth,
    font: fontString(18, MONO, 400),
    size: 18,
    color: theme.ink,
    fill: 'rgba(255,255,255,0.035)',
    stroke: 'rgba(241,232,213,0.26)',
    paddingX: 16,
    paddingY: 9,
    gapX: 12,
    gapY: 12,
    radius: 6,
    align: 'center',
  });
  p.space(38);
  if (hero) {
    const outerWidth = p.contentWidth - 40;
    const x = (p.width - outerWidth) / 2;
    const frame = drawFilmFrame(p, hero.img, x, p.y, outerWidth);
    p.y = frame.bottom + 18;
    p.y = drawFilmCaptions(p, theme, hero, x + 10, p.y, frame.innerWidth);
    p.space(30);
  }
}

function drawFilmPhotos(p: Painter, theme: Theme, items: LoadedPhoto[]): void {
  if (items.length === 0) return;
  const gap = 36;
  for (let start = 0; start < items.length; start += 2) {
    const rowItems = items.slice(start, start + 2);
    const single = rowItems.length === 1;
    const outerWidth = single ? p.contentWidth : (p.contentWidth - gap) / 2;
    const layouts = rowItems.map((item) => {
      const innerWidth = outerWidth - 20;
      const innerHeight = innerWidth / 1.5;
      const frameHeight = 28 * 2 + innerHeight;
      const caption = measureCaption(p, item.photo, innerWidth, theme);
      return {
        item,
        frameHeight,
        caption,
        cellHeight: frameHeight + (caption.height > 0 ? 14 + caption.height : 0),
      };
    });
    const rowHeight = Math.max(...layouts.map((layout) => layout.cellHeight));
    layouts.forEach((layout, index) => {
      const x = single ? p.padding : p.padding + index * (outerWidth + gap);
      const y = p.y;
      const frame = drawFilmFrame(p, layout.item.img, x, y, outerWidth);
      if (layout.caption.height > 0) {
        drawCaption(p, layout.caption, {
          x: x + 10,
          y: frame.bottom + 14,
          width: frame.innerWidth,
          align: 'center',
          theme,
          captionColor: theme.ink,
          metaColor: theme.muted,
        });
      }
    });
    p.y += rowHeight + 36;
  }
}

function drawFilmSection(
  p: Painter,
  theme: Theme,
  section: ReportSection,
  index: number,
  items: LoadedPhoto[],
): void {
  p.space(60);
  p.textAt(`FRAME ${String(index + 1).padStart(2, '0')}`, {
    x: p.padding,
    y: p.y,
    font: fontString(20, MONO, 500),
    color: theme.accent,
  });
  p.space(36);
  p.paragraphs(section.heading, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(46, SERIF, 500),
    color: theme.ink,
    lineHeight: 60,
  });
  p.space(26);
  if (items.length > 0) {
    drawFilmPhotos(p, theme, items);
    p.space(4);
  }
  p.paragraphs(section.body, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(31, SERIF),
    color: theme.ink,
    lineHeight: 60,
    paragraphGap: 26,
  });
  p.space(10);
}

function drawFilmEnding(p: Painter, theme: Theme, report: Report): void {
  p.space(56);
  p.paragraphs(report.closing, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(32, SERIF),
    color: theme.ink,
    lineHeight: 62,
    paragraphGap: 26,
  });
  p.space(48);
  p.line({
    x1: p.padding,
    y1: p.y,
    x2: p.width - p.padding,
    y2: p.y,
    stroke: theme.rule,
    lineWidth: 1,
  });
  p.space(28);
  p.textAt('TO 2027', {
    x: p.padding,
    y: p.y,
    font: fontString(20, MONO, 500),
    color: theme.accent,
    align: 'center',
    width: p.contentWidth,
  });
  p.space(32);
  p.paragraphs(report.futureMessage, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(32, SERIF),
    color: theme.ink,
    lineHeight: 62,
    paragraphGap: 22,
    align: 'center',
  });
  p.space(52);
  p.textAt(TEMPLATE_FOOTERS.film, {
    x: p.padding,
    y: p.y,
    font: fontString(20, MONO, 500),
    color: theme.accent,
    align: 'center',
    width: p.contentWidth,
  });
  p.space(30);
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

function buildReportPainter(
  report: Report,
  photoMap: Map<string, LoadedPhoto>,
  coverPhotoId: string | null,
  template: TemplateId,
): { painter: Painter; theme: Theme; height: number } {
  const theme = THEMES[template];
  const p = new Painter(EXPORT_WIDTH, theme.padding);
  const hero = pickHero(photoMap, coverPhotoId);
  const prepared = report.sections.map((section) => ({
    section,
    items: section.photoIds
      .map((photoId) => photoMap.get(photoId))
      .filter((item): item is LoadedPhoto => item !== undefined),
  }));

  if (template === 'journal') {
    drawJournalCover(p, theme, report, hero);
    p.paragraphs(report.opening, {
      x: p.padding,
      maxWidth: p.contentWidth,
      font: fontString(theme.openingSize, SERIF),
      color: theme.ink,
      lineHeight: 68,
      paragraphGap: 26,
    });
    prepared.forEach((entry, index) =>
      drawJournalSection(p, theme, entry.section, index, entry.items),
    );
    drawJournalEnding(p, theme, report);
  } else if (template === 'magazine') {
    drawMagazineCover(p, theme, report, hero);
    p.paragraphs(report.opening, {
      x: p.padding,
      maxWidth: p.contentWidth,
      font: fontString(theme.openingSize, SERIF),
      color: theme.ink,
      lineHeight: 64,
      paragraphGap: 24,
    });
    prepared.forEach((entry, index) =>
      drawMagazineSection(p, theme, report, entry.section, index, entry.items),
    );
    drawMagazineEnding(p, theme, report);
  } else {
    drawFilmCover(p, theme, report, hero);
    p.paragraphs(report.opening, {
      x: p.padding,
      maxWidth: p.contentWidth,
      font: fontString(theme.openingSize, SERIF),
      color: theme.ink,
      lineHeight: 64,
      paragraphGap: 26,
    });
    prepared.forEach((entry, index) =>
      drawFilmSection(p, theme, entry.section, index, entry.items),
    );
    drawFilmEnding(p, theme, report);
  }

  p.y += theme.paddingBottom;
  return { painter: p, theme, height: Math.max(1, Math.ceil(p.y)) };
}

// ---------------------------------------------------------------------------
// Cover card
// ---------------------------------------------------------------------------

function finishCoverCard(
  p: Painter,
  theme: Theme,
  template: TemplateId,
): { painter: Painter; theme: Theme; height: number } {
  const bottomPad = 64;
  const footerSize = template === 'journal' ? 24 : template === 'film' ? 20 : 18;
  const footerHeight = Math.ceil(footerSize * 1.5);
  const footerFont =
    template === 'journal'
      ? fontString(footerSize, HAND)
      : template === 'film'
        ? fontString(footerSize, MONO, 500)
        : fontString(footerSize, SANS, 500);
  const footerColor = template === 'magazine' ? theme.muted : theme.accent;
  const footerY = Math.max(p.y + 64, CARD_MIN_HEIGHT - bottomPad - footerHeight);
  p.textAt(TEMPLATE_FOOTERS[template], {
    x: p.padding,
    y: footerY,
    font: footerFont,
    color: footerColor,
    align: template === 'magazine' ? 'left' : 'center',
    width: p.contentWidth,
  });
  p.y = footerY + footerHeight + bottomPad;
  return { painter: p, theme, height: Math.max(CARD_MIN_HEIGHT, Math.ceil(p.y)) };
}

function buildCoverCardPainter(
  report: Report,
  photoMap: Map<string, LoadedPhoto>,
  coverPhotoId: string | null,
  template: TemplateId,
): { painter: Painter; theme: Theme; height: number } {
  const theme = THEMES[template];
  const cardPadding = template === 'film' ? 72 : 84;
  const p = new Painter(EXPORT_WIDTH, cardPadding);
  const hero = pickHero(photoMap, coverPhotoId);

  if (template === 'journal') {
    p.space(62);
    p.textAt(TEMPLATE_KICKERS.journal, {
      x: p.padding,
      y: p.y,
      font: fontString(22, SANS, 500),
      color: theme.muted,
      align: 'center',
      width: p.contentWidth,
    });
    p.space(42);
    p.paragraphs(report.title, {
      x: p.padding + 10,
      maxWidth: p.contentWidth - 20,
      font: fontString(90, HAND),
      color: theme.ink,
      lineHeight: 120,
      align: 'center',
    });
    p.space(12);
    p.line({
      x1: p.width / 2 - 100,
      y1: p.y,
      x2: p.width / 2 + 100,
      y2: p.y,
      stroke: theme.accent,
      lineWidth: 2,
    });
    p.space(30);
    p.y = drawChips(p, report.keywords, {
      x: p.padding,
      y: p.y,
      maxWidth: p.contentWidth,
      font: fontString(23, SANS, 500),
      size: 23,
      color: theme.ink,
      fill: 'rgba(255,253,247,0.6)',
      stroke: theme.rule,
      paddingX: 18,
      paddingY: 10,
      gapX: 12,
      gapY: 12,
      radius: 999,
      align: 'center',
    });
    p.space(46);
    if (hero) {
      const width = Math.min(p.contentWidth - 20, 820);
      drawJournalHero(p, theme, (p.width - width) / 2, width, hero, false);
    }
    return finishCoverCard(p, theme, template);
  }

  if (template === 'magazine') {
    p.space(58);
    p.textAt(TEMPLATE_KICKERS.magazine, {
      x: p.padding,
      y: p.y,
      font: fontString(22, SANS, 600),
      color: theme.muted,
    });
    p.space(76);
    p.textAt('2026', {
      x: p.padding,
      y: p.y,
      font: fontString(150, SERIF, 600),
      color: theme.ink,
    });
    p.space(166);
    p.line({
      x1: p.padding,
      y1: p.y,
      x2: p.width - p.padding,
      y2: p.y,
      stroke: theme.ink,
      lineWidth: 2,
    });
    p.space(32);
    p.paragraphs(report.title, {
      x: p.padding,
      maxWidth: p.contentWidth,
      font: fontString(66, SERIF, 500),
      color: theme.ink,
      lineHeight: 86,
    });
    p.space(26);
    drawMagazineKeywords(p, theme, report.keywords);
    p.space(34);
    if (hero) drawMagazinePhotoFull(p, theme, hero, false);
    return finishCoverCard(p, theme, template);
  }

  p.space(54);
  p.textAt(TEMPLATE_KICKERS.film, {
    x: p.padding,
    y: p.y,
    font: fontString(20, MONO, 500),
    color: theme.accent,
    align: 'center',
    width: p.contentWidth,
  });
  p.space(40);
  p.paragraphs(report.title, {
    x: p.padding,
    maxWidth: p.contentWidth,
    font: fontString(84, SERIF, 500),
    color: theme.ink,
    lineHeight: 108,
    align: 'center',
  });
  p.space(26);
  p.y = drawChips(p, report.keywords, {
    x: p.padding,
    y: p.y,
    maxWidth: p.contentWidth,
    font: fontString(18, MONO, 400),
    size: 18,
    color: theme.ink,
    fill: 'rgba(255,255,255,0.035)',
    stroke: 'rgba(241,232,213,0.26)',
    paddingX: 16,
    paddingY: 9,
    gapX: 12,
    gapY: 12,
    radius: 6,
    align: 'center',
  });
  p.space(40);
  if (hero) {
    const width = Math.min(p.contentWidth - 20, 820);
    drawFilmFrame(p, hero.img, (p.width - width) / 2, p.y, width);
    p.y += 28 * 2 + (width - 20) / 1.5;
  }
  return finishCoverCard(p, theme, template);
}

// ---------------------------------------------------------------------------
// Fixed-aspect cards and photo wall
// ---------------------------------------------------------------------------

type FixedCardFormat = 'share34' | 'story916';

interface TextBlock {
  lines: string[];
  font: string;
  lineHeight: number;
  height: number;
}

interface CardFooter {
  font: string;
  color: string;
  height: number;
  align: CanvasTextAlign;
}

interface KickerStyle {
  font: string;
  color: string;
  height: number;
  align: CanvasTextAlign;
}

function cardFooterSpec(theme: Theme, template: TemplateId): CardFooter {
  const size = template === 'journal' ? 24 : template === 'film' ? 20 : 18;
  const font =
    template === 'journal'
      ? fontString(size, HAND)
      : template === 'film'
        ? fontString(size, MONO, 500)
        : fontString(size, SANS, 500);
  return {
    font,
    color: template === 'magazine' ? theme.muted : theme.accent,
    height: Math.ceil(size * 1.5),
    align: template === 'magazine' ? 'left' : 'center',
  };
}

function cardKickerSpec(theme: Theme, template: TemplateId): KickerStyle {
  const size = template === 'film' ? 20 : 22;
  const font =
    template === 'journal'
      ? fontString(size, SANS, 500)
      : template === 'film'
        ? fontString(size, MONO, 500)
        : fontString(size, SANS, 600);
  return {
    font,
    color: template === 'film' ? theme.accent : theme.muted,
    height: Math.ceil(size * 1.5),
    align: template === 'magazine' ? 'left' : 'center',
  };
}

function firstParagraphOf(text: string): string {
  return (
    String(text || '')
      .replace(/\r\n?/g, '\n')
      .split(/\n{2,}/)
      .map((part) => part.trim())
      .filter(Boolean)[0] || ''
  );
}

function clampedLines(
  p: Painter,
  text: string,
  font: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  if (maxLines <= 0 || !text.trim()) return [];
  const raw = p.wrap(text, font, maxWidth).flat();
  if (raw.length <= maxLines) return raw;
  const lines = raw.slice(0, maxLines);
  let last = lines[lines.length - 1] || '';
  while (last.length > 1 && p.measure(`${last}…`, font) > maxWidth) {
    last = last.slice(0, -1);
  }
  lines[lines.length - 1] = `${last}…`;
  return lines;
}

function fixedTitleBlock(
  p: Painter,
  text: string,
  theme: Theme,
  format: FixedCardFormat,
): TextBlock {
  const source = text.trim() || '我的 2026';
  const weight = theme.id === 'journal' ? 400 : 500;
  const lineFactor = theme.id === 'journal' ? 1.32 : 1.24;
  const maxLines = format === 'story916' ? 3 : 2;
  for (let size = theme.titleSize; size >= 36; size -= 2) {
    const font = fontString(size, theme.titleFont, weight);
    const raw = p.wrap(source, font, p.contentWidth).flat();
    if (raw.length <= maxLines) {
      const lineHeight = Math.round(size * lineFactor);
      return { lines: raw, font, lineHeight, height: lineHeight * raw.length };
    }
  }
  const size = 36;
  const font = fontString(size, theme.titleFont, weight);
  const lines = clampedLines(p, source, font, p.contentWidth, maxLines);
  const lineHeight = Math.round(size * lineFactor);
  return { lines, font, lineHeight, height: lineHeight * lines.length };
}

function fixedQuoteBlock(
  p: Painter,
  text: string,
  theme: Theme,
  format: FixedCardFormat,
): TextBlock {
  const size = format === 'share34' ? 28 : 31;
  const maxLines = format === 'share34' ? 2 : 4;
  const font = fontString(size, theme.bodyFont);
  const lines = clampedLines(p, firstParagraphOf(text), font, p.contentWidth, maxLines);
  const lineHeight = Math.round(size * 1.7);
  return { lines, font, lineHeight, height: lineHeight * lines.length };
}

function cardQuoteText(report: Report, format: FixedCardFormat): string {
  if (format === 'share34') {
    return (
      firstParagraphOf(report.moments) ||
      firstParagraphOf(report.opening) ||
      firstParagraphOf(report.sections[0]?.body || '')
    );
  }
  return (
    firstParagraphOf(report.opening) ||
    firstParagraphOf(report.moments) ||
    firstParagraphOf(report.sections[0]?.body || '')
  );
}

function drawCardPhoto(
  p: Painter,
  theme: Theme,
  template: TemplateId,
  hero: LoadedPhoto,
  box: { x: number; y: number; width: number; height: number },
): void {
  const { x, y, width, height } = box;
  if (height < 80) return;
  if (template === 'journal') {
    const mat = Math.max(6, Math.min(18, Math.floor(Math.min(width, height) * 0.04)));
    p.rect({ x, y, width, height, fill: '#fffdf7', radius: 2, shadow: true });
    p.image(hero.img, {
      x: x + mat,
      y: y + mat,
      width: width - mat * 2,
      height: height - mat * 2,
      radius: 1,
    });
    const tapeWidth = Math.min(92, Math.max(48, width * 0.12));
    p.rect({
      x: x + 18,
      y: y + 8,
      width: tapeWidth,
      height: 22,
      fill: 'rgba(202,184,148,0.64)',
      radius: 2,
    });
    p.rect({
      x: x + width - 18 - tapeWidth,
      y: y + 8,
      width: tapeWidth,
      height: 22,
      fill: 'rgba(202,184,148,0.64)',
      radius: 2,
    });
    return;
  }
  if (template === 'film') {
    const strip = Math.max(16, Math.min(26, Math.floor(height * 0.08)));
    const inset = 10;
    p.rect({ x, y, width, height, fill: '#13120f', radius: 3 });
    p.image(hero.img, {
      x: x + inset,
      y: y + strip,
      width: width - inset * 2,
      height: Math.max(1, height - strip * 2),
      radius: 1,
    });
    const holeWidth = 18;
    const holeHeight = 6;
    const count = Math.max(4, Math.floor((width - 20) / 64));
    const gap = Math.max(6, (width - 20 - count * holeWidth) / (count + 1));
    for (let index = 0; index < count; index += 1) {
      const holeX = x + 10 + gap + index * (holeWidth + gap);
      p.rect({
        x: holeX,
        y: y + Math.max(3, Math.floor(strip / 2) - Math.floor(holeHeight / 2)),
        width: holeWidth,
        height: holeHeight,
        fill: 'rgba(241,232,213,0.55)',
        radius: 1,
      });
      p.rect({
        x: holeX,
        y: y + height - strip + Math.max(3, Math.floor(strip / 2) - Math.floor(holeHeight / 2)),
        width: holeWidth,
        height: holeHeight,
        fill: 'rgba(241,232,213,0.55)',
        radius: 1,
      });
    }
    return;
  }
  p.image(hero.img, { x, y, width, height });
  p.rect({ x, y, width, height, stroke: theme.rule, lineWidth: 1 });
}

function drawCardYearPlaceholder(
  p: Painter,
  theme: Theme,
  box: { x: number; y: number; width: number; height: number },
): void {
  if (box.height < 120) return;
  const size = Math.min(190, Math.max(72, Math.round(box.height * 0.36)));
  const font = fontString(size, theme.titleFont, theme.id === 'journal' ? 400 : 500);
  p.textAt('2026', {
    x: box.x,
    y: box.y + (box.height - size) / 2,
    font,
    color: theme.rule,
    align: 'center',
    width: box.width,
  });
  const ruleWidth = Math.min(120, box.width * 0.18);
  p.line({
    x1: box.x + (box.width - ruleWidth) / 2,
    y1: box.y + box.height / 2 + size * 0.64,
    x2: box.x + (box.width + ruleWidth) / 2,
    y2: box.y + box.height / 2 + size * 0.64,
    stroke: theme.rule,
    lineWidth: 1,
  });
}

function buildQuoteCardPainter(
  report: Report,
  photoMap: Map<string, LoadedPhoto>,
  coverPhotoId: string | null,
  template: TemplateId,
  format: FixedCardFormat,
): { painter: Painter; theme: Theme; height: number } {
  const theme = THEMES[template];
  const targetHeight = format === 'story916' ? STORY_CARD_916_HEIGHT : SHARE_CARD_34_HEIGHT;
  const p = new Painter(EXPORT_WIDTH, theme.padding);
  const hero = pickHero(photoMap, coverPhotoId);
  const kicker = cardKickerSpec(theme, template);
  const footer = cardFooterSpec(theme, template);
  const centered = template !== 'magazine';
  const align: CanvasTextAlign = centered ? 'center' : 'left';
  const bottomPad = 64;

  p.textAt(TEMPLATE_KICKERS[template], {
    x: p.padding,
    y: p.y,
    font: kicker.font,
    color: kicker.color,
    align,
    width: p.contentWidth,
  });
  p.space(kicker.height + 22);

  const title = fixedTitleBlock(p, report.title, theme, format);
  p.linesAt(
    title.lines.map((line) => [line]),
    {
      x: p.padding,
      y: p.y,
      font: title.font,
      color: theme.ink,
      lineHeight: title.lineHeight,
      align,
      width: p.contentWidth,
    },
  );
  p.y += title.height;
  p.space(24);

  const ruleWidth = template === 'magazine' ? p.contentWidth : Math.min(220, p.contentWidth * 0.26);
  const ruleX = centered ? p.padding + (p.contentWidth - ruleWidth) / 2 : p.padding;
  p.line({
    x1: ruleX,
    y1: p.y,
    x2: ruleX + ruleWidth,
    y2: p.y,
    stroke: template === 'magazine' ? theme.ink : theme.accent,
    lineWidth: 2,
  });
  p.space(30);

  const quote = fixedQuoteBlock(p, cardQuoteText(report, format), theme, format);
  const footerY = targetHeight - bottomPad - footer.height;
  const quoteTop = quote.height > 0 ? footerY - 40 - quote.height : footerY - 34;
  const photoTop = p.y + 2;
  const photoBottom = quote.height > 0 ? quoteTop - 26 : footerY - 38;
  const photoBox = {
    x: p.padding,
    y: photoTop,
    width: p.contentWidth,
    height: Math.max(0, photoBottom - photoTop),
  };

  if (photoBox.height >= 100) {
    if (hero) drawCardPhoto(p, theme, template, hero, photoBox);
    else drawCardYearPlaceholder(p, theme, photoBox);
  }

  if (quote.lines.length > 0) {
    p.linesAt(
      quote.lines.map((line) => [line]),
      {
        x: p.padding,
        y: quoteTop,
        font: quote.font,
        color: theme.ink,
        lineHeight: quote.lineHeight,
        align,
        width: p.contentWidth,
      },
    );
  }

  p.textAt(TEMPLATE_FOOTERS[template], {
    x: p.padding,
    y: footerY,
    font: footer.font,
    color: footer.color,
    align: footer.align,
    width: p.contentWidth,
  });

  return { painter: p, theme, height: targetHeight };
}

function buildAnnualCoverPainter(
  report: Report,
  photoMap: Map<string, LoadedPhoto>,
  coverPhotoId: string | null,
  template: TemplateId,
): { painter: Painter; theme: Theme; height: number } {
  const theme = THEMES[template];
  const p = new Painter(EXPORT_WIDTH, theme.padding);
  const hero = pickHero(photoMap, coverPhotoId);
  if (template === 'journal') drawJournalCover(p, theme, report, hero);
  else if (template === 'magazine') drawMagazineCover(p, theme, report, hero);
  else drawFilmCover(p, theme, report, hero);

  const footer = cardFooterSpec(theme, template);
  const bottomPad = 64;
  const footerY = Math.max(p.y + 52, ANNUAL_COVER_MIN_HEIGHT - bottomPad - footer.height);
  p.textAt(TEMPLATE_FOOTERS[template], {
    x: p.padding,
    y: footerY,
    font: footer.font,
    color: footer.color,
    align: footer.align,
    width: p.contentWidth,
  });
  const height = Math.max(ANNUAL_COVER_MIN_HEIGHT, Math.ceil(footerY + footer.height + bottomPad));
  return { painter: p, theme, height };
}

function drawPhotoWallHeader(p: Painter, theme: Theme, template: TemplateId): void {
  const kicker = cardKickerSpec(theme, template);
  const centered = template !== 'magazine';
  const align: CanvasTextAlign = centered ? 'center' : 'left';
  p.textAt(TEMPLATE_KICKERS[template], {
    x: p.padding,
    y: p.y,
    font: kicker.font,
    color: kicker.color,
    align,
    width: p.contentWidth,
  });
  p.space(kicker.height + 18);

  const titleSize = Math.round(theme.titleSize * 0.78);
  const titleLineHeight = Math.round(titleSize * 1.2);
  const titleFont = fontString(titleSize, theme.titleFont, theme.id === 'journal' ? 400 : 500);
  p.textAt('照片墙', {
    x: p.padding,
    y: p.y,
    font: titleFont,
    color: theme.ink,
    align,
    width: p.contentWidth,
  });
  p.space(titleLineHeight + 20);

  const ruleWidth = template === 'magazine' ? p.contentWidth : Math.min(180, p.contentWidth * 0.22);
  const ruleX = centered ? p.padding + (p.contentWidth - ruleWidth) / 2 : p.padding;
  p.line({
    x1: ruleX,
    y1: p.y,
    x2: ruleX + ruleWidth,
    y2: p.y,
    stroke: template === 'magazine' ? theme.ink : theme.accent,
    lineWidth: 2,
  });
  p.space(28);
}

function drawPhotoWallGrid(p: Painter, theme: Theme, template: TemplateId, items: LoadedPhoto[]): void {
  if (items.length === 0) return;
  const cols = Math.min(3, items.length);
  const gap = template === 'magazine' ? 2 : template === 'film' ? 10 : 5;
  const cellWidth = (p.contentWidth - gap * (cols - 1)) / cols;
  const cellHeight =
    template === 'film'
      ? Math.round(((cellWidth - 10) * 2) / 3 + 16)
      : cellWidth;

  let y = p.y;
  for (let start = 0; start < items.length; start += cols) {
    for (let offset = 0; offset < cols; offset += 1) {
      const item = items[start + offset];
      if (!item) continue;
      const x = p.padding + offset * (cellWidth + gap);
      if (template === 'journal') {
        const mat = 6;
        p.rect({ x, y, width: cellWidth, height: cellWidth, fill: '#fffdf7', radius: 2, shadow: true });
        p.image(item.img, {
          x: x + mat,
          y: y + mat,
          width: cellWidth - mat * 2,
          height: cellWidth - mat * 2,
        });
      } else if (template === 'film') {
        const imageHeight = ((cellWidth - 10) * 2) / 3;
        p.rect({ x, y, width: cellWidth, height: cellHeight, fill: '#13120f', radius: 3 });
        p.image(item.img, {
          x: x + 5,
          y: y + 8,
          width: cellWidth - 10,
          height: imageHeight,
        });
      } else {
        p.image(item.img, { x, y, width: cellWidth, height: cellWidth });
      }
    }
    y += cellHeight + gap;
  }
  p.y = y - gap;
}

function drawPhotoWallFilm(p: Painter, theme: Theme, items: LoadedPhoto[]): void {
  if (items.length === 0) return;
  const cols = items.length === 1 ? 1 : 2;
  const gap = 18;
  const columnWidth = (p.contentWidth - gap * (cols - 1)) / cols;
  let y = p.y;
  for (let start = 0; start < items.length; start += cols) {
    let rowBottom = y;
    for (let offset = 0; offset < cols; offset += 1) {
      const item = items[start + offset];
      if (!item) continue;
      const x = p.padding + offset * (columnWidth + gap);
      const frame = drawFilmFrame(p, item.img, x, y, columnWidth);
      let cursor = frame.bottom + 14;
      const caption = measureCaption(p, item.photo, frame.innerWidth, theme);
      if (caption.height > 0) {
        cursor = drawCaption(p, caption, {
          x: x + 10,
          y: cursor,
          width: frame.innerWidth,
          align: 'center',
          theme,
          captionColor: theme.ink,
          metaColor: theme.muted,
        });
      }
      rowBottom = Math.max(rowBottom, cursor);
    }
    y = rowBottom + gap;
  }
  p.y = y - gap;
}

function drawPhotoWallMasonry(p: Painter, theme: Theme, items: LoadedPhoto[]): void {
  if (items.length === 0) return;
  const gapX = 18;
  const gapY = 18;
  const columnWidth = (p.contentWidth - gapX) / 2;
  const pieces = items.map((item) => {
    const ratio = item.img.naturalWidth > 0 && item.img.naturalHeight > 0
      ? item.img.naturalHeight / item.img.naturalWidth
      : 0.75;
    const imageHeight = columnWidth * ratio;
    const caption = measureCaption(p, item.photo, columnWidth, theme);
    return {
      item,
      imageHeight,
      caption,
      totalHeight: imageHeight + (caption.height > 0 ? 10 + caption.height : 0),
    };
  });

  let split = items.length;
  if (items.length > 1) {
    let best = Number.POSITIVE_INFINITY;
    for (let index = 1; index < items.length; index += 1) {
      const left = pieces.slice(0, index).reduce((sum, piece) => sum + piece.totalHeight, 0) +
        gapY * (index - 1);
      const right = pieces.slice(index).reduce((sum, piece) => sum + piece.totalHeight, 0) +
        gapY * (items.length - index - 1);
      const tallest = Math.max(left, right);
      if (tallest < best) {
        best = tallest;
        split = index;
      }
    }
  }

  const drawColumn = (columnItems: typeof pieces, x: number): number => {
    let y = p.y;
    for (const piece of columnItems) {
      p.image(piece.item.img, {
        x,
        y,
        width: columnWidth,
        height: piece.imageHeight,
      });
      y += piece.imageHeight;
      if (piece.caption.height > 0) {
        y += 10;
        y = drawCaption(p, piece.caption, {
          x,
          y,
          width: columnWidth,
          theme,
          captionColor: theme.ink,
          metaColor: theme.muted,
        });
      }
      y += gapY;
    }
    return Math.max(p.y, y - gapY);
  };

  const leftBottom = drawColumn(pieces.slice(0, split), p.padding);
  const rightBottom = drawColumn(pieces.slice(split), p.padding + columnWidth + gapX);
  p.y = Math.max(leftBottom, rightBottom);
}

function buildPhotoWallPainter(
  items: LoadedPhoto[],
  template: TemplateId,
  layout: PhotoWallLayout,
): { painter: Painter; theme: Theme; height: number } {
  const theme = THEMES[template];
  const p = new Painter(EXPORT_WIDTH, theme.padding);
  drawPhotoWallHeader(p, theme, template);
  if (layout === 'grid') drawPhotoWallGrid(p, theme, template, items);
  else if (layout === 'film') drawPhotoWallFilm(p, theme, items);
  else drawPhotoWallMasonry(p, theme, items);
  p.space(44);

  const footer = cardFooterSpec(theme, template);
  p.textAt(TEMPLATE_FOOTERS[template], {
    x: p.padding,
    y: p.y,
    font: footer.font,
    color: footer.color,
    align: footer.align,
    width: p.contentWidth,
  });
  p.y += footer.height + 54;
  return { painter: p, theme, height: Math.max(1, Math.ceil(p.y)) };
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new ExportError('图片生成失败了，请重试一次。'));
      },
      'image/jpeg',
      0.94,
    );
  });
}

async function renderPainter(
  painter: Painter,
  height: number,
  theme: Theme,
  template: TemplateId,
): Promise<ExportImageResult> {
  const scale = phaseScale(painter.width, height);
  const outputWidth = Math.max(1, Math.round(painter.width * scale));
  const outputHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ExportError('浏览器无法创建画布，请换一个浏览器再试。');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, painter.width, height);
  addGrain(ctx, painter.width, height, template);
  paintOps(ctx, painter.ops);
  const blob = await canvasToBlob(canvas);
  return { blob, width: outputWidth, height: outputHeight };
}

export interface ExportReportOptions {
  report: Report;
  photos: PhotoAsset[];
  coverPhotoId: string | null;
  template: TemplateId;
}

export async function exportReportImage(options: ExportReportOptions): Promise<ExportImageResult> {
  const photoMap = await loadPhotoMap(options.photos);
  const { painter, theme, height } = buildReportPainter(
    options.report,
    photoMap,
    options.coverPhotoId,
    options.template,
  );
  return renderPainter(painter, height, theme, options.template);
}

export async function exportCoverCard(options: ExportReportOptions): Promise<ExportImageResult> {
  const photoMap = await loadPhotoMap(options.photos);
  const { painter, theme, height } = buildCoverCardPainter(
    options.report,
    photoMap,
    options.coverPhotoId,
    options.template,
  );
  return renderPainter(painter, height, theme, options.template);
}

export async function exportAnnualCover(options: ExportReportOptions): Promise<ExportImageResult> {
  const photoMap = await loadPhotoMap(options.photos);
  const { painter, theme, height } = buildAnnualCoverPainter(
    options.report,
    photoMap,
    options.coverPhotoId,
    options.template,
  );
  return renderPainter(painter, height, theme, options.template);
}

export async function exportShareCard34(options: ExportReportOptions): Promise<ExportImageResult> {
  const photoMap = await loadPhotoMap(options.photos);
  const { painter, theme, height } = buildQuoteCardPainter(
    options.report,
    photoMap,
    options.coverPhotoId,
    options.template,
    'share34',
  );
  return renderPainter(painter, height, theme, options.template);
}

export async function exportStoryCard916(options: ExportReportOptions): Promise<ExportImageResult> {
  const photoMap = await loadPhotoMap(options.photos);
  const { painter, theme, height } = buildQuoteCardPainter(
    options.report,
    photoMap,
    options.coverPhotoId,
    options.template,
    'story916',
  );
  return renderPainter(painter, height, theme, options.template);
}

export interface ExportPhotoWallOptions {
  photos: PhotoAsset[];
  template: TemplateId;
  layout: PhotoWallLayout;
}

export async function exportPhotoWall(options: ExportPhotoWallOptions): Promise<ExportImageResult> {
  if (options.photos.length === 0) {
    throw new ExportError('还没有可导出到照片墙的照片。');
  }
  const photoMap = await loadPhotoMap(options.photos);
  const items = options.photos
    .map((photo) => photoMap.get(photo.id))
    .filter((item): item is LoadedPhoto => item !== undefined);
  if (items.length === 0) {
    throw new ExportError('照片加载失败了，请刷新后再试。');
  }
  const { painter, theme, height } = buildPhotoWallPainter(items, options.template, options.layout);
  return renderPainter(painter, height, theme, options.template);
}
