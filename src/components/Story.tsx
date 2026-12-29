import { useEffect, useRef, useState } from 'react';
import type { Snapshot } from '../lib/sharing';
import { Icon } from './Icons';
import { Soundtrack } from './Soundtrack';
import type { InterestSummary } from '../lib/interests';

type Events = { month: number | null; description: string }[];
type Topics = InterestSummary & { source: string };

function InterestPage({ stats }: { stats: Topics }) {
  const [active, setActive] = useState(0);
  const selected = stats.topics[active];
  const share = selected.count / stats.total;
  return <div className="calendar-view">
    <span className="story-tag">INTERESTS　/　2026</span>
    <h2>记录里的兴趣线索</h2>
    <div className="topic-plot">
      <div className="topic-ring" key={active} aria-live="polite">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="53" />
          <circle cx="60" cy="60" r="53" pathLength="100" strokeDasharray={share * 100 + ' 100'}/>
        </svg>
        <span><b>{selected.label}</b>{selected.count} / {stats.total} 条</span>
      </div>
      <div className="topic-picks">
        {stats.topics.map(({ label, count }, i) => <button key={i} aria-pressed={active === i} onClick={() => setActive(i)}>
          <span>{label}</span><i style={{ width: (count / stats.topics[0].count * 100) + '%' }}/><b>{count}</b>
        </button>)}
      </div>
    </div>
    <p className="story-hint">{stats.source} · 仅本人可见</p>
    <p className="story-hint">每条记录可以提及多个主题。这里统计关键词提及，不代表参加活动的次数。</p>
  </div>;
}

