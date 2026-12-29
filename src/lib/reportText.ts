import type { PhotoMeta, Report } from '../types';

export function reportToPlainText(report: Report): string {
  const parts: string[] = [];
  if (report.title.trim()) parts.push(report.title.trim());
  if (report.opening.trim()) parts.push(report.opening.trim());
  for (const section of report.sections) {
    const heading = section.heading.trim();
    const body = section.body.trim();
    if (!body) continue;
    parts.push(heading ? `${heading}\n${body}` : body);
  }
  if (report.closing.trim()) parts.push(report.closing.trim());
  if (report.futureMessage.trim()) parts.push(`给 2027 的自己\n${report.futureMessage.trim()}`);
  if (report.keywords.length > 0) parts.push(`年度关键词：${report.keywords.join(' / ')}`);
  return parts.join('\n\n');
}

export function photoMetaText(photo: Pick<PhotoMeta, 'dateText' | 'location'>): string {
  return [photo.dateText.trim(), photo.location.trim()].filter(Boolean).join(' · ');
}

export function safeFilenamePart(value: string): string {
  const cleaned = value
    .replace(/[\\/:*?"<>|\r\n\t]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28);
  return cleaned || '2026年度总结';
}
