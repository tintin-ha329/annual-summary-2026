import { useState } from 'react';
import { Modal } from './Modal';
import { formatClock } from '../lib/time';
import { useAppStore } from '../state/AppStore';
import { useUi } from '../state/UiProvider';

export function DraftDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, autosave, saveStatus, savedAt, hasDraft, setAutosave, saveNow, clearLocalData } =
    useAppStore();
  const { openPrivacy, confirm, toast } = useUi();
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);

  let statusText = '还没有需要保存的内容';
  if (hasDraft) {
    if (saveStatus === 'error') statusText = '保存失败：浏览器存储可能已满或不可用';
    else if (saveStatus === 'saving') statusText = '正在保存…';
    else if (savedAt) statusText = `已保存在本机 · ${formatClock(savedAt)}`;
    else statusText = '已保存在本机';
  }

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const ok = await saveNow();
      if (ok) toast(hasDraft ? '草稿已保存到本机。' : '当前没有需要保存的内容。', 'success');
      else toast('保存失败了，请检查浏览器存储是否可用。', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    const ok = await confirm({
      title: '清空全部本地数据？',
      message:
        '会删除保存在这个浏览器里的草稿文字、照片、已生成的总结和自动保存设置。同时删除本机的分享管理凭证，已分享的链接仍有效。如需撤销链接，请先在年报中操作。',
      confirmLabel: '清空全部本地数据',
      cancelLabel: '取消',
      danger: true,
    });
    if (!ok) return;
    setClearing(true);
    try {
      await clearLocalData();
      onClose();
      toast('已清除本机上的草稿、照片和设置。', 'success');
      window.location.hash = '#/';
    } finally {
      setClearing(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="草稿与隐私"
      size="md"
      footer={
        <button type="button" className="btn btn-primary" onClick={onClose}>
          完成
        </button>
      }
    >
      <div className="draft-dialog">
        <p className="draft-status-line" role="status">
          {statusText}
          {hasDraft && state.report ? ' · 包含已生成的年度总结' : ''}
        </p>

        <label className="switch-row">
          <span className="switch-copy">
            <strong>自动保存到本机</strong>
            <small>
              关闭后，刷新或关闭页面会丢失尚未手动保存的新改动。草稿只保存在当前浏览器中。分享链接需要另外创建。
            </small>
          </span>
          <input
            type="checkbox"
            className="switch-input"
            checked={autosave}
            onChange={(event) => setAutosave(event.target.checked)}
          />
          <span className="switch-track" aria-hidden="true">
            <span className="switch-thumb" />
          </span>
        </label>

        {!autosave ? (
          <p className="inline-note inline-note--warning">
            自动保存已关闭。你可以随时点「立即保存」，或打开自动保存继续。
          </p>
        ) : null}

        <p className="modal-text">
          照片草稿存放在浏览器 IndexedDB，文字和生成结果存放在 localStorage。关闭页面不会删除它们，除非你清空全部本地数据。
        </p>

        <div className="draft-actions">
          <button type="button" className="btn btn-secondary btn-small" onClick={handleSave} disabled={saving}>
            {saving ? '正在保存…' : '立即保存'}
          </button>
          <button
            type="button"
            className="btn-text btn-text--danger"
            onClick={handleClear}
            disabled={clearing}
          >
            {clearing ? '正在清除…' : '清空全部本地数据'}
          </button>
        </div>

        <p className="draft-privacy-link">
          <button type="button" className="text-link" onClick={openPrivacy}>
            查看隐私与数据说明
          </button>
          <span>（包括发送给 AI 的内容范围，以及 DeepSeek 的隐私政策）</span>
        </p>
      </div>
    </Modal>
  );
}
