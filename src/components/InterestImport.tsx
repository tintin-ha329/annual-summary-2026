import { useState } from 'react';
import { analyzeRecords, describeInterests } from '../lib/interests';
import { LIMITS } from '../data/options';
import { useAppStore } from '../state/AppStore';
import { Modal } from './Modal';

export function InterestImport() {
  const { state, updateFreeText } = useAppStore();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<ReturnType<typeof analyzeRecords> | null>(null);
  const [summary, setSummary] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const combined = [state.freeText, summary.trim()].filter(Boolean).join('\n');
  const readFile = async (file: File) => {
    setError('');
    setResult(null);
    setSummary('');
    setBusy(true);
    try {
      if (!/\.(txt|csv|json)$/i.test(file.name) || file.size > 2 * 1024 * 1024) {
        throw Error('请选用 2 MB 以内的 TXT、CSV 或 JSON 文件。');
      }
      const data = analyzeRecords(await file.text(), /\.json$/i.test(file.name));
      if (!data.topics.length) throw Error('没有识别出常见主题。可以选用带有分类标签或描述的记录。');
      setResult(data);
      setSummary(describeInterests(data));
    } catch (e) {
      setError(e instanceof SyntaxError ? 'JSON 格式有误。请使用 UTF-8 编码的数组。' :
        e instanceof Error ? e.message : '读取失败，请换一个文件。');
    } finally {
      setBusy(false);
    }
  };
  const close = () => {
    setOpen(false);
    setResult(null);
    setError('');
    setSummary('');
  };
  return <>
    <button type="button" className="text-link" onClick={() => setOpen(true)}>从文件整理兴趣</button>
    <Modal open={open} title="看看这一年常提到什么" onClose={close}
      footer={<>
        <button className="btn btn-secondary" onClick={close}>取消</button>
        <button className="btn btn-primary" disabled={!result || !summary.trim() || combined.length > LIMITS.freeText}
          onClick={() => { updateFreeText(combined); close(); }}>加入自由记录</button>
      </>}>
      <div className="import-panel">
        <p>请选择你自己的 2026 年书影音记录、运动日志或日记。仅在本机匹配关键词，文件不会上传，也不会读取其他应用。</p>
        <p className="field-help">UTF-8，最大 2 MB。TXT / CSV 每个非空行算一条（请去掉表头），JSON 数组每项算一条。请先筛选年份。</p>
        <input type="file" aria-label="选择兴趣记录文件" accept=".txt,.csv,.json" disabled={busy}
          onChange={event => {
            const file = event.target.files?.[0];
            if (file) void readFile(file);
            event.target.value = '';
          }} />
        {error && <p role="alert">{error}</p>}
        {result && <>
          <strong>共 {result.total} 条记录 · 最多显示 6 个主题</strong>
          {result.topics.map(t => <div className="topic-row" key={t.label}>
            {t.label}<meter value={t.count} min="0" max={result.total} />{t.count} 条
          </div>)}
          <p>一条记录可命中多个主题。提及次数不能代表实际活动次数，否定句也会命中。请修改下方摘要，删掉不符合你的内容。</p>
          <textarea className="input-textarea" aria-label="兴趣摘要" value={summary} onChange={e => setSummary(e.target.value)} />
          {combined.length > LIMITS.freeText && <p role="alert">自由记录还需精简 {combined.length - LIMITS.freeText} 个字符。</p>}
          <p className="field-help">只有你确认加入的文字会进入草稿，生成时随自由记录发给 DeepSeek。</p>
        </>}
      </div>
    </Modal>
  </>;
}
