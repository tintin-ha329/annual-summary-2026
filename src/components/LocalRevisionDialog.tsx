import { useId, useRef, useState } from 'react';
import { LIMITS, REVISION_OPTIONS } from '../data/options';
import type { AISectionRaw, SectionRevision } from '../types';
import { Modal } from './Modal';

export function LocalRevisionDialog({
  sectionIndex,
  section,
  disabled = false,
  onClose,
  onSubmit,
}: {
  sectionIndex: number;
  section: AISectionRaw;
  disabled?: boolean;
  onClose: () => void;
  onSubmit: (revision: SectionRevision) => void;
}) {
  const [instruction, setInstruction] = useState('');
  const inputId = useId();
  const customInputRef = useRef<HTMLTextAreaElement>(null);
  const trimmed = instruction.trim();

  return (
    <Modal
      open
      onClose={onClose}
      title={`局部 AI 修改 · 第 ${sectionIndex + 1} 段`}
      size="md"
      footer={
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          取消
        </button>
      }
    >
      <p className="field-help">
        选择一种修改方式。只会发送这一段的小标题、正文（包含你的手动修改）和写作设置；不会发送其他段落、开篇、原始记录或照片。需要对照原始素材时，可关闭本窗，在结果页点「原始素材」。
      </p>

      <div className="local-revision-source">
        <span>将发送的本段</span>
        <strong>{section.heading || '（无小标题）'}</strong>
        <p>{section.body}</p>
      </div>

      <div className="local-revision-options" role="group" aria-label="局部修改方式">
        {REVISION_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            className="local-revision-option"
            disabled={disabled}
            onClick={() => onSubmit({ kind: option.id })}
          >
            <strong>{option.label}</strong>
            <span>{option.description}</span>
          </button>
        ))}
        <button
          type="button"
          className="local-revision-option"
          disabled={disabled}
          onClick={() => customInputRef.current?.focus()}
        >
          <strong>自定义指令</strong>
          <span>写下你自己的修改要求，再按指令执行。</span>
        </button>
      </div>

      <div className="local-revision-custom">
        <label className="field-label" htmlFor={inputId}>
          自定义指令
        </label>
        <textarea
          id={inputId}
          ref={customInputRef}
          className="input-textarea"
          value={instruction}
          maxLength={LIMITS.revisionInstruction}
          rows={2}
          placeholder="例如：把这句改得更口语一点，但不加新的事情。"
          disabled={disabled}
          onChange={(event) => setInstruction(event.target.value)}
        />
        <div className="local-revision-custom-foot">
          <span className="local-revision-custom-count">
            {instruction.length} / {LIMITS.revisionInstruction}
          </span>
          <button
            type="button"
            className="btn btn-primary btn-small"
            disabled={disabled || !trimmed}
            onClick={() => onSubmit({ kind: 'custom', instruction: trimmed })}
          >
            按指令修改
          </button>
        </div>
      </div>
    </Modal>
  );
}
