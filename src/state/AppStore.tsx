import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { GUIDED_QUESTIONS, LIMITS } from '../data/options';
import {
  AUTOSAVE_STORAGE_KEY,
  DRAFT_STORAGE_KEY,
  createEmptyDraft,
  hasContent as stateHasContent,
  hydrateDraft,
  parseStoredDraft,
  readLocalStorage,
  removeLocalStorage,
  serializeDraft,
  writeLocalStorage,
} from '../lib/draft';
import {
  clearPhotoBlobs,
  deletePhotoBlob,
  getAllPhotoBlobs,
  getAllPhotoIds,
  putPhotoBlob,
} from '../lib/idb';
import { ImageProcessError, processImageFile, validateImageFile } from '../lib/image';
import { SHARE_KEY } from '../lib/sharing';
import { uid } from '../lib/ids';
import type {
  AlbumState,
  DraftState,
  PhotoAsset,
  Report,
  Step,
  StyleSettings,
  YearEvent,
} from '../types';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface AddPhotosResult {
  added: number;
  errors: string[];
}

export interface AppStoreValue {
  ready: boolean;
  state: DraftState;
  autosave: boolean;
  saveStatus: SaveStatus;
  savedAt: number | null;
  hasDraft: boolean;
  setAutosave: (value: boolean) => void;
  saveNow: () => Promise<boolean>;
  clearLocalData: () => Promise<void>;
  updateFreeText: (value: string) => void;
  updateGuided: (id: string, value: string) => void;
  addEvent: () => void;
  updateEvent: (id: string, patch: Partial<Pick<YearEvent, 'month' | 'description'>>) => void;
  removeEvent: (id: string) => void;
  addPhotos: (
    files: File[],
    onProgress?: (done: number, total: number) => void,
  ) => Promise<AddPhotosResult>;
  updatePhoto: (
    id: string,
    patch: Partial<Pick<PhotoAsset, 'caption' | 'dateText' | 'location' | 'link'>>,
  ) => void;
  removePhoto: (id: string) => void;
  movePhoto: (id: string, direction: -1 | 1) => void;
  reorderPhoto: (fromId: string, toId: string) => void;
  setCover: (id: string) => void;
  updateStyle: (patch: Partial<StyleSettings>) => void;
  goToStep: (step: Step) => void;
  nextStep: () => void;
  previousStep: () => void;
  applyReport: (report: Report, options?: { goToStep5?: boolean }) => void;
  updateReport: (updater: (report: Report) => Report) => void;
  replaceReport: (report: Report, index: number | null) => void;
  revision: { before: Report; after: Report; index: number | null } | null;
  undoReplacement: () => void;
  updateAlbum: (updater: (album: AlbumState) => AlbumState) => void;
  setConsent: (value: boolean) => void;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DraftState>(createEmptyDraft);
  const [revision, setRevision] = useState<AppStoreValue['revision']>(null);
  const [ready, setReady] = useState(false);
  const [autosave, setAutosaveState] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const stateRef = useRef(state);
  const autosaveRef = useRef(autosave);
  const persistedIds = useRef<Set<string>>(new Set());
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());
  const autoTimerRef = useRef<number | null>(null);
  const photoProcessingRef = useRef(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    autosaveRef.current = autosave;
  }, [autosave]);

  // ---- load local draft -------------------------------------------------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const storedAuto = readLocalStorage(AUTOSAVE_STORAGE_KEY);
      if (!cancelled) setAutosaveState(storedAuto !== '0');

      const persisted = parseStoredDraft(readLocalStorage(DRAFT_STORAGE_KEY));
      if (!persisted) {
        // Remove orphaned photo blobs left by an interrupted save.
        try {
          await clearPhotoBlobs();
        } catch {
          // Storage can be unavailable in some private-browsing modes.
        }
        if (!cancelled) setReady(true);
        return;
      }

      let blobs = new Map<string, Blob>();
      try {
        blobs = await getAllPhotoBlobs();
      } catch {
        blobs = new Map();
      }
      if (cancelled) return;

      const hydrated = hydrateDraft(persisted, blobs);
      persistedIds.current = new Set(hydrated.photos.map((photo) => photo.id));
      setState(hydrated);
      setSaveStatus(stateHasContent(hydrated) ? 'saved' : 'idle');
      setReady(true);
    })().catch(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // ---- persistence primitives ------------------------------------------
  const persistSnapshot = useCallback(async (snapshot: DraftState): Promise<boolean> => {
    try {
      const written = writeLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(serializeDraft(snapshot)));
      if (!written) return false;

      for (const photo of snapshot.photos) {
        if (!persistedIds.current.has(photo.id)) {
          await putPhotoBlob(photo.id, photo.blob);
          persistedIds.current.add(photo.id);
        }
      }

      const keep = new Set(snapshot.photos.map((photo) => photo.id));
      const storedIds = await getAllPhotoIds();
      for (const id of storedIds) {
        if (!keep.has(id)) {
          await deletePhotoBlob(id);
          persistedIds.current.delete(id);
        }
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const enqueuePersist = useCallback(
    (snapshot: DraftState): Promise<boolean> => {
      const next = saveChain.current.then(() => persistSnapshot(snapshot));
      saveChain.current = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
    [persistSnapshot],
  );

  const enqueueClearStorage = useCallback((): Promise<void> => {
    const next = saveChain.current.then(async () => {
      removeLocalStorage(DRAFT_STORAGE_KEY);
      persistedIds.current.clear();
      try {
        await clearPhotoBlobs();
      } catch {
        // Ignore storage restrictions.
      }
    });
    saveChain.current = next.then(
      () => undefined,
      () => undefined,
    );
    return next.catch(() => undefined);
  }, []);

  // ---- autosave ---------------------------------------------------------
  useEffect(() => {
    if (!ready) return;
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    if (!autosave) return;

    if (!stateHasContent(state)) {
      let cancelled = false;
      const timer = window.setTimeout(async () => {
        await enqueueClearStorage();
        if (!cancelled) {
          setSaveStatus('idle');
          setSavedAt(null);
        }
      }, 300);
      autoTimerRef.current = timer;
      return () => {
        cancelled = true;
        if (autoTimerRef.current === timer) {
          window.clearTimeout(timer);
          autoTimerRef.current = null;
        }
      };
    }

    let cancelled = false;
    setSaveStatus('saving');
    const snapshot = state;
    const timer = window.setTimeout(async () => {
      const ok = await enqueuePersist(snapshot);
      if (!cancelled) {
        setSaveStatus(ok ? 'saved' : 'error');
        if (ok) setSavedAt(Date.now());
      }
    }, 600);
    autoTimerRef.current = timer;
    return () => {
      cancelled = true;
      if (autoTimerRef.current === timer) {
        window.clearTimeout(timer);
        autoTimerRef.current = null;
      }
    };
  }, [state, autosave, ready, enqueuePersist, enqueueClearStorage]);

  // ---- flush on page hide / warn when autosave is off -------------------
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!autosaveRef.current && stateHasContent(stateRef.current)) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const onPageHide = () => {
      if (!autosaveRef.current || !stateHasContent(stateRef.current)) return;
      const snapshot = stateRef.current;
      writeLocalStorage(DRAFT_STORAGE_KEY, JSON.stringify(serializeDraft(snapshot)));
      void enqueuePersist(snapshot);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [enqueuePersist]);

  // ---- actions ----------------------------------------------------------
  const updateFreeText = useCallback((value: string) => {
    setState((prev) => ({ ...prev, freeText: value.slice(0, LIMITS.freeText) }));
  }, []);

  const updateGuided = useCallback((id: string, value: string) => {
    if (!GUIDED_QUESTIONS.some((question) => question.id === id)) return;
    setState((prev) => ({
      ...prev,
      guided: { ...prev.guided, [id]: value.slice(0, LIMITS.guidedAnswer) },
    }));
  }, []);

  const addEvent = useCallback(() => {
    setState((prev) => {
      if (prev.events.length >= LIMITS.maxEvents) return prev;
      return {
        ...prev,
        events: [...prev.events, { id: uid('e-'), month: null, description: '' }],
      };
    });
  }, []);

  const updateEvent = useCallback(
    (id: string, patch: Partial<Pick<YearEvent, 'month' | 'description'>>) => {
      setState((prev) => ({
        ...prev,
        events: prev.events.map((event) => {
          if (event.id !== id) return event;
          return {
            ...event,
            ...(patch.month !== undefined ? { month: patch.month } : {}),
            ...(patch.description !== undefined
              ? { description: patch.description.slice(0, LIMITS.eventDescription) }
              : {}),
          };
        }),
      }));
    },
    [],
  );

  const removeEvent = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.filter((event) => event.id !== id),
      photos: prev.photos.map((photo) =>
        photo.link === `event:${id}` ? { ...photo, link: '' } : photo,
      ),
    }));
  }, []);

  const addPhotos = useCallback(
    async (
      files: File[],
      onProgress?: (done: number, total: number) => void,
    ): Promise<AddPhotosResult> => {
      if (photoProcessingRef.current) {
        return { added: 0, errors: ['上一批照片还在处理，请稍等一下。'] };
      }
      photoProcessingRef.current = true;
      const errors: string[] = [];
      try {
        const remaining = Math.max(0, LIMITS.maxPhotos - stateRef.current.photos.length);
        if (remaining <= 0) {
          return { added: 0, errors: [`最多可以放 ${LIMITS.maxPhotos} 张照片。`] };
        }
        let acceptedFiles = files;
        if (files.length > remaining) {
          errors.push(`最多可以放 ${LIMITS.maxPhotos} 张照片，已保留先选的 ${remaining} 张。`);
          acceptedFiles = files.slice(0, remaining);
        }

        const added: PhotoAsset[] = [];
        for (let index = 0; index < acceptedFiles.length; index += 1) {
          const file = acceptedFiles[index];
          const validation = validateImageFile(file);
          if (validation) {
            errors.push(validation);
          } else {
            try {
              const processed = await processImageFile(file);
              added.push({
                id: uid('p-'),
                name: file.name || '照片',
                width: processed.width,
                height: processed.height,
                size: processed.blob.size,
                caption: '',
                dateText: '',
                location: '',
                link: '',
                createdAt: Date.now(),
                blob: processed.blob,
                url: URL.createObjectURL(processed.blob),
              });
            } catch (error) {
              errors.push(
                error instanceof ImageProcessError
                  ? error.message
                  : `「${file.name}」处理失败，请换一张试试。`,
              );
            }
          }
          onProgress?.(index + 1, acceptedFiles.length);
        }

        if (added.length > 0) {
          setState((prev) => {
            const remainingNow = Math.max(0, LIMITS.maxPhotos - prev.photos.length);
            const toAdd = added.slice(0, remainingNow);
            if (toAdd.length === 0) return prev;
            const photos = [...prev.photos, ...toAdd];
            return {
              ...prev,
              photos,
              coverPhotoId: prev.coverPhotoId ?? toAdd[0].id,
            };
          });
        }
        return { added: added.length, errors };
      } finally {
        photoProcessingRef.current = false;
      }
    },
    [],
  );

  const updatePhoto = useCallback(
    (
      id: string,
      patch: Partial<Pick<PhotoAsset, 'caption' | 'dateText' | 'location' | 'link'>>,
    ) => {
      setState((prev) => ({
        ...prev,
        photos: prev.photos.map((photo) => {
          if (photo.id !== id) return photo;
          return {
            ...photo,
            ...(patch.caption !== undefined
              ? { caption: patch.caption.slice(0, LIMITS.caption) }
              : {}),
            ...(patch.dateText !== undefined
              ? { dateText: patch.dateText.slice(0, LIMITS.dateText) }
              : {}),
            ...(patch.location !== undefined
              ? { location: patch.location.slice(0, LIMITS.location) }
              : {}),
            ...(patch.link !== undefined ? { link: patch.link } : {}),
          };
        }),
      }));
    },
    [],
  );

  const removePhoto = useCallback((id: string) => {
    const photo = stateRef.current.photos.find((item) => item.id === id);
    setState((prev) => {
      if (!prev.photos.some((item) => item.id === id)) return prev;
      const photos = prev.photos.filter((item) => item.id !== id);
      const coverPhotoId =
        prev.coverPhotoId === id ? (photos[0]?.id ?? null) : prev.coverPhotoId;
      let report = prev.report
        ? {
            ...prev.report,
            sections: prev.report.sections.map((section) => ({
              ...section,
              photoIds: section.photoIds.filter((photoId) => photoId !== id),
            })),
          }
        : prev.report;
      if (report && coverPhotoId && coverPhotoId !== prev.coverPhotoId) {
        report = {
          ...report,
          sections: report.sections.map((section) => ({
            ...section,
            photoIds: section.photoIds.filter((photoId) => photoId !== coverPhotoId),
          })),
        };
      }
      return { ...prev, photos, coverPhotoId, report };
    });
    if (photo) window.setTimeout(() => URL.revokeObjectURL(photo.url), 800);
  }, []);

  const movePhoto = useCallback((id: string, direction: -1 | 1) => {
    setState((prev) => {
      const index = prev.photos.findIndex((photo) => photo.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= prev.photos.length) return prev;
      const photos = [...prev.photos];
      [photos[index], photos[target]] = [photos[target], photos[index]];
      return { ...prev, photos };
    });
  }, []);

  const reorderPhoto = useCallback((fromId: string, toId: string) => {
    setState((prev) => {
      const fromIndex = prev.photos.findIndex((photo) => photo.id === fromId);
      const toIndex = prev.photos.findIndex((photo) => photo.id === toId);
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return prev;
      const photos = [...prev.photos];
      const [moved] = photos.splice(fromIndex, 1);
      photos.splice(toIndex, 0, moved);
      return { ...prev, photos };
    });
  }, []);

  const setCover = useCallback((id: string) => {
    setState((prev) => {
      if (!prev.photos.some((photo) => photo.id === id)) return prev;
      const report = prev.report
        ? {
            ...prev.report,
            sections: prev.report.sections.map((section) => ({
              ...section,
              photoIds: section.photoIds.filter((photoId) => photoId !== id),
            })),
          }
        : prev.report;
      return { ...prev, coverPhotoId: id, report };
    });
  }, []);

  const updateStyle = useCallback((patch: Partial<StyleSettings>) => {
    setState((prev) => ({ ...prev, style: { ...prev.style, ...patch } }));
  }, []);

  const goToStep = useCallback((step: Step) => {
    setState((prev) => {
      if (step > prev.maxStep) return prev;
      return prev.step === step ? prev : { ...prev, step };
    });
  }, []);

  const nextStep = useCallback(() => {
    setState((prev) => {
      if (prev.step >= 5) return prev;
      if (prev.step === 4 && !prev.report) return prev;
      const next = (prev.step + 1) as Step;
      return { ...prev, step: next, maxStep: Math.max(prev.maxStep, next) as Step };
    });
  }, []);

  const previousStep = useCallback(() => {
    setState((prev) => {
      if (prev.step <= 1) return prev;
      return { ...prev, step: (prev.step - 1) as Step };
    });
  }, []);

  const applyReport = useCallback((report: Report, options?: { goToStep5?: boolean }) => {
    const goToStep5 = options?.goToStep5 !== false;
    setState((prev) => ({
      ...prev,
      report,
      step: goToStep5 ? 5 : prev.step,
      maxStep: 5,
    }));
  }, []);

  const updateReport = useCallback((updater: (report: Report) => Report) => {
    setState((prev) => (prev.report ? { ...prev, report: updater(prev.report) } : prev));
  }, []);

  const replaceReport = useCallback((report: Report, index: number | null) => {
    const before = stateRef.current.report;
    if (!before) return;
    setRevision({ before, after: report, index });
    applyReport(report);
  }, [applyReport]);

  const undoReplacement = useCallback(() => {
    if (!revision) return;
    const { before, index } = revision;
    setState(prev => {
      if (!prev.report) return prev;
      if (index !== null) {
        const { heading, body } = before.sections[index];
        const sections = prev.report.sections.map((s, i) => i === index ? { ...s, heading, body } : s);
        return { ...prev, report: { ...prev.report, sections } };
      }
      const available = new Set(prev.photos.filter(p => p.id !== prev.coverPhotoId).map(p => p.id));
      return { ...prev, report: { ...before, sections: before.sections.map(s =>
        ({ ...s, photoIds: s.photoIds.filter(id => available.has(id)) })) } };
    });
    setRevision(null);
  }, [revision]);

  const updateAlbum = useCallback((updater: (album: AlbumState) => AlbumState) => {
    setState((prev) => ({ ...prev, album: updater(prev.album) }));
  }, []);

  const setConsent = useCallback((value: boolean) => {
    setState((prev) => (prev.consent === value ? prev : { ...prev, consent: value }));
  }, []);

  const setAutosave = useCallback((value: boolean) => {
    setAutosaveState(value);
    writeLocalStorage(AUTOSAVE_STORAGE_KEY, value ? '1' : '0');
  }, []);

  const saveNow = useCallback(async (): Promise<boolean> => {
    const snapshot = stateRef.current;
    if (!stateHasContent(snapshot)) {
      await enqueueClearStorage();
      setSaveStatus('idle');
      setSavedAt(null);
      return true;
    }
    setSaveStatus('saving');
    const ok = await enqueuePersist(snapshot);
    setSaveStatus(ok ? 'saved' : 'error');
    if (ok) setSavedAt(Date.now());
    return ok;
  }, [enqueuePersist, enqueueClearStorage]);

  const clearLocalData = useCallback(async () => {
    if (autoTimerRef.current !== null) {
      window.clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
    const photos = stateRef.current.photos;
    for (const photo of photos) URL.revokeObjectURL(photo.url);
    await saveChain.current.catch(() => undefined);
    removeLocalStorage(DRAFT_STORAGE_KEY);
    removeLocalStorage(AUTOSAVE_STORAGE_KEY);
    removeLocalStorage(SHARE_KEY);
    persistedIds.current.clear();
    try {
      await clearPhotoBlobs();
    } catch {
      // Ignore storage restrictions.
    }
    setAutosaveState(true);
    setRevision(null);
    setState(createEmptyDraft());
    setSaveStatus('idle');
    setSavedAt(null);
  }, []);

  const hasDraft = useMemo(() => stateHasContent(state), [state]);

  const value = useMemo<AppStoreValue>(
    () => ({
      ready,
      state,
      autosave,
      saveStatus,
      savedAt,
      hasDraft,
      setAutosave,
      saveNow,
      clearLocalData,
      updateFreeText,
      updateGuided,
      addEvent,
      updateEvent,
      removeEvent,
      addPhotos,
      updatePhoto,
      removePhoto,
      movePhoto,
      reorderPhoto,
      setCover,
      updateStyle,
      goToStep,
      nextStep,
      previousStep,
      applyReport,
      updateReport,
      replaceReport,
      revision,
      undoReplacement,
      updateAlbum,
      setConsent,
    }),
    [
      ready,
      state,
      autosave,
      saveStatus,
      savedAt,
      hasDraft,
      setAutosave,
      saveNow,
      clearLocalData,
      updateFreeText,
      updateGuided,
      addEvent,
      updateEvent,
      removeEvent,
      addPhotos,
      updatePhoto,
      removePhoto,
      movePhoto,
      reorderPhoto,
      setCover,
      updateStyle,
      goToStep,
      nextStep,
      previousStep,
      applyReport,
      updateReport,
      replaceReport,
      revision,
      undoReplacement,
      updateAlbum,
      setConsent,
    ],
  );

  return <AppStoreContext.Provider value={value}>{children}</AppStoreContext.Provider>;
}

export function useAppStore(): AppStoreValue {
  const context = useContext(AppStoreContext);
  if (!context) throw new Error('useAppStore must be used inside AppStoreProvider');
  return context;
}