function Calendar({ events, data }: { events: Events; data: Snapshot }) {
  const months = Array.from({ length: 12 }, (_, i) => events.filter(e => e.month === i + 1));
  const max = Math.max(...months.map(m => m.length));
  const [month, selectMonth] = useState(months.findIndex(m => m.length === max));
  const photoCount = data.sections.reduce((total, section) => total + section.images.length, data.cover ? 1 : 0);
  const [keyword, setKeyword] = useState(0);
  const word = data.keywords[keyword];
  const excerpt = word && [data.opening, ...data.sections.flatMap(s => [s.heading, s.body]), data.closing]
    .flatMap(s => s.split(/[。！？\n]/)).find(s => s.includes(word));
  return <div className="calendar-view">
    <span className="story-tag">YEAR IN REVIEW　/　2026</span>
    <h2>这一年，留下了什么？</h2>
    <div className="story-totals">
      <span><b>{data.sections.length}</b> 个篇章</span>
      {photoCount > 0 && <span><b>{photoCount}</b> 张照片</span>}
      {events.length > 0 && <span><b>{events.length}</b> 条事件</span>}
    </div>
    {max > 0 ? <>
      <p className="story-hint">选择月份，重温标过时间的年度事件</p>
      <div className="story-months">
        {months.map((entries, i) => <button key={i} disabled={!entries.length} aria-pressed={i === month}
          aria-label={i + 1 + ' 月，' + entries.length + ' 条事件'} onClick={() => selectMonth(i)}>
          <i style={{ height: Math.max(5, 100 * entries.length / max) + '%', animationDelay: i * 45 + 'ms' }} />
          {i + 1}
        </button>)}
      </div>
      <div className="month-stories" key={month} aria-live="polite">
        {months[month].map((entry, i) => <p key={i}><strong>{month + 1} 月</strong>　{entry.description}</p>)}
      </div>
    </> : <>
      <p className="story-hint">年度关键词</p>
      <div className="story-words">{data.keywords.map((w, i) =>
        <button key={i} aria-pressed={keyword === i} onClick={() => setKeyword(i)}># {w}</button>)}</div>
      <p key={keyword} className="month-stories">{excerpt ? '「' + excerpt + '」' : '「' + (word || '2026') + '」'}</p>
    </>}
  </div>;
}

function Chapter({ section, index }: { section: Snapshot['sections'][number]; index: number }) {
  const [photo, setPhoto] = useState(0);
  const count = section.images.length;
  return <div className="chapter-view">
    <div className="chapter-copy">
      <span className="story-tag">MEMORY　/　{String(index + 1).padStart(2, '0')}</span>
      <h2>{section.heading}</h2>
      <p className="story-prose">{section.body}</p>
    </div>
    {count > 0 && <div className="chapter-album">
      <button className="story-photo" disabled={count === 1} onClick={() => setPhoto((photo + 1) % count)}
        aria-label={count > 1 ? '下一张照片' : '本章配图'}>
        <img key={photo} src={section.images[photo]} alt={section.heading + '配图'} />
        {count > 1 && <span>{photo + 1} / {count}　点击换一张 ↻</span>}
      </button>
    </div>}
  </div>;
}

export function Story({ data, events, topics, onExit, onShare, sample = false }: {
  data: Snapshot; events: Events; topics: Topics; onExit: () => void; onShare?: () => void; sample?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [opened, setOpened] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const firstChapter = topics.topics.length ? 3 : 2;
  const last = data.sections.length + firstChapter;
  const finale = index === last;
  const go = (next: number) => {
    if (next < 0 || next > last) return;
    setIndex(next);
    setOpened(false);
  };
  useEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    element.showModal();
    return () => { element.close(); document.body.style.overflow = overflow; };
  }, []);
  return <dialog ref={dialog} className={'story ' + (finale ? 'night' : index === 0 ? 'sunrise' : 'daylight')}
    aria-label={sample ? '互动年报示例' : '我的互动年报'} onCancel={onExit}
    onKeyDown={e => {
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key === 'ArrowLeft') go(index - 1);
    }}
    onTouchStart={e => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }}
    onTouchEnd={e => {
      if (!touch.current) return;
      const dx = e.changedTouches[0].clientX - touch.current.x;
      const dy = e.changedTouches[0].clientY - touch.current.y;
      if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.6) go(index + (dx < 0 ? 1 : -1));
      touch.current = null;
    }}>
    <header className="story-top">
      <span>{sample ? '示例年报' : '我的年报'}　/　2026</span>
      <Soundtrack />
      <button onClick={onExit}>{sample ? '退出示例' : '返回编辑'} <Icon name="close" size={18}/></button>
    </header>
    <div className="story-scroll" key={index} tabIndex={0} aria-live="polite">
      <div className="story-frame">
        {index === 0 ? <div className="story-intro">
          <span className="story-tag">2026　·　我的年度故事</span>
          <h1>{data.title || '我的 2026'}</h1>
          <div className="intro-words">{data.keywords.map((word, i) => <span key={i}># {word}</span>)}</div>
          <p className="story-prose">{data.opening}</p>
          {data.cover && <figure className="story-cover"><img alt="年报封面" src={data.cover} /></figure>}
        </div> : index === 1 ? <Calendar events={events} data={data} /> :
          index < firstChapter ? <InterestPage stats={topics} /> :
          finale ? <div className="letter-view">
            <span className="story-tag">下一站　/　2027</span>
            <h2>未完待续</h2>
            <p className="story-prose">{data.closing}</p>
            {data.futureMessage && (opened ? <article className="letter-paper">
              <strong>给 2027 的自己</strong><p className="story-prose">{data.futureMessage}</p>
            </article> : <button className="letter-open" onClick={() => setOpened(true)}>
              <Icon name="mail" size={30} /> 拆开给 2027 的信
            </button>)}
          </div> :
          <Chapter index={index - firstChapter} section={data.sections[index - firstChapter]} />}
      </div>
    </div>
    <nav className="story-nav" aria-label="翻页">
      <button disabled={!index} className="prev-page" aria-label="上一页" onClick={() => go(index - 1)}><Icon name="arrow" /></button>
      <div>{Array.from({ length: last + 1 }, (_, i) => <button key={i} aria-label={'第 ' + (i + 1) + ' 页'}
        aria-current={index === i ? 'page' : undefined} onClick={() => go(i)} />)}</div>
      <button className="next-page" onClick={() => go(finale ? 0 : index + 1)}>
        {finale ? '再看一遍' : index ? '下一页' : '翻开年报'} <Icon name="arrow" size={17} />
      </button>
    </nav>
    {finale && onShare && <button className="story-share" onClick={onShare}><Icon name="share" /> 分享年报</button>}
  </dialog>;
}
