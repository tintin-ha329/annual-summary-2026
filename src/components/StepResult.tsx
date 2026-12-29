import { useEffect, useRef, useState } from 'react';
import { AutoGrowTextarea } from './AutoGrowTextarea';
import { AlbumModulePanel } from './AlbumModulePanel';
import { Modal } from './Modal';
import { PhotoPickerDialog } from './PhotoPickerDialog';
import type { PhotoPickTarget } from './PhotoPickerDialog';
import { ReportSheet } from './ReportSheet';
import { SourcePanel } from './SourcePanel';
import { GENERATION_STAGES, LIMITS, TEMPLATE_OPTIONS } from '../data/options';
import { useAIGeneration } from '../hooks/useAIGeneration';
import { fingerprintOf } from '../lib/ai';
import { copyText } from '../lib/clipboard';
import { ExportError, exportCoverCard, exportReportImage } from '../lib/exporter';
import { reportToPlainText, safeFilenamePart } from '../lib/reportText';
import { formatWait } from '../lib/time';
import { useAppStore } from '../state/AppStore';
import { useUi } from '../state/UiProvider';

type ExportKind = 'long' | 'card';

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

export function StepResult() {
  const {
    state,
    updateStyle,
    updateReport,
    updateSectionText,
    updateAlbum,
    applyReport,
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
  } = useAIGeneration();

  const [editing, setEditing] = useState(false);
  const [modulePanelOpen, setModulePanelOpen] = useState(false);
  const [sourcePanelOpen, setSourcePanelOpen] = useState(false);
  const [picker, setPicker] = useState<PhotoPickTarget | null>(null);
  const [exporting, setExporting] = useState<ExportKind | null>(null);
  const [exportPreview, setExportPreview] = useState<ExportPreview | null>(null);
  const mountedRef = useRef(true);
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
      message: '会覆盖你当前对标题、段落和照片所做的修改。记录、照片和设置会保留。',
      confirmLabel: '重新生成',
      cancelLabel: '取消',
    });
    if (!ok) return;
    clearFullError();
    const nextReport = await runFull(state);
    if (!mountedRef.current || !nextReport) return;
    applyReport(nextReport, { goToStep5: false });
    setEditing(false);
    toast('已重新生成整篇年度总结。', 'success');
  };

  const handleRegenerateSection = async (sectionIndex: number) => {
    if (!state.consent) {
      toast('请先在「生成」步骤勾选数据说明，再使用 AI 重新生成。', 'info');
      goToStep(4);
      return;
    }
    const nextSection = await runSection(state, sectionIndex);
    if (!nextSection) return;
    updateSectionText(sectionIndex, {
      heading: nextSection.heading,
      body: nextSection.body,
    });
    toast('这一段换了一版。', 'success');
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
    setExporting(kind);
    try {
      const options = {
        report: state.report,
        photos: state.photos,
        coverPhotoId: state.coverPhotoId,
        template: state.style.template,
      };
      const result =
        kind === 'long' ? await exportReportImage(options) : await exportCoverCard(options);
      const safeTitle = safeFilenamePart(state.report.title);
      const filename =
        kind === 'long'
          ? `2026年度总结-${safeTitle}.jpg`
          : `2026年度总结-分享卡片-${safeTitle}.jpg`;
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
          : '分享卡片已生成，如果浏览器没有自动下载，可在弹窗里保存。',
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
          <p className="step-eyebrow">05 · 编辑与导出</p>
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

  return (
    <section className="step step--result" aria-labelledby="step-result-title">
      <header className="step-head">
        <p className="step-eyebrow">05 · 编辑与导出</p>
        <h1 id="step-result-title" className="step-title">
          这就是你的 2026
        </h1>
        <p className="step-lead">
          可以修改标题和段落、重新生成某一段、调整照片，也可以随时换一种版式。所有改动都只保存在你的浏览器里。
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
            className="btn btn-primary btn-small"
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
          切换版式、调整模块、填写纪念册内容都不会调用 AI；只有「换一版」和「重新生成」会把文字与照片说明发送给 AI，照片文件不会发送。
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
          onChange={updateReport}
          onAlbumChange={updateAlbum}
          onRegenerateSection={handleRegenerateSection}
          onOpenPicker={(sectionIndex, replaceIndex) =>
            setPicker({ sectionIndex, replaceIndex })
          }
          onAddEvent={addEvent}
          onUpdateEvent={updateEvent}
          onRemoveEvent={removeEvent}
        />
      </div>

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
        title={exportPreview?.kind === 'card' ? '分享卡片已生成' : '长图已生成'}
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
              · 只包含年度总结本身
            </p>
            <img
              src={exportPreview.url}
              alt={exportPreview.kind === 'card' ? '导出的年度分享卡片' : '导出的年度总结长图'}
            />
            <p className="inline-note">
              如果浏览器没有自动保存，可以点击「保存图片」；在手机上也可以长按图片保存。
            </p>
          </div>
        ) : null}
      </Modal>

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
