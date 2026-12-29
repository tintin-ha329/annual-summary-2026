import { Modal } from './Modal';

export function LetterRevisionDialog({
  current,
  next,
  onClose,
  onApply,
}: {
  current: string;
  next: string;
  onClose: () => void;
  onApply: () => void;
}) {
  return (
    <Modal
      open
      onClose={onClose}
      title="对比润色前后"
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            保留原稿
          </button>
          <button type="button" className="btn btn-primary" onClick={onApply}>
            应用润色后的信
          </button>
        </>
      }
    >
      <p className="field-help">
        只改写语言表达，不新增事实、人物、承诺或日期。应用后仍然可以继续编辑；如果不想保留，请选择「保留原稿」。
      </p>
      <div className="revision-grid">
        <article>
          <strong>当前版本</strong>
          <p>{current}</p>
        </article>
        <article>
          <strong>润色后</strong>
          <p>{next}</p>
        </article>
      </div>
    </Modal>
  );
}
