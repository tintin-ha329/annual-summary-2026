import { useState } from 'react';
import { useAppStore } from '../state/AppStore';
import { useUi } from '../state/UiProvider';
import { formatClock } from '../lib/time';

import { Brand, Icon } from './Icons';
import { demo, demoEvents } from '../data/demo';
import { Story } from './Story';
import { Modal } from './Modal';
import { ShareDialog } from './ShareDialog';
import { receipts } from '../lib/sharing';

const STEP_NAMES: Record<number, string> = {
  1: '写下经历',
  2: '整理照片',
  3: '选择风格',
  4: '生成总结',
  5: '年报分享',
};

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
      message: '会清空当前保存在本机的草稿、照片，以及已经生成的年度总结。清空也会删除链接管理信息。如需撤销分享，请先在年报中撤销链接。',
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
        <Brand />
        <nav>
          <button onClick={() => setHow(true)}><Icon name="help" size={18}/> 使用指南</button>
          <button onClick={openPrivacy}><Icon name="shield" size={18}/> 隐私说明</button>
        </nav>
      </header>
      <main className="hero">
        <div className="hero-copy">
          <p className="hero-kicker">MY YEAR IN REVIEW</p>
          <h1 className="hero-title" aria-label="2026，未完待续">
            <span className="hero-year">2026
              <svg aria-hidden="true" viewBox="0 0 80 80">
                <path d="M13 37 16 9Q18 2 24 8L19 37Q15 44 13 37M33 46 53 17Q63 13 60 24L38 49Q30 54 33 46M47 60 71 52Q79 53 75 61L48 66Q41 65 47 60" />
              </svg>
            </span>
            <span className="hero-hand">未完待续
              <svg aria-hidden="true" viewBox="0 0 370 32" preserveAspectRatio="none">
                <path d="M2 23Q87 -2 270 6Q358 12 368 23Q288 10 164 14Q76 17 8 28Z"/>
                <path d="M215 18Q306 11 340 26L331 27Q315 22 215 18" />
              </svg>
            </span>
          </h1>
          <p className="hero-subtitle">把零碎的日子，翻成你的互动年报。</p>
          <div className="hero-actions">
            <button className="hero-start" onClick={start} disabled={restarting}>
              {hasDraft ? '继续写 2026' : '开始整理我的 2026'}<Icon name="arrow" />
            </button>
            <button className="hero-demo" onClick={() => setShowDemo(true)}>
              <span><Icon name="play" size={15}/></span> 看看示例
            </button>
          </div>
          {hasDraft ? <div className="hero-resume">
            <span>第 {state.step} 步 · {STEP_NAMES[state.step]} · {autosave ? '本机草稿' : '自动保存已关闭'}
              {autosave && savedAt ? ' ' + formatClock(savedAt) : ''}</span>
            <button className="text-link" onClick={restart} disabled={restarting}>重新开始</button>
          </div> : <p className="hero-resume"><Icon name="lock" size={15}/> 无需注册　·　草稿保存在本机</p>}
          {receipts().length > 0 && <button className="text-link manage-link" onClick={() => setManage(true)}>管理分享链接</button>}
        </div>
      </main>
      {manage && <ShareDialog manage onClose={() => setManage(false)} />}
      {showDemo && <Story sample data={demo} events={demoEvents} onExit={() => setShowDemo(false)}
        topics={{ total: 42, source: '虚构的示例记录', topics: [
          { label: '运动', count: 19 }, { label: '摄影', count: 15 }, { label: '旅行', count: 11 }, { label: '阅读', count: 8 },
        ] }} />}
      <Modal open={how} onClose={() => setHow(false)} title="制作你的互动年报" footer={
        <button className="btn btn-primary" onClick={() => { setHow(false); start(); }}>{hasDraft ? '继续制作' : '开始记录'}</button>
      }>
        <ol className="how-list">
          <li><b>01　记录片段</b>写下至少 20 字，也可以先整理照片，或从自己的记录文件中提取兴趣。</li>
          <li><b>02　选好语气</b>添加照片说明，选定写作风格，确认后由 AI 整理初稿。</li>
          <li><b>03　翻阅与分享</b>左右滑动或用方向键翻页。退出播放后核对、编辑，再创建 7 天有效的只读链接。</li>
        </ol>
      </Modal>
    </div>
  );
}
