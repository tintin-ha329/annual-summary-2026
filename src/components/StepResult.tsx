import { useEffect, useRef, useState } from 'react';
import { AutoGrowTextarea } from './AutoGrowTextarea';
import { Icon } from './Icons';
import { Story } from './Story';
import { ShareDialog } from './ShareDialog';
import { visibleReport } from '../lib/sharing';
import { storyTopics } from '../lib/interests';
import { AlbumModulePanel } from './AlbumModulePanel';
import { LetterRevisionDialog } from './LetterRevisionDialog';
import { LocalRevisionDialog } from './LocalRevisionDialog';
import { Modal } from './Modal';
import { PhotoPickerDialog } from './PhotoPickerDialog';
import type { PhotoPickTarget } from './PhotoPickerDialog';
import { RevisionDialog } from './RevisionDialog';
import type { Proposal } from './RevisionDialog';
import { ReportSheet } from './ReportSheet';
import { SourcePanel } from './SourcePanel';
import {
  GENERATION_STAGES,
  LIMITS,
  PHOTO_WALL_LAYOUT_LABELS,
  TEMPLATE_OPTIONS,
} from '../data/options';
import { useAIGeneration } from '../hooks/useAIGeneration';
import { buildAIInput, fingerprintOf } from '../lib/ai';
import { copyText } from '../lib/clipboard';
import {
  ExportError,
  exportAnnualCover,
  exportCoverCard,
  exportPhotoWall,
  exportShareCard34,
  exportStoryCard916,
} from '../lib/exporter';
import { reportToPlainText, safeFilenamePart } from '../lib/reportText';
import { formatWait } from '../lib/time';
import { useAppStore } from '../state/AppStore';
import { useUi } from '../state/UiProvider';
import type { SectionRevision } from '../types';

type ExportKind = 'long' | 'card' | 'cover' | 'share34' | 'story916' | 'wall';

const EXPORT_LABELS: Record<ExportKind, string> = {
  long: '长图',
  card: '分享卡片',
  cover: '年度封面',
  share34: '3:4 分享卡片',
  story916: '9:16 故事卡片',
  wall: '照片墙',
};

