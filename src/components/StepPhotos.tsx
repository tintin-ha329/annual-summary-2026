import { useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { LIMITS, MONTHS } from '../data/options';
import { useAppStore } from '../state/AppStore';
import { useUi } from '../state/UiProvider';
import type { PhotoAsset, YearEvent } from '../types';

function PhotoCard({
  photo,
  index,
  total,
  events,
  isCover,
  dragging,
  dropTarget,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  onDragLeave,
}: {
  photo: PhotoAsset;
  index: number;
  total: number;
  events: YearEvent[];
  isCover: boolean;
  dragging: boolean;
  dropTarget: boolean;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
  onDrop: (event: DragEvent<HTMLElement>) => void;
  onDragLeave: (event: DragEvent<HTMLElement>) => void;
}) {
  const { updatePhoto, removePhoto, movePhoto, setCover } = useAppStore();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  return (
    <article
      className={`photo-card ${dragging ? 'is-dragging' : ''} ${dropTarget ? 'is-drop-target' : ''}`}
      data-photo-id={photo.id}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onDragLeave={onDragLeave}
    >
      <div className="photo-card-head">
        <span
          className="drag-handle"
          draggable
          aria-hidden="true"
          title="拖动排序"
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
        >
          ⋮⋮
        </span>
        <span className="photo-order">
          {String(index + 1).padStart(2, '0')}
          <span className="photo-order-total"> / {String(total).padStart(2, '0')}</span>
        </span>
        <span className="photo-card-spacer" />
        <button
          type="button"
          className="photo-move"
          onClick={() => movePhoto(photo.id, -1)}
          disabled={index === 0}
          aria-label="上移这张照片"
          title="上移"
        >
          ↑
        </button>
        <button
          type="button"
          className="photo-move"
          onClick={() => movePhoto(photo.id, 1)}
          disabled={index === total - 1}
          aria-label="下移这张照片"
          title="下移"
        >
          ↓
        </button>
        {confirmingDelete ? (
          <>
            <button
              type="button"
              className="btn-text btn-text--danger btn-text--small"
              onClick={() => removePhoto(photo.id)}
            >
              确认删除
            </button>
            <button
              type="button"
              className="btn-text btn-text--small"
              onClick={() => setConfirmingDelete(false)}
            >
              取消
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn-text btn-text--small"
            onClick={() => setConfirmingDelete(true)}
          >
            删除
          </button>
        )}
      </div>

      <div
        className="photo-frame"
        draggable
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
      >
        <img
          src={photo.url}
          alt={photo.caption.trim() || `第 ${index + 1} 张照片`}
          draggable={false}
          decoding="async"
        />
        {isCover ? <span className="cover-badge">封面</span> : null}
      </div>

      <div className="photo-cover-row">
        <button
          type="button"
          className={`cover-button ${isCover ? 'is-cover' : ''}`}
          onClick={() => setCover(photo.id)}
          aria-pressed={isCover}
        >
          {isCover ? '当前封面' : '设为封面'}
        </button>
        <span className="photo-local-note">只在本机处理</span>
      </div>

      <div className="photo-fields">
        <label className="photo-field" htmlFor={`caption-${photo.id}`}>
          照片说明
          <span className="field-optional">选填</span>
          <input
            id={`caption-${photo.id}`}
            type="text"
            className="input-text"
            value={photo.caption}
            maxLength={LIMITS.caption}
            placeholder="写下当时的场景或心情"
            onChange={(event) => updatePhoto(photo.id, { caption: event.target.value })}
          />
        </label>

        <div className="photo-field-row">
          <label className="photo-field" htmlFor={`date-${photo.id}`}>
            时间
            <span className="field-optional">选填</span>
            <input
              id={`date-${photo.id}`}
              type="text"
              className="input-text"
              value={photo.dateText}
              maxLength={LIMITS.dateText}
              placeholder="如 2026.06"
              onChange={(event) => updatePhoto(photo.id, { dateText: event.target.value })}
            />
          </label>
          <label className="photo-field" htmlFor={`location-${photo.id}`}>
            地点
            <span className="field-optional">选填</span>
            <input
              id={`location-${photo.id}`}
              type="text"
              className="input-text"
              value={photo.location}
              maxLength={LIMITS.location}
              placeholder="如 青岛"
              onChange={(event) => updatePhoto(photo.id, { location: event.target.value })}
            />
          </label>
        </div>

        <label className="photo-field" htmlFor={`link-${photo.id}`}>
          关联到
          <span className="field-optional">选填</span>
          <select
            id={`link-${photo.id}`}
            className="input-select"
            value={photo.link}
            onChange={(event) => updatePhoto(photo.id, { link: event.target.value })}
          >
            <option value="">不关联</option>
            <optgroup label="月份">
              {MONTHS.map((month) => (
                <option key={month.value} value={`month:${month.value}`}>
                  {month.label}
                </option>
              ))}
            </optgroup>
            {events.length > 0 ? (
              <optgroup label="年度事件">
                {events.map((event) => {
                  const description = event.description.trim();
                  const short = description.length > 22 ? `${description.slice(0, 22)}…` : description;
                  const label = `${event.month ? `${event.month} 月 · ` : ''}${short || '未填写的事件'}`;
                  return (
                    <option key={event.id} value={`event:${event.id}`}>
                      {label}
                    </option>
                  );
                })}
              </optgroup>
            ) : null}
          </select>
        </label>
      </div>
    </article>
  );
}

export function StepPhotos() {
  const { state, addPhotos, reorderPhoto, previousStep, nextStep } = useAppStore();
  const { toast } = useUi();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState<{ done: number; total: number } | null>(null);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const remaining = Math.max(0, LIMITS.maxPhotos - state.photos.length);
  const isFull = remaining === 0;

  const handleFiles = async (files: File[]) => {
    if (files.length === 0 || processing) return;
    setUploadErrors([]);
    setProcessing({ done: 0, total: files.length });
    try {
      const result = await addPhotos(files, (done, total) => {
        setProcessing({ done, total });
      });
      if (result.errors.length > 0) setUploadErrors(result.errors);
      if (result.added > 0) {
        toast(`已添加 ${result.added} 张照片，照片只在本机处理。`, 'success');
      }
    } catch {
      setUploadErrors(['照片处理失败了，请刷新页面后再试。']);
    } finally {
      setProcessing(null);
    }
  };

  const onFileInputChange = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    void handleFiles(Array.from(files));
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleZoneDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (draggingId) return;
    if (event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      void handleFiles(Array.from(event.dataTransfer.files));
    }
  };

  const handlePhotoDragStart = (id: string, event: DragEvent<HTMLElement>) => {
    setDraggingId(id);
    setDragOverId(null);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
  };

  const handlePhotoDragEnd = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  const handlePhotoDragOver = (id: string, event: DragEvent<HTMLElement>) => {
    if (!draggingId || draggingId === id) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDragOverId(id);
  };

  const handlePhotoDrop = (id: string, event: DragEvent<HTMLElement>) => {
    if (!draggingId) return;
    event.preventDefault();
    event.stopPropagation();
    if (draggingId !== id) reorderPhoto(draggingId, id);
    setDraggingId(null);
    setDragOverId(null);
  };

  const handlePhotoDragLeave = (id: string, event: DragEvent<HTMLElement>) => {
    const related = event.relatedTarget as Node | null;
    if (!related || !event.currentTarget.contains(related)) {
      setDragOverId((current) => (current === id ? null : current));
    }
  };

  return (
    <section className="step step--photos" aria-labelledby="step-photos-title">
      <header className="step-head">
        <p className="step-eyebrow">02 · 整理照片</p>
        <h1 id="step-photos-title" className="step-title">
          把照片，放回 2026 里
        </h1>
        <p className="step-lead">
          选一些照片，写下当时的说明，再把它们放回对应的月份或事件。照片只会在你的浏览器里压缩、排序和排版，不会上传。
        </p>
      </header>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        hidden
        onChange={(event) => onFileInputChange(event.target.files)}
      />

      <div
        className={`upload-zone ${dragActive ? 'is-drag-active' : ''} ${isFull ? 'is-full' : ''}`}
        onDragEnter={(event) => {
          if (draggingId) return;
          event.preventDefault();
          setDragActive(true);
        }}
        onDragOver={(event) => {
          if (draggingId) return;
          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={(event) => {
          const related = event.relatedTarget as Node | null;
          if (!related || !event.currentTarget.contains(related)) setDragActive(false);
        }}
        onDrop={handleZoneDrop}
      >
        <div className="upload-zone-inner">
          <span className="upload-mark" aria-hidden="true">
            ＋
          </span>
          <p className="upload-title">
            {processing
              ? `正在处理照片 ${processing.done} / ${processing.total}…`
              : isFull
                ? `已经放满 ${LIMITS.maxPhotos} 张照片`
                : '把照片拖到这里，或点击选择'}
          </p>
          <p className="upload-help">
            支持 JPG、PNG、WebP、HEIC 等常见格式 · 最多 {LIMITS.maxPhotos} 张 · 会自动压缩
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            disabled={processing !== null || isFull}
            onClick={() => fileInputRef.current?.click()}
          >
            {processing ? '处理中…' : isFull ? '已放满' : '选择照片'}
          </button>
          <p className="upload-privacy">照片只在本机处理和保存，不会上传到服务器，也不会发送给 AI。</p>
        </div>
      </div>

      {uploadErrors.length > 0 ? (
        <div className="form-errors" role="alert">
          <p className="form-errors-title">有些照片没有放进去：</p>
          <ul>
            {uploadErrors.map((error, index) => (
              <li key={`${error}-${index}`}>{error}</li>
            ))}
          </ul>
          <button type="button" className="btn-text btn-text--small" onClick={() => setUploadErrors([])}>
            知道了
          </button>
        </div>
      ) : null}

      {state.photos.length === 0 ? (
        <p className="empty-inline empty-inline--photo">
          没有照片也可以继续——文字同样能组成一份年度总结。也可以之后再回来添加。
        </p>
      ) : (
        <>
          <div className="photos-toolbar">
            <p className="photos-count">
              已放 {state.photos.length} 张照片
              {state.photos.length > 0 ? <span className="photos-cover-name"> · 封面已选择</span> : null}
            </p>
            <p className="photos-hint">拖动照片或使用 ↑ ↓ 调整顺序；「设为封面」用于分享卡片和总结封面。</p>
          </div>

          <div className="photo-grid">
            {state.photos.map((photo, index) => (
              <PhotoCard
                key={photo.id}
                photo={photo}
                index={index}
                total={state.photos.length}
                events={state.events}
                isCover={state.coverPhotoId === photo.id}
                dragging={draggingId === photo.id}
                dropTarget={dragOverId === photo.id}
                onDragStart={(event) => handlePhotoDragStart(photo.id, event)}
                onDragEnd={handlePhotoDragEnd}
                onDragOver={(event) => handlePhotoDragOver(photo.id, event)}
                onDrop={(event) => handlePhotoDrop(photo.id, event)}
                onDragLeave={(event) => handlePhotoDragLeave(photo.id, event)}
              />
            ))}
          </div>
          <p className="inline-note">
            没有照片说明也没关系：总结会按你排好的顺序使用照片，不会猜测画面里的人物或事件。
          </p>
        </>
      )}

      <div className="step-actions">
        <button type="button" className="btn btn-secondary" onClick={previousStep}>
          上一步
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={nextStep}
          disabled={processing !== null}
        >
          下一步：选择风格
        </button>
      </div>
    </section>
  );
}
