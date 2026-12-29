import { useCallback, useEffect, useRef, useState } from 'react';
import { GENERATION_STAGES, LIMITS } from '../data/options';
import {
  AIRequestError,
  buildAIInput,
  countFactChars,
  generateFullReport,
  polishLetterText,
  regenerateSectionText,
} from '../lib/ai';
import type { AISectionRaw, DraftState, Report, SectionRevision } from '../types';
import { useUi } from '../state/UiProvider';

export interface GenerationError {
  message: string;
  code: string;
  retryAfter?: number;
}

export interface AIGenerationValue {
  busy: 'full' | 'section' | 'letter' | null;
  busySectionIndex: number | null;
  fullError: GenerationError | null;
  clearFullError: () => void;
  stageIndex: number;
  cooldownRemaining: number;
  runFull: (state: DraftState) => Promise<Report | null>;
  runSection: (
    state: DraftState,
    sectionIndex: number,
    revision?: SectionRevision,
  ) => Promise<AISectionRaw | null>;
  runLetter: (text: string) => Promise<string | null>;
}

function toGenerationError(error: unknown): GenerationError {
  if (error instanceof AIRequestError) {
    return { message: error.message, code: error.code, retryAfter: error.retryAfter };
  }
  return {
    message: '生成失败，请稍后再试。你的内容仍然保留在本机。',
    code: 'UNKNOWN',
  };
}

export function useAIGeneration(): AIGenerationValue {
  const { toast } = useUi();
  const [busy, setBusy] = useState<'full' | 'section' | 'letter' | null>(null);
  const [busySectionIndex, setBusySectionIndex] = useState<number | null>(null);
  const [fullError, setFullError] = useState<GenerationError | null>(null);
  const [stageIndex, setStageIndex] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const busyRef = useRef(false);

  useEffect(() => {
    if (busy !== 'full') return;
    const timer = window.setInterval(() => {
      setStageIndex((current) => (current + 1) % GENERATION_STAGES.length);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    if (cooldownUntil <= 0) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= cooldownUntil) window.clearInterval(timer);
    }, 500);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  const cooldownRemaining = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  const runFull = useCallback(async (state: DraftState): Promise<Report | null> => {
    if (busyRef.current) return null;

    const { input } = buildAIInput(state);
    const chars = countFactChars(input);
    if (chars < LIMITS.minChars) {
      setFullError({
        message: '写下的内容还太少，再多记录一点再生成吧（至少 20 个字）。',
        code: 'TOO_SHORT',
      });
      return null;
    }
    if (chars > LIMITS.maxChars) {
      setFullError({
        message: `内容有点长，请精简到 ${LIMITS.maxChars} 字以内再生成。`,
        code: 'TOO_LONG',
      });
      return null;
    }

    busyRef.current = true;
    setFullError(null);
    setBusy('full');
    setStageIndex(0);
    try {
      return await generateFullReport(state);
    } catch (error) {
      const info = toGenerationError(error);
      setFullError(info);
      if (info.retryAfter) {
        const until = Date.now() + info.retryAfter * 1000;
        setCooldownUntil(until);
        setNow(Date.now());
      }
      return null;
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }, []);

  const runSection = useCallback(
    async (
      state: DraftState,
      sectionIndex: number,
      revision?: SectionRevision,
    ): Promise<AISectionRaw | null> => {
      if (busyRef.current) return null;
      busyRef.current = true;
      setBusy('section');
      setBusySectionIndex(sectionIndex);
      try {
        return await regenerateSectionText(state, sectionIndex, revision);
      } catch (error) {
        const info = toGenerationError(error);
        if (info.retryAfter) {
          const until = Date.now() + info.retryAfter * 1000;
          setCooldownUntil(until);
          setNow(Date.now());
        }
        toast(info.message, 'error');
        return null;
      } finally {
        busyRef.current = false;
        setBusy(null);
        setBusySectionIndex(null);
      }
    },
    [toast],
  );

  const runLetter = useCallback(async (text: string): Promise<string | null> => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy('letter');
    try {
      return await polishLetterText(text);
    } catch (error) {
      const info = toGenerationError(error);
      if (info.retryAfter) {
        const until = Date.now() + info.retryAfter * 1000;
        setCooldownUntil(until);
        setNow(Date.now());
      }
      toast(info.message, 'error');
      return null;
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }, [toast]);

  const clearFullError = useCallback(() => setFullError(null), []);

  return {
    busy,
    busySectionIndex,
    fullError,
    clearFullError,
    stageIndex,
    cooldownRemaining,
    runFull,
    runSection,
    runLetter,
  };
}
