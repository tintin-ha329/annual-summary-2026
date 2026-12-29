import { AutoGrowTextarea } from './AutoGrowTextarea';
import {
  LIMITS,
  MEMORY_PRESET_OPTIONS,
  MONTHS,
  MOOD_SCORE_OPTIONS,
  PHOTO_WALL_LAYOUT_OPTIONS,
} from '../data/options';
import { displayDataCards, displayMemories, displayWishes } from '../lib/album';
import { uid } from '../lib/ids';
import { photoMetaText } from '../lib/reportText';
import type {
  DataCard,
  MemoryItem,
  MoodEntry,
  MoodScore,
  PhotoAsset,
  PhotoWallLayout,
  WishItem,
  YearEvent,
} from '../types';

function ModuleHeading({ title }: { title: string }) {
  return (
    <header className="r-module-head">
      <h2 className="r-module-title">{title}</h2>
    </header>
  );
}

function Paragraphs({ text, className }: { text: string; className?: string }) {
  const blocks = text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);
  if (blocks.length === 0) return null;
  return (
    <div className={className}>
      {blocks.map((block, index) => (
        <p key={index}>{block}</p>
      ))}
    </div>
  );
}

function PhotoCaptionInline({ photo }: { photo: PhotoAsset }) {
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

// ---------------------------------------------------------------------------
// Data cards
// ---------------------------------------------------------------------------

export function DataCardsModule({
  cards,
  editing,
  onChange,
}: {
  cards: DataCard[];
  editing: boolean;
  onChange: (cards: DataCard[]) => void;
}) {
  const visible = displayDataCards(cards);
  if (!editing && visible.length === 0) return null;

  const updateCard = (id: string, patch: Partial<Omit<DataCard, 'id'>>) => {
    onChange(cards.map((card) => (card.id === id ? { ...card, ...patch } : card)));
  };

  return (
    <div className="r-data">
      <ModuleHeading title="数据卡片" />
      {editing ? (
        <>
          {cards.length > 0 ? (
            <div className="r-data-grid r-data-grid--editing">
              {cards.map((card) => (
                <div className="r-data-card r-data-card--editing" key={card.id}>
                  <label className="r-edit-field">
                    <span>项目</span>
                    <input
                      className="r-edit-input"
                      value={card.label}
                      maxLength={LIMITS.dataLabel}
                      placeholder="比如：读完的书"
                      onChange={(event) => updateCard(card.id, { label: event.target.value })}
                    />
                  </label>
                  <div className="r-data-edit-values">
                    <label className="r-edit-field">
                      <span>数值</span>
                      <input
                        className="r-edit-input"
                        value={card.value}
                        maxLength={LIMITS.dataValue}
                        inputMode="decimal"
                        placeholder="比如：12"
                        onChange={(event) => updateCard(card.id, { value: event.target.value })}
                      />
                    </label>
                    <label className="r-edit-field">
                      <span>单位</span>
                      <input
                        className="r-edit-input"
                        value={card.unit}
                        maxLength={LIMITS.dataUnit}
                        placeholder="本 / 次 / 小时"
                        onChange={(event) => updateCard(card.id, { unit: event.target.value })}
                      />
                    </label>
                  </div>
                  <button
                    type="button"
                    className="r-inline-remove"
                    onClick={() => onChange(cards.filter((item) => item.id !== card.id))}
                  >
                    删除
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="r-module-empty">用几个数字，记下这一年里你真正做过的事。</p>
          )}
          <div className="r-module-edit-actions">
            <button
              type="button"
              className="btn-text btn-text--small"
              disabled={cards.length >= LIMITS.maxDataCards}
              onClick={() =>
                onChange([...cards, { id: uid('d-'), label: '', value: '', unit: '' }])
              }
            >
              ＋ 添加一项
            </button>
            {cards.length >= LIMITS.maxDataCards ? (
              <span className="r-edit-note">最多添加 {LIMITS.maxDataCards} 项。</span>
            ) : null}
          </div>
        </>
      ) : (
        <div className="r-data-grid">
          {visible.map((card) => (
            <article className="r-data-card" key={card.id}>
              {card.label.trim() ? <span className="r-data-label">{card.label.trim()}</span> : null}
              <p className="r-data-number">
                <span className="r-data-value">{card.value.trim()}</span>
                {card.unit.trim() ? <span className="r-data-unit">{card.unit.trim()}</span> : null}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Memory list
// ---------------------------------------------------------------------------

export function MemoriesModule({
  items,
  editing,
  onChange,
}: {
  items: MemoryItem[];
  editing: boolean;
  onChange: (items: MemoryItem[]) => void;
}) {
  const visible = displayMemories(items);
  if (!editing && visible.length === 0) return null;

  const customCount = items.filter((item) => item.kind === 'custom').length;
  const updateItem = (id: string, patch: Partial<Omit<MemoryItem, 'id' | 'kind'>>) => {
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  return (
    <div className="r-memories">
      <ModuleHeading title="记忆清单" />
      {editing ? (
        <>
          <div className="r-memory-list r-memory-list--edit">
            {items.map((item) => {
              const preset = MEMORY_PRESET_OPTIONS.find((option) => option.kind === item.kind);
              return (
                <div className="r-memory-item" key={item.id}>
                  {item.kind === 'custom' ? (
                    <input
                      className="r-edit-input r-memory-label-input"
                      value={item.label}
                      maxLength={LIMITS.customMemoryLabel}
                      placeholder="自定义项目"
                      aria-label="自定义项目名称"
                      onChange={(event) => updateItem(item.id, { label: event.target.value })}
                    />
                  ) : (
                    <h3 className="r-memory-label">{item.label}</h3>
                  )}
                  <AutoGrowTextarea
                    className="r-edit-textarea r-memory-input"
                    value={item.text}
                    maxLength={LIMITS.memoryText}
                    placeholder={preset?.placeholder ?? '写点什么……'}
                    aria-label={item.label.trim() || '自定义记忆'}
                    onChange={(event) => updateItem(item.id, { text: event.target.value })}
                  />
                  {item.kind === 'custom' ? (
                    <button
                      type="button"
                      className="r-inline-remove"
                      onClick={() => onChange(items.filter((entry) => entry.id !== item.id))}
                    >
                      删除
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="r-module-edit-actions">
            <button
              type="button"
              className="btn-text btn-text--small"
              disabled={customCount >= LIMITS.maxCustomMemories}
              onClick={() =>
                onChange([
                  ...items,
                  { id: uid('mem-'), kind: 'custom', label: '', text: '' },
                ])
              }
            >
              ＋ 添加自定义项目
            </button>
            <span className="r-edit-note">都可以留空；没写的项目不会出现在纪念册里。</span>
          </div>
        </>
      ) : (
        <div className="r-memory-list">
          {visible.map((item) => (
            <article className="r-memory-item" key={item.id}>
              {item.label.trim() ? (
                <h3 className="r-memory-label">{item.label.trim()}</h3>
              ) : null}
              <p className="r-memory-text">{item.text.trim()}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mood curve
// ---------------------------------------------------------------------------

function MoodChart({ moods }: { moods: MoodEntry[] }) {
  const xFor = (month: number) => ((month - 0.5) / 12) * 600;
  const yFor = (score: number) => 130 - ((score - 1) / 4) * 100;
  const monthScores = new Map(moods.map((entry) => [entry.month, entry.score]));
  const groups: { month: number; score: number }[][] = [];
  let current: { month: number; score: number }[] = [];
  for (let month = 1; month <= 12; month += 1) {
    const score = monthScores.get(month);
    if (typeof score === 'number') {
      current.push({ month, score });
    } else if (current.length > 0) {
      groups.push(current);
      current = [];
    }
  }
  if (current.length > 0) groups.push(current);
  const points = groups.flat();

  return (
    <div className="r-mood-chart">
      <svg
        className="r-mood-svg"
        viewBox="0 0 600 160"
        role="img"
        aria-label="情绪曲线，仅展示填写过评分的月份"
      >
        <title>情绪曲线</title>
        {[1, 2, 3, 4, 5].map((score) => (
          <line
            key={score}
            x1="0"
            x2="600"
            y1={yFor(score)}
            y2={yFor(score)}
            className="r-mood-guide"
          />
        ))}
        {groups
          .filter((group) => group.length > 1)
          .map((group, index) => (
            <polyline
              key={`line-${index}`}
              className="r-mood-line"
              points={group.map((point) => `${xFor(point.month)},${yFor(point.score)}`).join(' ')}
            />
          ))}
        {points.map((point) => (
          <circle
            key={point.month}
            cx={xFor(point.month)}
            cy={yFor(point.score)}
            r="6"
            className="r-mood-dot"
          />
        ))}
      </svg>
      <div className="r-mood-months" aria-hidden="true">
        {Array.from({ length: 12 }, (_, index) => (
          <span key={index + 1}>{index + 1}</span>
        ))}
      </div>
      <div className="r-mood-scale">
        <span>1 很低落</span>
        <span>5 很舒展</span>
      </div>
    </div>
  );
}

export function MoodModule({
  moods,
  editing,
  onChange,
}: {
  moods: MoodEntry[];
  editing: boolean;
  onChange: (moods: MoodEntry[]) => void;
}) {
  const hasScore = moods.some((entry) => entry.score !== null);
  const notes = moods.filter((entry) => entry.note.trim());
  if (!editing && !hasScore && notes.length === 0) return null;

  const updateEntry = (
    month: number,
    patch: Partial<Pick<MoodEntry, 'score' | 'note'>>,
  ) => {
    onChange(moods.map((entry) => (entry.month === month ? { ...entry, ...patch } : entry)));
  };

  return (
    <div className="r-mood">
      <ModuleHeading title="情绪曲线" />
      {hasScore ? (
        <MoodChart moods={moods} />
      ) : editing ? (
        <p className="r-module-empty">选一个月份，给那段时间留一个分数。没填的月份不会有分数。</p>
      ) : null}
      {editing ? (
        <div className="r-mood-editor">
          {moods.map((entry) => (
            <div className="r-mood-edit-row" key={entry.month}>
              <label className="r-mood-edit-month">
                <span>{entry.month} 月</span>
                <select
                  className="r-edit-select"
                  value={entry.score ?? ''}
                  aria-label={`${entry.month} 月生活状态评分`}
                  onChange={(event) =>
                    updateEntry(entry.month, {
                      score: event.target.value
                        ? (Number(event.target.value) as MoodScore)
                        : null,
                    })
                  }
                >
                  <option value="">未填</option>
                  {MOOD_SCORE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.value} · {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <input
                className="r-edit-input r-mood-edit-note"
                value={entry.note}
                maxLength={LIMITS.moodNote}
                placeholder="这个月的备注（选填）"
                aria-label={`${entry.month} 月备注`}
                onChange={(event) => updateEntry(entry.month, { note: event.target.value })}
              />
            </div>
          ))}
        </div>
      ) : notes.length > 0 ? (
        <ul className="r-mood-notes">
          {notes.map((entry) => (
            <li key={entry.month}>
              <span>{entry.month} 月</span>
              <p>{entry.note.trim()}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Photo wall
// ---------------------------------------------------------------------------

export function PhotoWallModule({
  photos,
  layout,
  editing,
  onLayoutChange,
}: {
  photos: PhotoAsset[];
  layout: PhotoWallLayout;
  editing: boolean;
  onLayoutChange: (layout: PhotoWallLayout) => void;
}) {
  if (!editing && photos.length === 0) return null;

  const renderPhoto = (photo: PhotoAsset, withCaption: boolean) => (
    <figure className="r-wall-card" key={photo.id}>
      <div className="r-wall-frame">
        <img
          src={photo.url}
          alt={photo.caption.trim() || photo.name || '年度照片'}
          draggable={false}
        />
      </div>
      {withCaption ? <PhotoCaptionInline photo={photo} /> : null}
    </figure>
  );

  return (
    <div className="r-photo-wall-module">
      <ModuleHeading title="照片墙" />
      {editing && photos.length > 0 ? (
        <div className="r-wall-layouts" role="group" aria-label="照片墙布局">
          {PHOTO_WALL_LAYOUT_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`r-layout-pill ${layout === option.id ? 'is-active' : ''}`}
              aria-pressed={layout === option.id}
              title={option.description}
              onClick={() => onLayoutChange(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      ) : null}
      {photos.length === 0 ? (
        <p className="r-module-empty">还没有照片。在第二步添加照片后，这里会自动出现。</p>
      ) : layout === 'grid' ? (
        <div
          className="r-photo-wall r-photo-wall--grid"
          style={{
            gridTemplateColumns: `repeat(${Math.min(3, photos.length)}, minmax(0, 1fr))`,
          }}
        >
          {photos.map((photo) => renderPhoto(photo, false))}
        </div>
      ) : layout === 'film' ? (
        <div
          className="r-photo-wall r-photo-wall--film"
          style={{
            gridTemplateColumns: `repeat(${photos.length === 1 ? 1 : 2}, minmax(0, 1fr))`,
          }}
        >
          {photos.map((photo) => renderPhoto(photo, true))}
        </div>
      ) : (
        <div className="r-photo-wall r-photo-wall--masonry">
          {photos.map((photo) => renderPhoto(photo, true))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Future outlook
// ---------------------------------------------------------------------------

export function FutureModule({
  futureMessage,
  wishes,
  futureLetter,
  editing,
  onFutureMessageChange,
  onWishesChange,
  onLetterChange,
  onPolishLetter,
  polishDisabled = false,
}: {
  futureMessage: string;
  wishes: WishItem[];
  futureLetter: string;
  editing: boolean;
  onFutureMessageChange: (value: string) => void;
  onWishesChange: (wishes: WishItem[]) => void;
  onLetterChange: (value: string) => void;
  onPolishLetter?: () => void;
  polishDisabled?: boolean;
}) {
  const visibleWishes = displayWishes(wishes);
  const hasFuture = Boolean(futureMessage.trim() || visibleWishes.length || futureLetter.trim());
  if (!editing && !hasFuture) return null;

  return (
    <div className="r-future-module">
      <ModuleHeading title="未来展望" />
      {editing || futureMessage.trim() ? (
        <div className="r-future">
          <p className="r-future-label">给 2027 的自己</p>
          {editing ? (
            <AutoGrowTextarea
              className="r-edit-textarea r-future-text"
              value={futureMessage}
              maxLength={5000}
              aria-label="给 2027 年的寄语"
              onChange={(event) => onFutureMessageChange(event.target.value)}
            />
          ) : (
            <Paragraphs text={futureMessage} className="r-future-text" />
          )}
        </div>
      ) : null}

      {editing ? (
        <>
          <div className="r-wishes">
            <h3 className="r-block-label">2027 的愿望</h3>
            {wishes.length > 0 ? (
              <div className="r-wish-list">
                {wishes.map((wish, index) => (
                  <div className="r-wish-row" key={wish.id}>
                    <span className="r-wish-index" aria-hidden="true">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <input
                      className="r-edit-input"
                      value={wish.text}
                      maxLength={LIMITS.wishText}
                      placeholder="想带去 2027 的一个愿望"
                      aria-label={`第 ${index + 1} 个愿望`}
                      onChange={(event) =>
                        onWishesChange(
                          wishes.map((item) =>
                            item.id === wish.id ? { ...item, text: event.target.value } : item,
                          ),
                        )
                      }
                    />
                    <button
                      type="button"
                      className="r-inline-remove"
                      onClick={() => onWishesChange(wishes.filter((item) => item.id !== wish.id))}
                    >
                      删除
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
            <div className="r-module-edit-actions">
              <button
                type="button"
                className="btn-text btn-text--small"
                disabled={wishes.length >= LIMITS.maxWishes}
                onClick={() => onWishesChange([...wishes, { id: uid('w-'), text: '' }])}
              >
                ＋ 添加愿望
              </button>
              {wishes.length >= LIMITS.maxWishes ? (
                <span className="r-edit-note">最多写 {LIMITS.maxWishes} 个。</span>
              ) : null}
            </div>
          </div>
          <div className="r-letter">
            <h3 className="r-block-label">写给未来自己的信</h3>
            <AutoGrowTextarea
              className="r-edit-textarea r-letter-input"
              value={futureLetter}
              maxLength={LIMITS.futureLetter}
              placeholder="想对一年后的自己说什么？不用写得很完整，想到哪里写到哪里。"
              aria-label="写给未来自己的信"
              onChange={(event) => onLetterChange(event.target.value)}
            />
            {onPolishLetter ? (
              <div className="r-module-edit-actions">
                <button
                  type="button"
                  className="btn-text btn-text--small"
                  onClick={onPolishLetter}
                  disabled={polishDisabled || !futureLetter.trim()}
                >
                  AI 润色
                </button>
                <span className="r-edit-note">只发送这封信，不会添加新的事实。</span>
              </div>
            ) : null}
          </div>
        </>
      ) : (
        <>
          {visibleWishes.length > 0 ? (
            <div className="r-wishes">
              <h3 className="r-block-label">2027 的愿望</h3>
              <ol className="r-wish-list">
                {visibleWishes.map((wish, index) => (
                  <li key={wish.id}>
                    <span className="r-wish-index" aria-hidden="true">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span>{wish.text.trim()}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          {futureLetter.trim() ? (
            <div className="r-letter">
              <h3 className="r-block-label">写给未来自己的信</h3>
              <Paragraphs text={futureLetter} className="r-letter-text" />
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

function sortedEvents(events: YearEvent[], includeEmpty: boolean): YearEvent[] {
  return [...events]
    .filter((event) => includeEmpty || event.description.trim())
    .sort((a, b) => (a.month ?? 99) - (b.month ?? 99));
}

export function TimelineModule({
  events,
  editing,
  onAdd,
  onUpdate,
  onRemove,
}: {
  events: YearEvent[];
  editing: boolean;
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<Pick<YearEvent, 'month' | 'description'>>) => void;
  onRemove: (id: string) => void;
}) {
  const shown = sortedEvents(events, editing);
  if (!editing && shown.length === 0) return null;

  return (
    <div className="r-timeline-module">
      <ModuleHeading title="时间轴" />
      {shown.length > 0 ? (
        <div className="r-timeline">
          {shown.map((event) => (
            <article className="r-timeline-item" key={event.id}>
              <span className="r-timeline-dot" aria-hidden="true" />
              {editing ? (
                <div className="r-timeline-edit">
                  <select
                    className="r-edit-select"
                    value={event.month ?? ''}
                    aria-label="事件月份"
                    onChange={(changeEvent) =>
                      onUpdate(event.id, {
                        month: changeEvent.target.value
                          ? Number(changeEvent.target.value)
                          : null,
                      })
                    }
                  >
                    <option value="">未标月份</option>
                    {MONTHS.map((month) => (
                      <option key={month.value} value={month.value}>
                        {month.label}
                      </option>
                    ))}
                  </select>
                  <input
                    className="r-edit-input"
                    value={event.description}
                    maxLength={LIMITS.eventDescription}
                    placeholder="这个月发生的事"
                    aria-label="事件内容"
                    onChange={(changeEvent) =>
                      onUpdate(event.id, { description: changeEvent.target.value })
                    }
                  />
                  <button
                    type="button"
                    className="r-inline-remove"
                    onClick={() => onRemove(event.id)}
                  >
                    删除
                  </button>
                </div>
              ) : (
                <>
                  <span className="r-timeline-month">
                    {event.month ? `${event.month} 月` : '未标月份'}
                  </span>
                  <p className="r-timeline-text">{event.description.trim()}</p>
                </>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="r-module-empty">在记录里写下的年度事件，会按月份排在这里。</p>
      )}
      {editing ? (
        <div className="r-module-edit-actions">
          <button
            type="button"
            className="btn-text btn-text--small"
            disabled={events.length >= LIMITS.maxEvents}
            onClick={onAdd}
          >
            ＋ 添加事件
          </button>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Keywords
// ---------------------------------------------------------------------------

export function KeywordsModule({
  keywords,
  editing,
  onChange,
}: {
  keywords: string[];
  editing: boolean;
  onChange: (keywords: string[]) => void;
}) {
  const visible = keywords.map((keyword) => keyword.trim()).filter(Boolean);
  if (!editing && visible.length === 0) return null;

  return (
    <div className="r-keywords-module">
      <ModuleHeading title="年度关键词" />
      {editing ? (
        <>
          {keywords.length > 0 ? (
            <div className="r-keyword-editor">
              {keywords.map((keyword, index) => (
                <div className="r-keyword-edit-row" key={index}>
                  <input
                    className="r-edit-input"
                    value={keyword}
                    maxLength={LIMITS.keyword}
                    aria-label={`第 ${index + 1} 个关键词`}
                    onChange={(event) =>
                      onChange(
                        keywords.map((item, itemIndex) =>
                          itemIndex === index ? event.target.value : item,
                        ),
                      )
                    }
                  />
                  <button
                    type="button"
                    className="r-inline-remove"
                    onClick={() => onChange(keywords.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    删除
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="r-module-empty">选几个词，概括这一年的主要线索。</p>
          )}
          <div className="r-module-edit-actions">
            <button
              type="button"
              className="btn-text btn-text--small"
              disabled={keywords.length >= LIMITS.maxKeywords}
              onClick={() => onChange([...keywords, ''])}
            >
              ＋ 添加关键词
            </button>
          </div>
        </>
      ) : (
        <ul className="r-keywords" aria-label="年度关键词">
          {visible.map((keyword) => (
            <li key={keyword}>{keyword}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
