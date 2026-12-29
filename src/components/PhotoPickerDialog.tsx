import { useMemo } from 'react';
import { Modal } from './Modal';
import { photoMetaText } from '../lib/reportText';
import { useAppStore } from '../state/AppStore';
import type { PhotoAsset, Report } from '../types';

export interface PhotoPickTarget {
  sectionIndex: number;
  replaceIndex: number | null;
}

interface PhotoPickerDialogProps {
  target: PhotoPickTarget | null;
  report: Report | null;
  photos: PhotoAsset[];
  coverPhotoId: string | null;
  onClose: () => void;
  onChoose: (sectionIndex: number, replaceIndex: number | null, photoId: string) => void;
}

export function PhotoPickerDialog({
  target,
  report,
  photos,
  coverPhotoId,
  onClose,
  onChoose,
}: PhotoPickerDialogProps) {
  const { goToStep } = useAppStore();

  const usageMap = useMemo(() => {
    const map = new Map<string, { sectionIndex: number; photoIndex: number }[]>();
    if (!report) return map;
    report.sections.forEach((section, sectionIndex) => {
      section.photoIds.forEach((photoId, photoIndex) => {
        const list = map.get(photoId) ?? [];
        list.push({ sectionIndex, photoIndex });
        map.set(photoId, list);
      });
    });
    return map;
  }, [report]);

  if (!target || !report) return null;

  const title =
    target.replaceIndex === null
      ? `为第 ${target.sectionIndex + 1} 段添加照片`
      : `替换第 ${target.sectionIndex + 1} 段的照片`;

  return (
    <Modal
      open
      onClose={onClose}
      title={title}
      size="md"
      footer={
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          取消
        </button>
      }
    >
      {photos.length === 0 ? (
        <div className="picker-empty">
          <p>还没有照片。可以回到「整理照片」添加。</p>
          <button
            type="button"
            className="btn btn-primary btn-small"
            onClick={() => {
              onClose();
              goToStep(2);
            }}
          >
            去添加照片
          </button>
        </div>
      ) : (
        <>
          <p className="picker-lead">
            每张照片只能出现一次；已经用过的照片和封面照片会显示为不可选。
          </p>
          <div className="picker-grid">
            {photos.map((photo, index) => {
              const usages = usageMap.get(photo.id) ?? [];
              const otherUsage = usages.find(
                (usage) =>
                  !(
                    usage.sectionIndex === target.sectionIndex &&
                    target.replaceIndex !== null &&
                    usage.photoIndex === target.replaceIndex
                  ),
              );
              const isCurrent =
                target.replaceIndex !== null &&
                usages.some(
                  (usage) =>
                    usage.sectionIndex === target.sectionIndex &&
                    usage.photoIndex === target.replaceIndex,
                );
              const isCover = photo.id === coverPhotoId;
              const disabled = isCover || Boolean(otherUsage);
              const caption = photo.caption.trim();
              const meta = photoMetaText(photo);
              return (
                <button
                  key={photo.id}
                  type="button"
                  className={`picker-item ${disabled ? 'is-disabled' : ''} ${
                    isCurrent ? 'is-current' : ''
                  }`}
                  data-photo-id={photo.id}
                  disabled={disabled}
                  onClick={() => onChoose(target.sectionIndex, target.replaceIndex, photo.id)}
                >
                  <span className="picker-thumb">
                    <img
                      src={photo.url}
                      alt={caption || `第 ${index + 1} 张照片`}
                      draggable={false}
                    />
                  </span>
                  <span className="picker-info">
                    <span className="picker-caption">
                      {caption || meta || `第 ${index + 1} 张照片`}
                    </span>
                    {caption && meta ? <span className="picker-meta">{meta}</span> : null}
                    {isCover ? (
                      <span className="picker-usage">已用作封面</span>
                    ) : otherUsage ? (
                      <span className="picker-usage">
                        已在第 {otherUsage.sectionIndex + 1} 段使用
                      </span>
                    ) : isCurrent ? (
                      <span className="picker-usage picker-usage--current">当前照片</span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </Modal>
  );
}