interface ExportPreview {
  url: string;
  kind: ExportKind;
  width: number;
  height: number;
  size: number;
  filename: string;
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function triggerDownload(url: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function StepResult({ play, setPlay }: { play: boolean; setPlay: (value: boolean) => void }) {
  const [sharing, setSharing] = useState(false);
  const [checking, setChecking] = useState(false);
  const {
    state,
    updateStyle,
    updateReport,
    revision,
    undoReplacement,
    updateAlbum,
    addEvent,
    updateEvent,
    removeEvent,
    previousStep,
    goToStep,
  } = useAppStore();
  const { toast, confirm } = useUi();
  const {
    busy,
    busySectionIndex,
    fullError,
    clearFullError,
    stageIndex,
    cooldownRemaining,
    runFull,
    runSection,
    runLetter,
  } = useAIGeneration();

  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [localRevisionTarget, setLocalRevisionTarget] = useState<number | null>(null);
  const [letterProposal, setLetterProposal] = useState<{ current: string; next: string } | null>(
    null,
  );
  const [editing, setEditing] = useState(false);
  const [modulePanelOpen, setModulePanelOpen] = useState(false);
  const [sourcePanelOpen, setSourcePanelOpen] = useState(false);
  const [picker, setPicker] = useState<PhotoPickTarget | null>(null);
  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const [exportPreview, setExportPreview] = useState<ExportPreview | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const mountedRef = useRef(true);
  const albumCaptureRef = useRef<HTMLDivElement>(null);
  const previewUrlRef = useRef<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

  useEffect(() => {
    if (fullError) toast(fullError.message, 'error');
  }, [fullError, toast]);

  useEffect(() => {
    if (busy !== 'full') return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [busy]);

  const report = state.report;

  const toggleEditing = () => {
    if (editing && report) {
      const cleaned = report.keywords
        .map((keyword) => keyword.trim())
        .filter(Boolean)
        .slice(0, LIMITS.maxKeywords);
      if (JSON.stringify(cleaned) !== JSON.stringify(report.keywords)) {
        updateReport((current) => ({ ...current, keywords: cleaned }));
      }
    }
    setEditing((current) => !current);
  };

  const handleRegenerateAll = async () => {
    if (!report) return;
    if (!state.consent) {
      toast('请先在「生成」步骤勾选数据说明，再使用 AI 重新生成。', 'info');
      goToStep(4);
      return;
    }
    const ok = await confirm({
      title: '重新生成整篇？',
      message: '会再次发送记录、问答、事件、照片说明与时间、地点、关联信息及写作设置给 DeepSeek。不会发送当前正文或照片文件。生成后先对比，再决定是否替换。',
      confirmLabel: '重新生成',
      cancelLabel: '取消',
    });
    if (!ok) return;
    clearFullError();
    const nextReport = await runFull(state);
    if (!mountedRef.current || !nextReport) return;
    setProposal({ kind: 'full', next: nextReport });
  };

  const handleRegenerateSection = async (sectionIndex: number) => {
    if (!state.consent) {
      toast('请先在「生成」步骤勾选数据说明，再使用 AI 重新生成。', 'info');
      goToStep(4);
      return;
    }
    const section = report?.sections[sectionIndex];
    if (!section?.body.trim()) {
      toast('先写一点正文，再换一版。', 'info');
      return;
    }
    const ok = await confirm({
      title: '重写第 ' + (sectionIndex + 1) + ' 段？',
      message: <>
        只会将下面的小标题、正文（包含你的手动修改）和写作设置发送到本站，再转交 DeepSeek。不会发送其他段落、开篇、原始记录或照片。生成后可对比再替换。
        <div className="sent-preview"><strong>{section.heading}</strong><p>{section.body}</p></div>
      </>,
      confirmLabel: '发送并重写',
    });
    if (!ok) return;
    const nextSection = await runSection(state, sectionIndex);
    if (mountedRef.current && nextSection) setProposal({ kind: 'section', index: sectionIndex, next: nextSection });
  };

  const openLocalRevision = (sectionIndex: number) => {
    if (!state.consent) {
      toast('请先在「生成」步骤勾选数据说明，再使用 AI 修改。', 'info');
      goToStep(4);
      return;
    }
    if (busy !== null) return;
    if (cooldownRemaining > 0) {
      toast(`请 ${formatWait(cooldownRemaining)} 后再试。`, 'info');
      return;
    }
    const section = report?.sections[sectionIndex];
    if (!section?.body.trim()) {
      toast('先写一点正文，再使用 AI 修改。', 'info');
      return;
    }
    setLocalRevisionTarget(sectionIndex);
  };

  const submitLocalRevision = async (revision: SectionRevision) => {
    if (localRevisionTarget === null || busy !== null) return;
    const sectionIndex = localRevisionTarget;
    const section = report?.sections[sectionIndex];
    if (!section?.body.trim()) {
      setLocalRevisionTarget(null);
      toast('先写一点正文，再使用 AI 修改。', 'info');
      return;
    }
    if (!state.consent) {
      setLocalRevisionTarget(null);
      toast('请先在「生成」步骤勾选数据说明，再使用 AI 修改。', 'info');
      goToStep(4);
      return;
    }
    if (cooldownRemaining > 0) {
      toast(`请 ${formatWait(cooldownRemaining)} 后再试。`, 'info');
      return;
    }
    setLocalRevisionTarget(null);
    const nextSection = await runSection(state, sectionIndex, revision);
    if (mountedRef.current && nextSection) {
      setProposal({ kind: 'section', index: sectionIndex, next: nextSection });
    }
  };

  const handlePolishLetter = async () => {
    if (!state.consent) {
      toast('请先在「生成」步骤勾选数据说明，再使用 AI 润色。', 'info');
      goToStep(4);
      return;
    }
    if (busy !== null) return;
    if (cooldownRemaining > 0) {
      toast(`请 ${formatWait(cooldownRemaining)} 后再试。`, 'info');
      return;
    }
    const current = state.album.futureLetter.trim();
    if (!current) {
      toast('先写下想对 2027 年说的话，再请 AI 润色。', 'info');
      return;
    }
    const next = await runLetter(current);
    if (mountedRef.current && next) {
      setLetterProposal({ current, next });
    }
  };

  const applyLetterPolish = () => {
    if (!letterProposal) return;
    updateAlbum((current) => ({
      ...current,
      futureLetter: letterProposal.next.slice(0, LIMITS.futureLetter),
    }));
    setLetterProposal(null);
    toast('已应用润色后的信。', 'success');
  };

  const undo = async () => {
    if (!revision || !report) return;
    const { index, after } = revision;
    const edited = index === null ? report !== after :
      report.sections[index].body !== after.sections[index].body ||
      report.sections[index].heading !== after.sections[index].heading;
    if (edited && !(await confirm({
      title: '撤销替换？',
      message: index === null ? '将恢复整篇原稿，替换后新做的编辑也会失去。' : '将恢复原段，新改的小标题和正文也会失去。其他段落不变。',
      confirmLabel: '确认撤销',
    }))) return;
    undoReplacement();
    toast('已恢复原稿。', 'success');
  };

  const choosePhoto = (sectionIndex: number, replaceIndex: number | null, photoId: string) => {
    if (!state.report) return;
    const usedElsewhere = state.report.sections.some((section, index) =>
      section.photoIds.some(
        (id, photoIndex) =>
          id === photoId &&
          !(index === sectionIndex && replaceIndex !== null && photoIndex === replaceIndex),
      ),
    );
    if (usedElsewhere) {
      toast('这张照片已经用过了，可以先移除原来的位置再使用。', 'error');
      return;
    }
    updateReport((current) => ({
      ...current,
      sections: current.sections.map((section, index) => {
        if (index !== sectionIndex) return section;
        if (replaceIndex === null) {
          return { ...section, photoIds: [...section.photoIds, photoId] };
        }
        const photoIds = [...section.photoIds];
        photoIds[replaceIndex] = photoId;
        return { ...section, photoIds };
      }),
    }));
    setPicker(null);
  };

  const handleCopyAll = async () => {
    if (!state.report) return;
    const ok = await copyText(reportToPlainText(state.report));
    toast(ok ? '已复制完整文字。' : '复制失败了，请手动选择文字复制。', ok ? 'success' : 'error');
  };

  const handleCopyMoments = async () => {
    if (!state.report?.moments.trim()) {
      toast('还没有朋友圈文案。', 'info');
      return;
    }
    const ok = await copyText(state.report.moments);
    toast(ok ? '已复制朋友圈文案。' : '复制失败了，请手动选择文字复制。', ok ? 'success' : 'error');
  };

  const closeExportPreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setExportPreview(null);
  };

  const handleExport = async (kind: ExportKind) => {
    if (!state.report || exporting) return;
    if (kind === 'wall' && state.photos.length === 0) {
      toast('还没有可导出到照片墙的照片。', 'info');
      return;
    }
    setExporting(kind);
    try {
      const options = {
        report: state.report,
        photos: state.photos,
        coverPhotoId: state.coverPhotoId,
        template: state.style.template,
      };
      let result;
      if (kind === 'long') {
        const { exportAlbumPreview } = await import('../lib/albumPreviewExport');
        await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
        let node: HTMLElement | null = null;
        for (let attempt = 0; attempt < 20 && !node; attempt += 1) {
          node = albumCaptureRef.current?.querySelector<HTMLElement>('.report-sheet') ?? null;
          if (!node) await new Promise<void>((resolve) => window.setTimeout(resolve, 30));
        }
        if (!node) throw new ExportError('纪念册预览还没有准备好，请重新点击导出。');
        result = await exportAlbumPreview(node);
      } else if (kind === 'card') result = await exportCoverCard(options);
      else if (kind === 'cover') result = await exportAnnualCover(options);
      else if (kind === 'share34') result = await exportShareCard34(options);
      else if (kind === 'story916') result = await exportStoryCard916(options);
      else {
        result = await exportPhotoWall({
          photos: state.photos,
          template: state.style.template,
          layout: state.album.photoWallLayout,
        });
      }
      const safeTitle = safeFilenamePart(state.report.title);
      const layoutLabel = PHOTO_WALL_LAYOUT_LABELS[state.album.photoWallLayout];
      const filename =
        kind === 'long'
          ? `2026年度总结-${safeTitle}.jpg`
          : kind === 'card'
            ? `2026年度总结-分享卡片-${safeTitle}.jpg`
            : kind === 'cover'
              ? `2026年度封面-${safeTitle}.jpg`
              : kind === 'share34'
                ? `2026年度总结-3比4分享卡片-${safeTitle}.jpg`
                : kind === 'story916'
                  ? `2026年度总结-9比16故事卡片-${safeTitle}.jpg`
                  : `2026照片墙-${layoutLabel}-${safeTitle}.jpg`;
      const url = URL.createObjectURL(result.blob);
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = url;
      setExportPreview({
        url,
        kind,
        width: result.width,
        height: result.height,
        size: result.blob.size,
        filename,
      });
      try {
        triggerDownload(url, filename);
      } catch {
        // The preview modal still offers a direct save link.
      }
      toast(
        kind === 'long'
          ? '长图已生成，如果浏览器没有自动下载，可在弹窗里保存。'
          : kind === 'card'
            ? '分享卡片已生成，如果浏览器没有自动下载，可在弹窗里保存。'
            : `${EXPORT_LABELS[kind]}已生成，如果浏览器没有自动下载，可在弹窗里保存。`,
        'success',
      );
    } catch (error) {
      toast(
        error instanceof ExportError ? error.message : '导出失败了，请稍后再试一次。',
        'error',
      );
    } finally {
      setExporting(null);
    }
  };

  if (!report) {
    return (
      <section className="step step--result" aria-labelledby="step-result-title">
        <header className="step-head">
          <p className="step-eyebrow">05 · 互动年报</p>
          <h1 id="step-result-title" className="step-title">
            还没有可以编辑的年度总结
          </h1>
          <p className="step-lead">先回到上一步生成一份总结，再回来编辑和导出。</p>
        </header>
        <div className="step-actions">
          <button type="button" className="btn btn-primary" onClick={() => goToStep(4)}>
            去生成总结
          </button>
        </div>
      </section>
    );
  }

  const stale = fingerprintOf(state) !== report.inputFingerprint;
  const blocked = cooldownRemaining > 0;
  const { input } = buildAIInput(state);

  return (
    <section className="step step--result" aria-labelledby="step-result-title">
      <header className="step-head">
        <p className="step-eyebrow">05 · 互动年报</p>
        <h1 id="step-result-title" className="step-title">
          这就是你的 2026
        </h1>
        <p className="step-lead">
          请先核对文字和配图。修改正文会更新你的互动年报，已创建的链接保持原样。
        </p>
        {stale ? (
          <div className="stale-banner" role="status">
            <span>记录或设置在这之后有更新，当前内容还是上一版。</span>
            <button
              type="button"
              className="text-link"
              onClick={handleRegenerateAll}
              disabled={busy !== null || blocked}
            >
              重新生成整篇
            </button>
          </div>
        ) : null}
      </header>

      <div className="play-panel">
        <button className="btn btn-primary" onClick={() => setPlay(true)}><Icon name="play" size={16} />播放互动年报</button>
        <button className="btn btn-secondary" onClick={() => setSharing(true)}><Icon name="share" size={17} />分享链接</button>
      </div>
      {play && <Story data={visibleReport(state, true, true)} events={state.events.filter(e => e.description.trim())}
        topics={storyTopics([state.freeText, ...Object.values(state.guided), ...state.events.map(e => e.description), ...state.photos.map(p => p.caption)])}
        onExit={() => setPlay(false)} onShare={() => { setPlay(false); setSharing(true); }} />}
      {sharing && <ShareDialog onClose={() => setSharing(false)} />}
      <Modal open={checking} size="lg" title="对照素材核对事实" onClose={() => setChecking(false)}
        footer={<>
          <button className="btn btn-secondary" onClick={() => setChecking(false)}>返回年报</button>
          <button className="btn btn-primary" onClick={() => { setChecking(false); setEditing(true); }}>编辑文字</button>
        </>}>
        <p className="field-help">请逐项核对数字、人物和时间，检查愿望是否被写成经历。这里只在本机展示对照。</p>
        {stale && <p className="inline-note">你已更新记录或设置，当前素材可能与生成时不同。</p>}
        <div className="revision-grid fact-review">
          <article tabIndex={0}>
            <strong>当前素材</strong>
            <p>{input.freeText}</p>
            {input.guided.map(q => <p key={q.question}>{q.question}{'\n'}{q.answer}</p>)}
            {input.events.map((e, i) => <p key={i}>{e.month ? e.month + ' 月　' : ''}{e.description}</p>)}
            {input.photos.map((p, i) => <p key={p.id}>照片 {i + 1}　{[p.caption, p.dateText, p.location, p.association].filter(Boolean).join(' · ') || '无说明'}</p>)}
          </article>
          <article tabIndex={0}><strong>当前年报</strong><p>{reportToPlainText(report)}</p><p>朋友圈文案{'\n'}{report.moments}</p></article>
        </div>
      </Modal>
      {proposal && <RevisionDialog proposal={proposal} onClose={() => setProposal(null)} />}
      {localRevisionTarget !== null && report.sections[localRevisionTarget] ? (
        <LocalRevisionDialog
          sectionIndex={localRevisionTarget}
          section={report.sections[localRevisionTarget]}
          disabled={busy !== null || cooldownRemaining > 0}
          onClose={() => setLocalRevisionTarget(null)}
          onSubmit={(nextRevision) => void submitLocalRevision(nextRevision)}
        />
      ) : null}
      {letterProposal ? (
        <LetterRevisionDialog
          current={letterProposal.current}
          next={letterProposal.next}
          onClose={() => setLetterProposal(null)}
          onApply={applyLetterPolish}
        />
      ) : null}
      {revision && <div className="undo-bar" role="status">
        {revision.index === null ? '已替换整篇' : '已替换第 ' + (revision.index + 1) + ' 段'} · 刷新前可撤销
        <button type="button" className="text-link" onClick={undo} disabled={busy !== null}>撤销替换</button>
      </div>}
      <div className="result-toolbar">
        <div className="toolbar-row">
          <div className="template-switch" role="group" aria-label="视觉模板">
            <span className="toolbar-label">版式</span>
            {TEMPLATE_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`template-pill ${state.style.template === option.id ? 'is-active' : ''}`}
                aria-pressed={state.style.template === option.id}
                onClick={() => updateStyle({ template: option.id })}
              >
                {option.label}
              </button>
            ))}
          </div>
          <div className="toolbar-tools">
            <button type="button" className="btn btn-secondary btn-small" onClick={() => setChecking(true)}>核对素材</button>
            <button
              type="button"
              className={`btn btn-secondary btn-small ${modulePanelOpen ? 'is-active' : ''}`}
              aria-expanded={modulePanelOpen}
              onClick={() => setModulePanelOpen((current) => !current)}
            >
              模块
            </button>
            <button
              type="button"
              className={`btn btn-secondary btn-small ${sourcePanelOpen ? 'is-active' : ''}`}
              aria-expanded={sourcePanelOpen}
              onClick={() => setSourcePanelOpen((current) => !current)}
            >
              原始素材
            </button>
            <button
              type="button"
              className={`btn btn-secondary btn-small ${editing ? 'is-active' : ''}`}
              onClick={toggleEditing}
            >
              {editing ? '完成编辑' : '编辑文字'}
            </button>
          </div>
        </div>

