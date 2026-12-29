import { AutoGrowTextarea } from './AutoGrowTextarea';
import { LIMITS, TEMPLATE_FOOTERS, TEMPLATE_KICKERS } from '../data/options';
import { photoMetaText } from '../lib/reportText';
import type { PhotoAsset, Report, ReportSection, TemplateId } from '../types';

export interface ReportSheetProps {
  report: Report;
  photos: PhotoAsset[];
  template: TemplateId;
  coverPhotoId: string | null;
  editing: boolean;
  regeneratingIndex: number | null;
  onChange: (updater: (report: Report) => Report) => void;
  onRegenerateSection: (index: number) => void;
  onOpenPicker: (sectionIndex: number, replaceIndex: number | null) => void;
}

function TextBlocks({ text, className }: { text: string; className?: string }) {
  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  if (paragraphs.length === 0) return null;
  return (
    <div className={className}>
      {paragraphs.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
    </div>
  );
}

function PhotoCaption({ photo }: { photo: PhotoAsset }) {
  const caption = photo.caption.trim();
  const meta = photoMetaText(photo);
  if (!caption && !meta) return null;
  return (
    <figcaption className="r-photo-caption">
      {caption ? <span className="r-photo-caption-text">{caption}</span> : null}
      {meta ? <span className="r-photo-caption-meta">{meta}</span> : null}
    </figcaption>
  );
}

function HeroPhoto({ photo }: { photo: PhotoAsset }) {
  return (
    <figure className="r-hero" data-photo-id={photo.id}>
      <div className="r-hero-frame">
        <img src={photo.url} alt={photo.caption.trim() || '封面照片'} draggable={false} />
      </div>
      <PhotoCaption photo={photo} />
    </figure>
  );
}

export function ReportSheet({
  report,
  photos,
  template,
  coverPhotoId,
  editing,
  regeneratingIndex,
  onChange,
  onRegenerateSection,
  onOpenPicker,
}: ReportSheetProps) {
  const photoMap = new Map(photos.map((photo) => [photo.id, photo]));
  const heroPhoto =
    (coverPhotoId ? photoMap.get(coverPhotoId) : undefined) ?? photos[0] ?? undefined;

  const updateSection = (
    sectionIndex: number,
    updater: (section: ReportSection) => ReportSection,
  ) => {
    onChange((current) => ({
      ...current,
      sections: current.sections.map((section, index) =>
        index === sectionIndex ? updater(section) : section,
      ),
    }));
  };

  const moveSectionPhoto = (sectionIndex: number, photoIndex: number, direction: -1 | 1) => {
    updateSection(sectionIndex, (section) => {
      const target = photoIndex + direction;
      if (target < 0 || target >= section.photoIds.length) return section;
      const photoIds = [...section.photoIds];
      [photoIds[photoIndex], photoIds[target]] = [photoIds[target], photoIds[photoIndex]];
      return { ...section, photoIds };
    });
  };

  const removeSectionPhoto = (sectionIndex: number, photoIndex: number) => {
    updateSection(sectionIndex, (section) => ({
      ...section,
      photoIds: section.photoIds.filter((_, index) => index !== photoIndex),
    }));
  };

  return (
    <article
      className={`report-sheet tpl-${template}`}
      aria-label="2026 年度总结"
      data-editing={editing ? 'true' : 'false'}
    >
      <header className="r-cover">
        <p className="r-kicker">{TEMPLATE_KICKERS[template]}</p>
        <p className="r-cover-year" aria-hidden="true">
          2026
        </p>

        {editing ? (
          <div className="r-title-edit">
            {report.titles.length > 0 ? (
              <div className="r-title-candidates" role="group" aria-label="备选标题">
                {report.titles.map((candidate, index) => (
                  <button
                    key={`${candidate}-${index}`}
                    type="button"
                    className={`title-candidate ${report.title === candidate ? 'is-selected' : ''}`}
                    onClick={() => onChange((current) => ({ ...current, title: candidate }))}
                  >
                    备选 {index + 1} · {candidate}
                  </button>
                ))}
              </div>
            ) : null}
            <label className="sr-only" htmlFor="report-title-input">
              修改标题
            </label>
            <input
              id="report-title-input"
              className="r-edit-input r-edit-title"
              value={report.title}
              maxLength={LIMITS.title}
              onChange={(event) =>
                onChange((current) => ({ ...current, title: event.target.value }))
              }
            />
          </div>
        ) : (
          <h1 className="r-title">{report.title}</h1>
        )}

        {report.keywords.length > 0 ? (
          <ul className="r-keywords" aria-label="年度关键词">
            {report.keywords.map((keyword) => (
              <li key={keyword}>{keyword}</li>
            ))}
          </ul>
        ) : null}

        {heroPhoto ? <HeroPhoto photo={heroPhoto} /> : null}
      </header>

      {editing ? (
        <AutoGrowTextarea
          className="r-edit-textarea r-opening"
          value={report.opening}
          maxLength={5000}
          aria-label="开篇段落"
          onChange={(event) =>
            onChange((current) => ({ ...current, opening: event.target.value }))
          }
        />
      ) : (
        <TextBlocks text={report.opening} className="r-opening" />
      )}

      {report.sections.map((section, sectionIndex) => {
        const regenerating = regeneratingIndex === sectionIndex;
        return (
          <section className="r-section" key={section.id} data-section-index={sectionIndex}>
            <div className="r-section-head">
              <span className="r-section-index" aria-hidden="true">
                {String(sectionIndex + 1).padStart(2, '0')}
              </span>
              {editing ? (
                <input
                  className="r-edit-input r-edit-heading"
                  value={section.heading}
                  maxLength={80}
                  aria-label={`第 ${sectionIndex + 1} 段的小标题`}
                  onChange={(event) =>
                    updateSection(sectionIndex, (current) => ({
                      ...current,
                      heading: event.target.value,
                    }))
                  }
                />
              ) : (
                <h2 className="r-section-title">{section.heading}</h2>
              )}
              {editing ? (
                <button
                  type="button"
                  className={`btn-text btn-text--small r-regen-button ${
                    regenerating ? 'is-loading' : ''
                  }`}
                  onClick={() => onRegenerateSection(sectionIndex)}
                  disabled={regeneratingIndex !== null}
                >
                  {regenerating ? '正在重写…' : '换一版'}
                </button>
              ) : null}
            </div>

            {section.photoIds.length > 0 ? (
              <div
                className={`r-section-photos r-section-photos--${Math.min(section.photoIds.length, 4)}`}
              >
                {section.photoIds.map((photoId, photoIndex) => {
                  const photo = photoMap.get(photoId);
                  if (!photo) return null;
                  return (
                    <figure
                      className="r-photo"
                      key={`${section.id}-${photoId}`}
                      data-photo-id={photoId}
                    >
                      <div className="r-photo-frame">
                        <img
                          src={photo.url}
                          alt={photo.caption.trim() || `第 ${sectionIndex + 1} 段的配图`}
                          draggable={false}
                        />
                      </div>
                      <PhotoCaption photo={photo} />
                      {editing ? (
                        <div className="r-photo-controls">
                          <button
                            type="button"
                            onClick={() => onOpenPicker(sectionIndex, photoIndex)}
                            aria-label={`替换第 ${sectionIndex + 1} 段的第 ${photoIndex + 1} 张照片`}
                          >
                            替换
                          </button>
                          <button
                            type="button"
                            onClick={() => moveSectionPhoto(sectionIndex, photoIndex, -1)}
                            disabled={photoIndex === 0}
                            aria-label="前移这张照片"
                          >
                            前移
                          </button>
                          <button
                            type="button"
                            onClick={() => moveSectionPhoto(sectionIndex, photoIndex, 1)}
                            disabled={photoIndex === section.photoIds.length - 1}
                            aria-label="后移这张照片"
                          >
                            后移
                          </button>
                          <button
                            type="button"
                            onClick={() => removeSectionPhoto(sectionIndex, photoIndex)}
                            aria-label="移除这张照片"
                          >
                            移除
                          </button>
                        </div>
                      ) : null}
                    </figure>
                  );
                })}
              </div>
            ) : null}

            {editing ? (
              <>
                <AutoGrowTextarea
                  className="r-edit-textarea r-section-body"
                  value={section.body}
                  maxLength={8000}
                  aria-label={`第 ${sectionIndex + 1} 段正文`}
                  onChange={(event) =>
                    updateSection(sectionIndex, (current) => ({
                      ...current,
                      body: event.target.value,
                    }))
                  }
                />
                <div className="r-section-edit-actions">
                  <button
                    type="button"
                    className="btn-text btn-text--small"
                    onClick={() => onOpenPicker(sectionIndex, null)}
                  >
                    ＋ 添加照片
                  </button>
                  {section.photoIds.length === 0 ? (
                    <span className="r-no-photo-hint">这一段还没有照片</span>
                  ) : null}
                </div>
              </>
            ) : (
              <TextBlocks text={section.body} className="r-section-body" />
            )}
          </section>
        );
      })}

      {editing ? (
        <AutoGrowTextarea
          className="r-edit-textarea r-closing"
          value={report.closing}
          maxLength={5000}
          aria-label="结语"
          onChange={(event) =>
            onChange((current) => ({ ...current, closing: event.target.value }))
          }
        />
      ) : (
        <TextBlocks text={report.closing} className="r-closing" />
      )}

      <div className="r-future">
        <p className="r-future-label">给 2027 的自己</p>
        {editing ? (
          <AutoGrowTextarea
            className="r-edit-textarea r-future-text"
            value={report.futureMessage}
            maxLength={5000}
            aria-label="给 2027 年的寄语"
            onChange={(event) =>
              onChange((current) => ({ ...current, futureMessage: event.target.value }))
            }
          />
        ) : (
          <TextBlocks text={report.futureMessage} className="r-future-text" />
        )}
      </div>

      <footer className="r-footer">{TEMPLATE_FOOTERS[template]}</footer>
    </article>
  );
}
