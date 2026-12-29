import { useState } from 'react';
import { useAppStore } from '../state/AppStore';
import { useUi } from '../state/UiProvider';
import { formatClock } from '../lib/time';

const COLLAGE = [
  {
    className: 'collage-card--field',
    src: '/images/landing-field.jpg',
    alt: '傍晚的操场',
    caption: '傍晚的操场',
  },
  {
    className: 'collage-card--street',
    src: '/images/landing-street.jpg',
    alt: '梧桐树下的街道',
    caption: '梧桐树下',
  },
  {
    className: 'collage-card--desk',
    src: '/images/landing-desk.jpg',
    alt: '一盏台灯和摊开的笔记本',
    caption: '一盏台灯',
  },
  {
    className: 'collage-card--window',
    src: '/images/landing-window.jpg',
    alt: '火车窗外的冬天',
    caption: '车窗外的冬天',
  },
];

const STEP_NAMES: Record<number, string> = {
  1: '写下经历',
  2: '整理照片',
  3: '选择风格',
  4: '生成总结',
  5: '编辑导出',
};

export function Landing() {
  const { state, hasDraft, autosave, clearLocalData, savedAt } = useAppStore();
  const { openPrivacy, confirm, toast } = useUi();
  const [restarting, setRestarting] = useState(false);

  const start = () => {
    window.location.hash = '#/create';
  };

  const restart = async () => {
    const ok = await confirm({
      title: '重新开始？',
      message: '会清空当前保存在本机的草稿、照片，以及已经生成的年度总结。这个操作无法撤销。',
      confirmLabel: '清空并重新开始',
      cancelLabel: '再想想',
      danger: true,
    });
    if (!ok) return;
    setRestarting(true);
    try {
      await clearLocalData();
      toast('已清空本机草稿，可以重新开始了。', 'success');
      window.location.hash = '#/create';
    } finally {
      setRestarting(false);
    }
  };

  return (
    <div className="landing">
      <header className="landing-nav">
        <span className="brand">2026，未完待续</span>
        <button type="button" className="nav-link" onClick={openPrivacy}>
          隐私说明
        </button>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="hero-kicker">
              <span className="hero-kicker-line" aria-hidden="true" />
              一本关于 2026 的小小纪念册
            </p>
            <h1 className="hero-title">
              <span className="hero-title-year">2026，</span>
              <span className="hero-title-hand">未完待续</span>
            </h1>
            <p className="hero-subtitle">把零碎的日子，整理成属于你的故事。</p>

            <div className="hero-actions">
              <button
                type="button"
                className="btn btn-primary btn-large"
                onClick={start}
                disabled={restarting}
              >
                {hasDraft ? '继续写 2026' : '开始整理我的 2026'}
              </button>
              {hasDraft ? (
                <button type="button" className="btn-text" onClick={restart} disabled={restarting}>
                  重新开始
                </button>
              ) : null}
            </div>

            {hasDraft ? (
              <p className="hero-resume">
                上次停在第 {state.step} 步 · {STEP_NAMES[state.step] ?? ''} ·{' '}
                {autosave ? '草稿保存在本机' : '自动保存已关闭'}
                {autosave && savedAt ? ` · ${formatClock(savedAt)}` : ''}
              </p>
            ) : null}

            <p className="hero-note">无需注册 · 照片只在你的设备上处理 · 可导出长图与分享卡片</p>
          </div>

          <div className="hero-collage" aria-label="年度回忆拼贴">
            {COLLAGE.map((item) => (
              <figure key={item.src} className={`collage-card ${item.className}`}>
                <div className="collage-photo">
                  <img src={item.src} alt={item.alt} draggable={false} />
                </div>
                <figcaption>{item.caption}</figcaption>
              </figure>
            ))}
            <div className="collage-note" aria-hidden="true">
              <span className="collage-note-year">2026</span>
              <p>
                把日子收好，
                <br />
                慢慢翻。
              </p>
            </div>
          </div>
        </section>

        <section className="landing-how" aria-label="使用方式">
          <div className="how-item">
            <span className="how-num">01</span>
            <h2>零散地写</h2>
            <p>几句话、几个关键词、几个月份，都算数。</p>
          </div>
          <div className="how-item">
            <span className="how-num">02</span>
            <h2>放几张照片</h2>
            <p>在本机压缩、排序、写上说明，照片不会上传。</p>
          </div>
          <div className="how-item">
            <span className="how-num">03</span>
            <h2>生成，再慢慢改</h2>
            <p>选一种语气，生成后可以逐段修改，带走一张长图或一张分享卡片。</p>
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <span>2026，未完待续</span>
        <button type="button" className="nav-link" onClick={openPrivacy}>
          隐私与数据说明
        </button>
        <span className="landing-footer-note">不收集账号信息 · 照片不上传 · 导出的文件只属于你</span>
      </footer>
    </div>
  );
}