        <div className="toolbar-row toolbar-row--actions">
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => void handleExport('long')}
            disabled={exporting !== null || busy !== null}
          >
            {exporting === 'long' ? '正在生成长图…' : '保存长图'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => void handleExport('card')}
            disabled={exporting !== null || busy !== null}
          >
            {exporting === 'card' ? '正在生成卡片…' : '保存分享卡片'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => setMoreOpen(true)}
            disabled={exporting !== null || busy !== null}
            aria-haspopup="dialog"
          >
            更多导出
          </button>
          <button type="button" className="btn btn-secondary btn-small" onClick={handleCopyAll}>
            复制全文
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={handleCopyMoments}
            disabled={!report.moments.trim()}
          >
            复制朋友圈文案
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={handleRegenerateAll}
            disabled={busy !== null || blocked}
          >
            {busy === 'full'
              ? '正在重新生成…'
              : blocked
                ? `请 ${formatWait(cooldownRemaining)} 后再试`
                : '重新生成整篇'}
          </button>
        </div>

        <p className="toolbar-note">
          长图会按当前纪念册预览导出，包含版式、模块顺序与显隐；互动年报和分享链接仍使用年报正文。单段重写只发送该段的小标题、正文和写作设置。
        </p>
      </div>

      {modulePanelOpen ? (
        <AlbumModulePanel
          album={state.album}
          report={report}
          events={state.events}
          photos={state.photos}
          onChange={updateAlbum}
        />
      ) : null}

      <div className={`report-stage ${sourcePanelOpen ? 'report-stage--with-source' : ''}`}>
        {sourcePanelOpen ? <SourcePanel state={state} /> : null}
        <ReportSheet
          report={report}
          photos={state.photos}
          template={state.style.template}
          coverPhotoId={state.coverPhotoId}
          album={state.album}
          events={state.events}
          editing={editing}
          regeneratingIndex={busySectionIndex}
          aiBusy={busy !== null}
          onChange={updateReport}
          onAlbumChange={updateAlbum}
          onRegenerateSection={handleRegenerateSection}
          onOpenLocalRevision={openLocalRevision}
          onPolishLetter={() => void handlePolishLetter()}
          onOpenPicker={(sectionIndex, replaceIndex) =>
            setPicker({ sectionIndex, replaceIndex })
          }
          onAddEvent={addEvent}
          onUpdateEvent={updateEvent}
          onRemoveEvent={removeEvent}
        />
      </div>

      {exporting === 'long' ? (
        <div
          ref={albumCaptureRef}
          className="album-export-source"
          data-album-export-source="true"
          aria-hidden="true"
          style={{
            position: 'fixed',
            left: '-10000px',
            top: 0,
            width: '760px',
            zIndex: -1,
            pointerEvents: 'none',
          }}
        >
          <ReportSheet
            report={report}
            photos={state.photos}
            template={state.style.template}
            coverPhotoId={state.coverPhotoId}
            album={state.album}
            events={state.events}
            editing={false}
            regeneratingIndex={null}
            onChange={() => undefined}
            onAlbumChange={() => undefined}
            onRegenerateSection={() => undefined}
            onOpenLocalRevision={() => undefined}
            onPolishLetter={() => undefined}
            onOpenPicker={() => undefined}
            onAddEvent={() => undefined}
            onUpdateEvent={() => undefined}
            onRemoveEvent={() => undefined}
          />
        </div>
      ) : null}

      <section className="moments-block" aria-labelledby="moments-title">
        <div className="moments-head">
          <h2 id="moments-title" className="subheading">
            朋友圈文案
          </h2>
          <button
            type="button"
            className="btn-text btn-text--small"
            onClick={handleCopyMoments}
            disabled={!report.moments.trim()}
          >
            复制这段文案
          </button>
        </div>
        {editing ? (
          <AutoGrowTextarea
            className="input-textarea moments-edit"
            value={report.moments}
            maxLength={2000}
            aria-label="朋友圈文案"
            onChange={(event) =>
              updateReport((current) => ({ ...current, moments: event.target.value }))
            }
          />
        ) : (
          <p className="moments-text">
            {report.moments || '生成后这里会出现一段适合发朋友圈的短文案。'}
          </p>
        )}
      </section>

      <div className="step-actions step-actions--result">
        <button type="button" className="btn btn-secondary" onClick={previousStep}>
          上一步
        </button>
        <span className="step-actions-note">
          草稿会自动保存在本机；可在右上角「草稿」中手动保存、关闭自动保存或清空数据。
        </span>
      </div>

      <PhotoPickerDialog
        target={picker}
        report={report}
        photos={state.photos}
        coverPhotoId={state.coverPhotoId}
        onClose={() => setPicker(null)}
        onChoose={choosePhoto}
      />

      <Modal
        open={exportPreview !== null}
        onClose={closeExportPreview}
        title={exportPreview ? `${EXPORT_LABELS[exportPreview.kind]}已生成` : '导出完成'}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={closeExportPreview}>
              关闭
            </button>
            {exportPreview ? (
              <a
                className="btn btn-primary"
                href={exportPreview.url}
                download={exportPreview.filename}
              >
                保存图片
              </a>
            ) : null}
          </>
        }
      >
        {exportPreview ? (
          <div className="export-preview">
            <p className="export-meta">
              {exportPreview.width} × {exportPreview.height} px · {formatBytes(exportPreview.size)}{' '}
              ·{' '}
              {exportPreview.kind === 'long'
                ? '只包含当前纪念册完整内容'
                : exportPreview.kind === 'wall'
                  ? '只包含照片墙本身'
                  : '只包含年度总结本身'}
            </p>
            <img
              src={exportPreview.url}
              alt={`导出的${EXPORT_LABELS[exportPreview.kind]}`}
            />
            <p className="inline-note">
              如果浏览器没有自动保存，可以点击「保存图片」；在手机上也可以长按图片保存。
            </p>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title="更多导出"
        size="md"
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setMoreOpen(false)}>
            关闭
          </button>
        }
      >
        <p className="field-help">
          长图已按当前纪念册预览导出，包含全部模块、顺序和显隐；分享卡片保持原有样式。下面可以单独导出其他尺寸。照片墙会使用当前照片墙布局。所有导出都只包含作品内容，不会带入页面导航或编辑按钮。
        </p>
        <div className="export-more-options">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={exporting !== null || busy !== null}
            onClick={() => {
              setMoreOpen(false);
              void handleExport('cover');
            }}
          >
            年度封面
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={exporting !== null || busy !== null}
            onClick={() => {
              setMoreOpen(false);
              void handleExport('share34');
            }}
          >
            3:4 分享卡片
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={exporting !== null || busy !== null}
            onClick={() => {
              setMoreOpen(false);
              void handleExport('story916');
            }}
          >
            9:16 故事卡片
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={exporting !== null || busy !== null || state.photos.length === 0}
            onClick={() => {
              setMoreOpen(false);
              void handleExport('wall');
            }}
          >
            照片墙（{PHOTO_WALL_LAYOUT_LABELS[state.album.photoWallLayout]}）
          </button>
        </div>
        {state.photos.length === 0 ? (
          <p className="field-help">先在第二步添加照片，才能导出照片墙。</p>
        ) : null}
      </Modal>

      {busy === 'section' && <div className="generating-overlay" role="status">
        <div className="generating-card">正在重写这一段…完成后可以对比两个版本。</div>
      </div>}
      {busy === 'letter' && <div className="generating-overlay" role="status">
        <div className="generating-card">正在润色这封信…完成后可以对比前后。</div>
      </div>}
      {busy === 'full' ? (
        <div className="generating-overlay" role="status" aria-live="polite">
          <div className="generating-card">
            <p className="generating-kicker">正在重新生成你的 2026</p>
            <p className="generating-stage">{GENERATION_STAGES[stageIndex]}</p>
            <div className="generating-bar" aria-hidden="true">
              <span />
            </div>
            <p className="generating-note">通常需要 20–90 秒。请让页面保持在前台，不要关闭或刷新。</p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
