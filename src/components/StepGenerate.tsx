import { RevisionDialog } from './RevisionDialog';
import type { Report } from '../types';
import { useEffect, useRef, useState } from 'react';
import {
  GENERATION_STAGES,
  LENGTH_LABELS,
  STRUCTURE_LABELS,
  TEMPLATE_LABELS,
  TONE_LABELS,
} from '../data/options';
import { useAIGeneration } from '../hooks/useAIGeneration';
import type { GenerationError } from '../hooks/useAIGeneration';
import { buildAIInput, countFactChars, fingerprintOf } from '../lib/ai';
import { formatDateTime, formatWait } from '../lib/time';
import { useAppStore } from '../state/AppStore';
import { useUi } from '../state/UiProvider';

function ErrorBox({
  error,
  cooldownRemaining,
}: {
  error: GenerationError;
  cooldownRemaining: number;
}) {
  return (
    <div className="error-box" role="alert">
      <p className="error-title">这次没有生成成功</p>
      <p className="error-message">{error.message}</p>
      {cooldownRemaining > 0 ? (
        <p className="error-note">请在 {formatWait(cooldownRemaining)} 后再试。</p>
      ) : (
        <p className="error-note">你的输入和照片都还在本机。可以再试一次，或者返回修改。</p>
      )}
    </div>
  );
}

function ConsentPanel({
  consent,
  onChange,
  onOpenPrivacy,
}: {
  consent: boolean;
  onChange: (value: boolean) => void;
  onOpenPrivacy: () => void;
}) {
  return (
    <div className="consent-panel">
      <label className="consent-check" htmlFor="ai-consent">
        <input
          id="ai-consent"
          type="checkbox"
          checked={consent}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>
          生成时，记录（含确认添加的兴趣摘要）、问答、年度事件、写作设置和照片的说明、时间、地点、关联信息会发送到本站服务器，再转交给
          DeepSeek 用于撰写；照片文件本身不会上传。
        </span>
      </label>
      <div className="consent-links">
        <button type="button" className="text-link" onClick={onOpenPrivacy}>
          查看完整隐私说明
        </button>
        <span>请不要填写你不想交给第三方处理的敏感信息。</span>
      </div>
    </div>
  );
}

