import {
  LENGTH_OPTIONS,
  STRUCTURE_OPTIONS,
  TEMPLATE_OPTIONS,
  TONE_OPTIONS,
} from '../data/options';
import type { ArticleLength, Structure, TemplateId, Tone } from '../types';
import { useAppStore } from '../state/AppStore';

function Preview({ template }: { template: TemplateId }) {
  return (
    <span className={`template-preview template-preview--${template}`} aria-hidden="true">
      <span className="template-preview-photo" />
      <span className="template-preview-line template-preview-line--title" />
      <span className="template-preview-line" />
      <span className="template-preview-line template-preview-line--short" />
    </span>
  );
}

export function StepStyle() {
  const { state, updateStyle, previousStep, nextStep } = useAppStore();
  const { style } = state;

  return (
    <section className="step step--style" aria-labelledby="step-style-title">
      <header className="step-head">
        <p className="step-eyebrow">03 · 选择风格</p>
        <h1 id="step-style-title" className="step-title">
          用哪一种语气，讲这一年？
        </h1>
        <p className="step-lead">
          语气、结构和篇幅会影响 AI 写作。视觉模板用于编辑器和图片导出，可随时切换。互动年报和只读链接使用独立的插画版式。
        </p>
      </header>

      <fieldset className="option-group">
        <legend className="option-group-title">
          文字风格
          <span className="option-group-note">决定文章的语气</span>
        </legend>
        <div className="option-grid option-grid--five">
          {TONE_OPTIONS.map((option) => (
            <label
              key={option.id}
              className={`option-card ${style.tone === option.id ? 'is-selected' : ''}`}
            >
              <input
                type="radio"
                name="tone"
                value={option.id}
                checked={style.tone === option.id}
                onChange={() => updateStyle({ tone: option.id as Tone })}
              />
              <span className="option-title">{option.label}</span>
              <span className="option-desc">{option.description}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="option-group">
        <legend className="option-group-title">
          叙事结构
          <span className="option-group-note">决定文章怎么展开</span>
        </legend>
        <div className="option-grid option-grid--four">
          {STRUCTURE_OPTIONS.map((option) => (
            <label
              key={option.id}
              className={`option-card ${style.structure === option.id ? 'is-selected' : ''}`}
            >
              <input
                type="radio"
                name="structure"
                value={option.id}
                checked={style.structure === option.id}
                onChange={() => updateStyle({ structure: option.id as Structure })}
              />
              <span className="option-title">{option.label}</span>
              <span className="option-desc">{option.description}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="option-group">
        <legend className="option-group-title">
          文章篇幅
          <span className="option-group-note">素材少时，AI 会写得更短</span>
        </legend>
        <div className="option-grid option-grid--three">
          {LENGTH_OPTIONS.map((option) => (
            <label
              key={option.id}
              className={`option-card ${style.length === option.id ? 'is-selected' : ''}`}
            >
              <input
                type="radio"
                name="length"
                value={option.id}
                checked={style.length === option.id}
                onChange={() => updateStyle({ length: option.id as ArticleLength })}
              />
              <span className="option-title">{option.label}</span>
              <span className="option-desc">{option.description}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="option-group">
        <legend className="option-group-title">
          视觉模板
          <span className="option-group-note">只改变字体、配色与图片排版</span>
        </legend>
        <div className="option-grid option-grid--three option-grid--templates">
          {TEMPLATE_OPTIONS.map((option) => (
            <label
              key={option.id}
              className={`option-card option-card--template ${
                style.template === option.id ? 'is-selected' : ''
              }`}
            >
              <input
                type="radio"
                name="template"
                value={option.id}
                checked={style.template === option.id}
                onChange={() => updateStyle({ template: option.id as TemplateId })}
              />
              <Preview template={option.id as TemplateId} />
              <span className="option-title">{option.label}</span>
              <span className="option-desc">{option.description}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="step-actions">
        <button type="button" className="btn btn-secondary" onClick={previousStep}>
          上一步
        </button>
        <button type="button" className="btn btn-primary" onClick={nextStep}>
          下一步：生成总结
        </button>
      </div>
    </section>
  );
}
