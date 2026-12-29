import { useState } from 'react';
import { copyText } from '../lib/clipboard';
import { publish, receipts, revoke, shareUrl, visibleReport } from '../lib/sharing';
import type { Receipt } from '../lib/sharing';
import { useAppStore } from '../state/AppStore';
import { useUi } from '../state/UiProvider';
import { Modal } from './Modal';
import { PublishedReport } from './SharedPage';

export function ShareDialog({ onClose, manage = false }: { onClose: () => void; manage?: boolean }) {
  const { state } = useAppStore();
  const { toast } = useUi();
  const [links, setLinks] = useState(receipts);
  const [photos, setPhotos] = useState(false);
  const [letter, setLetter] = useState(false);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);
  const [error, setError] = useState('');
  const snapshot = !manage && state.report ? visibleReport(state, photos, letter) : null;
  const local = ['localhost', '127.0.0.1', '[::1]', '0.0.0.0'].includes(location.hostname);

  const create = async () => {
    if (!snapshot) return;
    setBusy(true);
    setError('');
    try {
      const { list, saved } = await publish(snapshot);
      setLinks(list);
      setCreated(true);
      if (!saved) setError('浏览器未能保存管理信息。请在关闭前决定是否撤销，链接最长有效 7 天。');
    } catch (e) {
      setError(e instanceof Error && !(e instanceof TypeError) ? e.message : '连接失败，请稍后再试。');
    } finally { setBusy(false); }
  };
  const remove = async (item: Receipt) => {
    setBusy(true);
    setError('');
    try {
      const ok = await revoke(item);
      setLinks(links.filter(link => link.id !== item.id));
      if (item.id === links[0]?.id) setCreated(false);
      toast(ok ? '已撤销链接。' : '链接已失效。');
    } catch { setError('撤销失败，请检查网络后重试。'); }
    finally { setBusy(false); }
  };
  return <Modal open onClose={() => { if (!busy) onClose(); }}
    title={manage ? '管理分享链接' : created ? '只读链接已生成' : '分享我的年报'} size="md"
    footer={<>
      <button className="btn btn-secondary" disabled={busy} onClick={onClose}>{created || manage ? '完成' : '取消'}</button>
      {!created && snapshot && <button className="btn btn-primary" disabled={busy || !snapshot.title}
        onClick={create}>{busy ? '处理中…' : '确认创建链接'}</button>}
    </>}>
    <div className="share-content">
      <p><strong>任何拿到链接的人都可以查看和转发。</strong>链接最长有效 7 天，服务休眠、重启或更新时可能提前失效。后续编辑不会同步。{manage ? '撤销无法收回已保存的副本。' : '请检查正文有没有私人信息。'}</p>
      {manage && !links.length && <p>本机没有可管理的分享链接。</p>}
      {local && <p className="inline-note inline-note--warning">当前是本机地址，链接只能在本机打开。对外分享需在公网域名上创建链接。</p>}
      {error && <p role="alert">{error}</p>}
      {links.length > 0 && <div className="share-list">
        <strong>本机创建的链接</strong>
        {links.map(item => <div key={item.id}>
          <input className="input-text" aria-label="只读链接" readOnly value={shareUrl(item.id)} onFocus={e => e.target.select()} />
          <small>{new Date(item.expires).toLocaleString('zh-CN')} 到期</small>
          <a className="text-link" target="_blank" rel="noreferrer" href={shareUrl(item.id)}>查看</a>
          <button className="text-link" onClick={async () =>
            toast(await copyText(shareUrl(item.id)) ? '已复制只读链接。' : '请选择上方链接手动复制。')}>复制链接</button>
          <button className="btn-text btn-text--danger" disabled={busy} onClick={() => remove(item)}>撤销链接</button>
        </div>)}
      </div>}
      {!created && snapshot && <>
        <p className="field-help">默认发布标题、关键词、开篇、段落和结语，包括在纪念册中隐藏的正文。不会附加原始记录、纪念册手填卡片、朋友圈文案或照片说明。请以访客预览为准。</p>
        {state.photos.length > 0 && <label><input type="checkbox" disabled={busy} checked={photos} onChange={e => setPhotos(e.target.checked)} /> 同时上传并公开预览中的照片（压缩版）</label>}
        {state.report?.futureMessage && <label><input type="checkbox" disabled={busy} checked={letter} onChange={e => setLetter(e.target.checked)} /> 公开给 2027 的寄语</label>}
        {!snapshot.title && <p role="alert">请先补充年报标题。</p>}
        <strong>访客预览</strong>
        <PublishedReport data={snapshot} />
      </>}
    </div>
  </Modal>;
}
