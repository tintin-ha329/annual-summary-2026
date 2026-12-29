import { useState } from 'react';
import { useAppStore } from '../state/AppStore';
import { useUi } from '../state/UiProvider';
import { formatClock } from '../lib/time';
import { demo, demoEvents } from '../data/demo';
import { receipts } from '../lib/sharing';
import { STEP_LABELS } from '../data/options';
import { Modal } from './Modal';
import { ShareDialog } from './ShareDialog';
import { Story } from './Story';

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

export function Landing() {
  const { state, hasDraft, autosave, clearLocalData, savedAt } = useAppStore();
  const { openPrivacy, confirm, toast } = useUi();
  const [restarting, setRestarting] = useState(false);
  const [showDemo, setShowDemo] = useState(false);
  const [how, setHow] = useState(false);
  const [manage, setManage] = useState(false);

  const start = () => {
    window.location.hash = '#/create';
  };

  const restart = async () => {
    const ok = await confirm({
      title: '重新开始？',
      message:
        '会清空当前保存在本机的草稿、照片，以及已经生成的年度总结。清空也会删除链接管理信息。如需撤销分享，请先在纪念册中撤销链接。',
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
        <nav className="landing-nav-actions" aria-label="首页信息">
          <button type="button" className="nav-link" onClick={() => setHow(true)}>
            使用指南
          </button>
          <button type="button" className="nav-link" onClick={openPrivacy}>
            隐私说明
          </button>
        </nav>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <p className="hero-kicker">
              <span className="hero-kicker-line" aria-hidden="true" />
              一本关于 2026 的小小纪念册
            </p>
            <h1 className="hero-title" aria-label="2026，未完待续">
              <span className="hero-title-year">2026，</span>
              <span className="hero-title-hand">未完待续</span>
            </h1>
            <p className="hero-subtitle">把零碎的日子，整理成属于你的故事。</p>

            <div className="hero-actions">
              <button
                type="button"
                className="btn btn-primary btn-large hero-start"
                onClick={start}
                disabled={restarting}
              >
                {hasDraft ? '继续写 2026' : '开始整理我的 2026'}
              </button>
              <button
                type="button"
                className="btn-text hero-demo"
                onClick={() => setShowDemo(true)}
              >
                看看示例
              </button>
            </div>

            {hasDraft ? (
              <p className="hero-resume">
                <span>
                  上次停在第 {state.step} 步 · {STEP_LABELS[state.step]?.full ?? ''} ·{' '}
                  {autosave ? '草稿保存在本机' : '自动保存已关闭'}
                  {autosave && savedAt ? ` · ${formatClock(savedAt)}` : ''}
                </span>
                <button
                  type="button"
                  className="text-link"
                  onClick={restart}
                  disabled={restarting}
                >
                  重新开始
                </button>
              </p>
            ) : (
              <p className="hero-note">
                无需注册 · 照片只在你的设备上处理 · 可导出长图与分享卡片
              </p>
            )}

            {receipts().length > 0 ? (
              <button
                type="button"
                className="text-link manage-link"
                onClick={() => setManage(true)}
              >
                管理分享链接
              </button>
            ) : null}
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
            <p>选一种语气生成初稿，翻看互动纪念册；退出后可以逐段修改、导出或创建只读链接。</p>
          </div>
        </section>
      </main>

      {manage ? <ShareDialog manage onClose={() => setManage(false)} /> : null}
      {showDemo ? (
        <Story
          sample
          data={demo}
          events={demoEvents}
          onExit={() => setShowDemo(false)}
          topics={{
            total: 42,
            source: '虚构的示例记录',
            topics: [
              { label: '运动', count: 19 },
              { label: '摄影', count: 15 },
              { label: '旅行', count: 11 },
              { label: '阅读', count: 8 },
            ],
          }}
        />
      ) : null}

      <Modal
        open={how}
        onClose={() => setHow(false)}
        title="制作你的年度纪念册"
        footer={
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setHow(false);
              start();
            }}
          >
            {hasDraft ? '继续制作' : '开始记录'}
          </button>
        }
      >
        <ol className="how-list">
          <li>
            <b>01　记录片段</b>
            写下至少 20 字，也可以先整理照片，或从自己的记录文件中提取兴趣。
          </li>
          <li>
            <b>02　选好语气</b>
            添加照片说明，选定写作风格，确认后由 AI 整理初稿。
          </li>
          <li>
            <b>03　翻阅与分享</b>
            左右滑动或用方向键翻页。退出播放后核对、编辑，再创建 7 天有效的只读链接。
          </li>
        </ol>
      </Modal>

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
