import { useState } from 'react';
import { reportToPlainText } from '../lib/reportText';
import { useAppStore } from '../state/AppStore';
import type { AISectionRaw, Report } from '../types';
import { Modal } from './Modal';

export type Proposal = { kind: 'full'; next: Report } | { kind: 'section'; index: number; next: AISectionRaw };

export function RevisionDialog({ proposal, onClose }: { proposal: Proposal; onClose: () => void }) {
  const { state, replaceReport } = useAppStore();
  const [keepTitle, setKeepTitle] = useState(true);
  const current = state.report;
  if (!current) return null;
  const full = proposal.kind === 'full';
  const next = full
    ? { ...proposal.next, title: keepTitle ? current.title : proposal.next.title }
    : { ...current, sections: current.sections.map((section, index) =>
        index === proposal.index ? { ...section, ...proposal.next } : section) };
  const show = (report: Report) => {
    if (!full) {
      const section = report.sections[proposal.index];
      return section.heading + '\n\n' + section.body;
    }
    return reportToPlainText(report) + '\n\n朋友圈文案\n' + report.moments;
  };
  return (
    <Modal open onClose={onClose} title={full ? '对比两版年报' : '对比第 ' + (proposal.index + 1) + ' 段'} size="lg"
      footer={<>
        <button className="btn btn-secondary" onClick={onClose}>保留原稿</button>
        <button className="btn btn-primary" onClick={() => {
          replaceReport(next, full ? null : proposal.index);
          onClose();
        }}>{full ? '替换整篇' : '替换这一段'}</button>
      </>}>
      <p className="field-help">请核对人物、时间和经历。{full ? '整篇替换也会更新配图位置和朋友圈文案。' : '其余文字和配图保持不变。'}刷新前可以撤销最近一次替换。</p>
      {full && <label className="keep-title">
        <input type="checkbox" checked={keepTitle} onChange={e => setKeepTitle(e.target.checked)} />
        保留当前标题（新标题为「{proposal.next.title}」）
      </label>}
      <div className="revision-grid">
        {[current, next].map((version, i) => <article key={i}>
          <strong>{i === 0 ? '当前版本' : '替换后'}</strong>
          <p>{show(version)}</p>
          {full && version.sections.map((section, j) => section.photoIds.length > 0 &&
            <div className="revision-photos" key={section.id}>第 {j + 1} 段
              {section.photoIds.map(id => <img key={id} src={state.photos.find(p => p.id === id)?.url} alt="配图" />)}
            </div>)}
        </article>)}
      </div>
    </Modal>
  );
}
