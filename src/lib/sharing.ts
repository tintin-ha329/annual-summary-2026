import { readLocalStorage, writeLocalStorage } from './draft';
import type { DraftState } from '../types';

export interface Snapshot {
  title: string;
  keywords: string[];
  opening: string;
  cover: string | null;
  sections: { heading: string; body: string; images: string[] }[];
  closing: string;
  futureMessage: string;
}

export interface Receipt {
  id: string;
  key: string;
  expires: number;
}

export const SHARE_KEY = 'annual2026:links:v1';

export function receipts(): Receipt[] {
  try {
    const list = JSON.parse(readLocalStorage(SHARE_KEY) || '[]');
    return list.filter((v: Receipt) => /^[\w-]{24}$/.test(v.id) && v.expires > Date.now());
  } catch {
    return [];
  }
}

export function shareUrl(id: string) {
  return window.location.origin + '/#/s/' + id;
}

export function visibleReport(state: DraftState, photos: boolean, letter: boolean): Snapshot {
  const report = state.report!;
  const urls = new Map(state.photos.map(p => [p.id, p.url]));
  // Explicit allowlist: the draft and Report both carry private source material.
  return {
    title: report.title.trim(),
    keywords: report.keywords,
    opening: report.opening,
    cover: photos ? urls.get(state.coverPhotoId ?? '') ?? null : null,
    sections: report.sections.map(({ heading, body, photoIds }) => ({
      heading, body, images: photos ? photoIds.flatMap(id => urls.get(id) ?? []) : [],
    })),
    closing: report.closing,
    futureMessage: letter ? report.futureMessage : '',
  };
}

async function thumbnail(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement('canvas');
  const ratio = Math.min(1, 800 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.76);
}

export async function publish(snapshot: Snapshot) {
  const data: Snapshot = { ...snapshot, cover: snapshot.cover ? await thumbnail(snapshot.cover) : null, sections: [] };
  for (const section of snapshot.sections) {
    const images = [];
    for (const image of section.images) images.push(await thumbnail(image));
    data.sections.push({ ...section, images });
  }
  const response = await fetch('/api/shares', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || '创建链接失败，请稍后再试。');
  const list = [result as Receipt, ...receipts()];
  const saved = writeLocalStorage(SHARE_KEY, JSON.stringify(list));
  return { list, saved };
}

export async function revoke(item: Receipt) {
  const response = await fetch('/api/shares/' + item.id + '/revoke', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: item.key }),
  });
  if (!response.ok && response.status !== 404) throw Error('撤销失败，请重试。');
  writeLocalStorage(SHARE_KEY, JSON.stringify(receipts().filter(v => v.id !== item.id)));
  return response.ok;
}
