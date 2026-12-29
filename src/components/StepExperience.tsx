import { useMemo, useState } from 'react';
import { AutoGrowTextarea } from './AutoGrowTextarea';
import {
  FREE_TEXT_PLACEHOLDER,
  GUIDED_QUESTIONS,
  LIMITS,
  MONTHS,
} from '../data/options';
import { useAppStore } from '../state/AppStore';
import { buildAIInput, countFactChars } from '../lib/ai';
import { InterestImport } from './InterestImport';

type Mode = 'free' | 'guided';

export function StepExperience() {
  const {
    state,
    updateFreeText,
    updateGuided,
    addEvent,
    updateEvent,
    removeEvent,
    nextStep,
  } = useAppStore();

  const initialMode = useMemo<Mode>(() => {
    const hasFree = state.freeText.trim().length > 0;
    const hasGuided = Object.values(state.guided).some((value) => value.trim().length > 0);
    return !hasFree && hasGuided ? 'guided' : 'free';
  }, []);
  const [mode, setMode] = useState<Mode>(initialMode);

  const filledGuided = GUIDED_QUESTIONS.filter((question) =>
    (state.guided[question.id] ?? '').trim(),
  ).length;
  const validEvents = state.events.filter((event) => event.description.trim()).length;
  const chars = countFactChars(buildAIInput(state).input);

  return (
    <section className="step step--experience" aria-labelledby="step-experience-title">
      <header className="step-head">
        <p className="step-eyebrow">01 · 写下经历</p>
        <h1 id="step-experience-title" className="step-title">
          把 2026 的片段，先写下来
        </h1>
        <p className="step-lead">
          想到什么就写什么。自由记录、问答、事件和照片说明、时间、地点都算素材，空白和关联标签不计入。
        </p>
        <div className="material-count">
          <span role="status">
            <strong>有效素材 {chars} 字</strong>
            {chars < LIMITS.minChars ? `生成至少要 20 字，还差 ${LIMITS.minChars - chars} 字` :
              chars > LIMITS.maxChars ? `请精简 ${chars - LIMITS.maxChars} 字` : '已达到生成要求'}
          </span>
          <button className="text-link" onClick={nextStep}>先整理照片 →</button>
          <p>示例　六月，我第一次独自坐火车去南京，在梧桐树下走了一下午。</p>
        </div>
      </header>

      <div className="mode-switch" role="tablist" aria-label="记录方式">
        <button
          type="button"
          role="tab"
          id="mode-tab-free"
          aria-selected={mode === 'free'}
          aria-controls="mode-panel-free"
          className={`mode-tab ${mode === 'free' ? 'is-active' : ''}`}
          onClick={() => setMode('free')}
        >
          自由记录
          <span className="mode-tab-note">一整段地写</span>
        </button>
        <button
          type="button"
          role="tab"
          id="mode-tab-guided"
          aria-selected={mode === 'guided'}
          aria-controls="mode-panel-guided"
          className={`mode-tab ${mode === 'guided' ? 'is-active' : ''}`}
          onClick={() => setMode('guided')}
        >
          引导式记录
          <span className="mode-tab-note">
            {filledGuided > 0 ? `已填 ${filledGuided} / ${GUIDED_QUESTIONS.length}` : '按问题慢慢想'}
          </span>
        </button>
      </div>

      <p className="mode-hint">切换时会保留两种记录。{mode === 'free' && <InterestImport />}</p>

      {mode === 'free' ? (
        <div
          className="mode-panel"
          id="mode-panel-free"
          role="tabpanel"
          aria-labelledby="mode-tab-free"
        >
          <label className="field-label" htmlFor="free-text">
            自由记录
            <span className="field-optional">选填</span>
          </label>
          <textarea
            id="free-text"
            className="input-textarea input-textarea--large"
            value={state.freeText}
            maxLength={LIMITS.freeText}
            placeholder={FREE_TEXT_PLACEHOLDER}
            onChange={(event) => updateFreeText(event.target.value)}
          />
          <div className="field-meta">
            <span>零散的词、句子、某个具体的下午，都可以。</span>
            <span className="char-count">
              {state.freeText.length} / {LIMITS.freeText}
            </span>
          </div>
        </div>
      ) : (
        <div
          className="mode-panel"
          id="mode-panel-guided"
          role="tabpanel"
          aria-labelledby="mode-tab-guided"
        >
          <p className="mode-panel-lead">
            所有问题都是选填，可以只回答其中一个。没想好的问题，留白就好。
          </p>
          <div className="guided-list">
            {GUIDED_QUESTIONS.map((question, index) => (
              <div className="guided-item" key={question.id}>
                <label className="guided-label" htmlFor={question.id}>
                  <span className="guided-index">{String(index + 1).padStart(2, '0')}</span>
                  <span>
                    {question.question}
                    <span className="field-optional">选填</span>
                  </span>
                </label>
                <AutoGrowTextarea
                  id={question.id}
                  className="input-textarea input-textarea--guided"
                  value={state.guided[question.id] ?? ''}
                  maxLength={LIMITS.guidedAnswer}
                  placeholder={question.placeholder}
                  onChange={(event) => updateGuided(question.id, event.target.value)}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <section className="events-block" aria-labelledby="events-title">
        <div className="events-head">
          <div>
            <h2 id="events-title" className="subheading">
              年度事件
              <span className="field-optional">选填</span>
            </h2>
            <p className="field-help">
              给记得的事标上月份，之后整理时更容易按时间展开。{validEvents > 0 ? `已记录 ${validEvents} 条。` : ''}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={addEvent}
            disabled={state.events.length >= LIMITS.maxEvents}
          >
            ＋ 添加事件
          </button>
        </div>

        {state.events.length === 0 ? (
          <p className="empty-inline">
            还没有添加事件。想到某个月发生的事，可以点「添加事件」记下来。
          </p>
        ) : (
          <div className="event-list">
            {state.events.map((event, index) => (
              <div className="event-row" key={event.id}>
                <label className="sr-only" htmlFor={`event-month-${event.id}`}>
                  第 {index + 1} 条事件的月份
                </label>
                <select
                  id={`event-month-${event.id}`}
                  className="input-select event-month"
                  value={event.month ?? ''}
                  onChange={(e) =>
                    updateEvent(event.id, {
                      month: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                >
                  <option value="">不标月份</option>
                  {MONTHS.map((month) => (
                    <option key={month.value} value={month.value}>
                      {month.label}
                    </option>
                  ))}
                </select>
                <label className="sr-only" htmlFor={`event-desc-${event.id}`}>
                  第 {index + 1} 条事件的内容
                </label>
                <input
                  id={`event-desc-${event.id}`}
                  type="text"
                  className="input-text event-desc"
                  value={event.description}
                  maxLength={LIMITS.eventDescription}
                  placeholder="例如：第一次一个人去旅行"
                  onChange={(e) => updateEvent(event.id, { description: e.target.value })}
                />
                <button
                  type="button"
                  className="btn-text btn-text--small"
                  onClick={() => removeEvent(event.id)}
                  aria-label={`删除第 ${index + 1} 条事件`}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        )}
        {state.events.length >= LIMITS.maxEvents ? (
          <p className="inline-note">最多可以记录 {LIMITS.maxEvents} 条事件。</p>
        ) : null}
      </section>

      <div className="step-actions">
        <a className="btn btn-secondary" href="#/">
          返回封面
        </a>
        <button type="button" className="btn btn-primary" onClick={nextStep}>
          下一步：整理照片
        </button>
      </div>
    </section>
  );
}
