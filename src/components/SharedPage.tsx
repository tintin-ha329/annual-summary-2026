import { useEffect, useState } from 'react';
import type { Snapshot } from '../lib/sharing';
import { Soundtrack } from './Soundtrack';

export function PublishedReport({ data }: { data: Snapshot }) {
  return <article className="published">
    <header>
      <span>2026　/　年 度 回 忆 录</span>
      <h1>{data.title || '我的 2026'}</h1>
      <div>{data.keywords.map((word, i) => <b key={i}># {word}</b>)}</div>
    </header>
    <div className="published-text">
      {data.cover && <img src={data.cover} alt="年报封面" />}
      <p>{data.opening}</p>
      {data.sections.map((section, i) => <section key={i}>
        <small>MEMORY　/　{String(i + 1).padStart(2, '0')}</small>
        <h2>{section.heading}</h2>
        {section.images.map((url, j) => <img src={url} alt={section.heading + '配图 ' + (j + 1)} key={j} loading="lazy" />)}
        <p>{section.body}</p>
      </section>)}
      <p>{data.closing}</p>
    </div>
    <footer>{data.futureMessage && <><h2>给 2027 的自己</h2><p>{data.futureMessage}</p></>}
      <span>2026，未完待续</span>
    </footer>
  </article>;
}

export function SharedPage({ id }: { id: string }) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!/^[\w-]{24}$/.test(id)) {
      setError('这个链接不完整。');
      return;
    }
    const controller = new AbortController();
    fetch('/api/shares/' + id, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (response.status === 404) return setError('这份年报已过期、已撤销或不存在。');
        if (!response.ok) throw Error();
        const result = await response.json();
        setData(result.snapshot);
      }).catch(() => {
        if (!controller.signal.aborted) setError('暂时无法读取年报，请检查网络后刷新。');
      });
    return () => controller.abort();
  }, [id]);
  if (!data) return <main className="boot-screen" role="status">{error || '正在翻开年报…'}</main>;
  return <main className="shared-page"><Soundtrack /><PublishedReport data={data} /></main>;
}
