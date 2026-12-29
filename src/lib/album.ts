import {
  ALBUM_MODULE_OPTIONS,
  DEFAULT_ALBUM_MODULE_ORDER,
  MEMORY_PRESET_OPTIONS,
} from '../data/options';
import type {
  AlbumModuleId,
  AlbumModuleSetting,
  AlbumState,
  DataCard,
  MemoryItem,
  MoodEntry,
  PhotoMeta,
  Report,
  WishItem,
  YearEvent,
} from '../types';

export function createDefaultModules(): AlbumModuleSetting[] {
  return DEFAULT_ALBUM_MODULE_ORDER.map((id) => ({ id, visible: true }));
}

export function createPresetMemories(): MemoryItem[] {
  return MEMORY_PRESET_OPTIONS.map((option) => ({
    id: `preset-${option.kind}`,
    kind: option.kind,
    label: option.label,
    text: '',
  }));
}

export function createDefaultMoods(): MoodEntry[] {
  return Array.from({ length: 12 }, (_, index) => ({
    month: index + 1,
    score: null,
    note: '',
  }));
}

export function createEmptyAlbum(): AlbumState {
  return {
    modules: createDefaultModules(),
    dataCards: [],
    memories: createPresetMemories(),
    moods: createDefaultMoods(),
    photoWallLayout: 'grid',
    wishes: [],
    futureLetter: '',
  };
}

export function albumModuleHasContent(
  id: AlbumModuleId,
  album: AlbumState,
  report: Report | null,
  events: YearEvent[],
  photos: Pick<PhotoMeta, 'id'>[],
): boolean {
  switch (id) {
    case 'cover':
      return Boolean(report);
    case 'body':
      return Boolean(report && (report.opening.trim() || report.sections.length || report.closing.trim()));
    case 'timeline':
      return events.some((event) => event.description.trim());
    case 'keywords':
      return Boolean(report?.keywords.some((keyword) => keyword.trim()));
    case 'data':
      return album.dataCards.some((card) => card.label.trim() && card.value.trim());
    case 'memories':
      return album.memories.some((item) => item.text.trim());
    case 'mood':
      return album.moods.some((entry) => entry.score !== null || entry.note.trim());
    case 'photos':
      return photos.length > 0;
    case 'future':
      return Boolean(
        report?.futureMessage.trim() ||
          album.wishes.some((wish) => wish.text.trim()) ||
          album.futureLetter.trim(),
      );
    default:
      return false;
  }
}

export function albumHasContent(album: AlbumState): boolean {
  return Boolean(
    album.dataCards.some((card) => card.label.trim() && card.value.trim()) ||
      album.memories.some((item) => item.text.trim()) ||
      album.moods.some((entry) => entry.score !== null || entry.note.trim()) ||
      album.wishes.some((wish) => wish.text.trim()) ||
      album.futureLetter.trim(),
  );
}

export function orderedModules(album: AlbumState): AlbumModuleSetting[] {
  const known = new Set(ALBUM_MODULE_OPTIONS.map((option) => option.id));
  const seen = new Set<AlbumModuleId>();
  const ordered: AlbumModuleSetting[] = [];
  for (const setting of album.modules) {
    if (!known.has(setting.id) || seen.has(setting.id)) continue;
    seen.add(setting.id);
    ordered.push({ id: setting.id, visible: setting.visible !== false });
  }
  for (const id of DEFAULT_ALBUM_MODULE_ORDER) {
    if (!seen.has(id)) ordered.push({ id, visible: true });
  }
  return ordered;
}

export function displayDataCards(cards: DataCard[]): DataCard[] {
  return cards.filter((card) => card.label.trim() && card.value.trim());
}

export function displayMemories(items: MemoryItem[]): MemoryItem[] {
  return items.filter((item) => item.text.trim());
}

export function displayWishes(wishes: WishItem[]): WishItem[] {
  return wishes.filter((wish) => wish.text.trim());
}

export function moodPoints(moods: MoodEntry[]): { month: number; score: number }[] {
  return moods
    .filter((entry) => entry.score !== null)
    .map((entry) => ({ month: entry.month, score: entry.score as number }));
}

export function moduleLabel(id: AlbumModuleId): string {
  return ALBUM_MODULE_OPTIONS.find((option) => option.id === id)?.label ?? id;
}