export function StepGenerate({ onFirstReport }: { onFirstReport: () => void }) {
  const { state, applyReport, previousStep, goToStep, setConsent } = useAppStore();
  const { openPrivacy, confirm } = useUi();
  const { busy, fullError, clearFullError, stageIndex, cooldownRemaining, runFull } =
    useAIGeneration();
  const [proposal, setProposal] = useState<Report | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (busy !== 'full') return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [busy]);

  const generating = busy === 'full';
  const { input } = buildAIInput(state);
  const factChars = countFactChars(input);
  const validEvents = state.events.filter((event) => event.description.trim()).length;
  const stale = state.report ? fingerprintOf(state) !== state.report.inputFingerprint : false;
  const blocked = cooldownRemaining > 0;

  const handleGenerate = async () => {
    clearFullError();
    const report = await runFull(state);
    if (!mountedRef.current || !report) return;
    if (state.report) {
      setProposal(report);
      return;
    }
    applyReport(report);
    onFirstReport();
  };

  const handleRegenerate = async () => {
    const ok = await confirm({
      title: '重新生成整篇？',
      message: '会按下方数据说明重新发送素材和写作设置，不发送当前正文。生成后可以对比两个版本，再决定是否替换。',
      confirmLabel: '重新生成',
      cancelLabel: '取消',
    });
    if (!ok) return;
    await handleGenerate();
  };

  return (
    <section className="step step--generate" aria-labelledby="step-generate-title">
      <header className="step-head">
        <p className="step-eyebrow">04 · 生成总结</p>
        <h1 id="step-generate-title" className="step-title">
          把这一年，写成一篇总结
        </h1>
        <p className="step-lead">
          AI 可能写错细节。生成后，请核对人物、时间和数字，特别留意它有没有把愿望写成已经发生的事。
        </p>
      </header>

      {state.report ? (
        <>
          <div className="generated-summary">
            <p className="generated-title">《{state.report.title}》</p>
            <p className="generated-meta">生成于 {formatDateTime(state.report.generatedAt)}</p>
            {stale ? (
              <p className="inline-note inline-note--warning">
                你的记录或写作设置在这之后有更新，当前总结还是上一版。可以重新生成整篇，或者先进入编辑器查看。
              </p>
            ) : null}
          </div>

          {fullError ? (
            <ErrorBox error={fullError} cooldownRemaining={cooldownRemaining} />
          ) : null}

          <ConsentPanel
            consent={state.consent}
            onChange={setConsent}
            onOpenPrivacy={openPrivacy}
          />
          <p className="inline-note">重新生成后会先展示新旧对照，原稿会保留到你确认替换。</p>

          <div className="step-actions">
            <button type="button" className="btn btn-secondary" onClick={previousStep}>
              上一步
            </button>
            <div className="step-actions-right">
              <button type="button" className="btn btn-secondary" onClick={() => goToStep(5)}>
                进入编辑与导出
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleRegenerate}
                disabled={!state.consent || blocked || generating}
              >
                {blocked ? `请 ${formatWait(cooldownRemaining)} 后再试` : '重新生成整篇'}
              </button>
            </div>
          </div>
          {!state.consent ? <p className="inline-note">勾选上面的说明后才能重新生成。</p> : null}
          {blocked ? (
            <p className="inline-note">生成得有点频繁，请在 {formatWait(cooldownRemaining)} 后再试。</p>
          ) : null}
        </>
      ) : (
        <>
          <div className="brief-panel">
            <dl className="brief-list">
              <div>
                <dt>文字风格</dt>
                <dd>{TONE_LABELS[state.style.tone]}</dd>
              </div>
              <div>
                <dt>叙事结构</dt>
                <dd>{STRUCTURE_LABELS[state.style.structure]}</dd>
              </div>
              <div>
                <dt>篇幅</dt>
                <dd>{LENGTH_LABELS[state.style.length]}</dd>
              </div>
              <div>
                <dt>视觉模板</dt>
                <dd>{TEMPLATE_LABELS[state.style.template]}</dd>
              </div>
            </dl>
            <p className="brief-count">
              已整理 {factChars} 字素材 · {validEvents} 条事件 · {state.photos.length} 张照片
            </p>
            {factChars < 20 ? (
              <p className="inline-note">
                素材还不到 20 个字。
                <button type="button" className="text-link" onClick={() => goToStep(1)}>
                  回到第一步补充
                </button>
              </p>
            ) : null}
            {factChars > 12000 ? (
              <p className="inline-note inline-note--warning">
                素材超过了 12000 字。
                <button type="button" className="text-link" onClick={() => goToStep(1)}>
                  回到第一步精简
                </button>
              </p>
            ) : null}
          </div>

          {fullError ? (
            <ErrorBox error={fullError} cooldownRemaining={cooldownRemaining} />
          ) : null}

          <ConsentPanel
            consent={state.consent}
            onChange={setConsent}
            onOpenPrivacy={openPrivacy}
          />

          <div className="step-actions">
            <button type="button" className="btn btn-secondary" onClick={previousStep}>
              上一步
            </button>
            <button
              type="button"
              className="btn btn-primary btn-large"
              onClick={handleGenerate}
              disabled={!state.consent || blocked || generating}
            >
              {blocked ? `请 ${formatWait(cooldownRemaining)} 后再试` : '生成我的 2026'}
            </button>
          </div>

          {!state.consent ? <p className="inline-note">勾选上面的说明后才能生成。</p> : null}
          {blocked ? (
            <p className="inline-note">生成得有点频繁，请在 {formatWait(cooldownRemaining)} 后再试。</p>
          ) : null}
        </>
      )}

      {proposal && <RevisionDialog proposal={{ kind: 'full', next: proposal }} onClose={() => setProposal(null)} />}
      {generating ? (
        <div className="generating-overlay" role="status" aria-live="polite">
          <div className="generating-card">
            <p className="generating-kicker">正在生成你的 2026</p>
            <p className="generating-stage">{GENERATION_STAGES[stageIndex]}</p>
            <div className="generating-bar" aria-hidden="true">
              <span />
            </div>
            <p className="generating-note">
              通常需要 20–90 秒。请让页面保持在前台，不要关闭或刷新。
            </p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
