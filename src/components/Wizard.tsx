import { useEffect, useState } from 'react';
import { Brand } from './Icons';
import { DraftDialog } from './DraftDialog';
import { StepExperience } from './StepExperience';
import { StepGenerate } from './StepGenerate';
import { StepPhotos } from './StepPhotos';
import { StepResult } from './StepResult';
import { StepStyle } from './StepStyle';
import { WizardStepper } from './WizardStepper';
import { formatClock } from '../lib/time';
import { useAppStore } from '../state/AppStore';

export function Wizard() {
  const { state, autosave, saveStatus, savedAt, hasDraft, goToStep } = useAppStore();
  const [draftOpen, setDraftOpen] = useState(false);
  const [play, setPlay] = useState(false);
  const step = state.step;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  useEffect(() => {
    if (state.step === 5 && !state.report) goToStep(4);
  }, [state.step, state.report, goToStep]);

  let draftStatus = '';
  if (saveStatus === 'error') draftStatus = '保存失败';
  else if (!autosave) draftStatus = '自动保存关';
  else if (saveStatus === 'saving') draftStatus = '保存中…';
  else if (hasDraft) draftStatus = savedAt ? `已保存 ${formatClock(savedAt)}` : '已保存';

  return (
    <div className="wizard-shell">
      <header className="wizard-header">
        <a className="brand" href="#/">
          <Brand />
        </a>
        <button
          type="button"
          className={`draft-button ${autosave ? '' : 'is-off'} ${saveStatus === 'error' ? 'is-error' : ''}`}
          onClick={() => setDraftOpen(true)}
          aria-label="打开草稿与隐私设置"
        >
          <span className="draft-button-label">草稿</span>
          {draftStatus ? <span className="draft-button-status">{draftStatus}</span> : null}
        </button>
      </header>

      <div className="wizard-stepper-wrap">
        <WizardStepper />
      </div>

      <main className="wizard-main">
        <div className={`wizard-panel ${step === 5 ? 'wizard-panel--result' : ''}`}>
          {step === 1 ? <StepExperience /> : null}
          {step === 2 ? <StepPhotos /> : null}
          {step === 3 ? <StepStyle /> : null}
          {step === 4 ? <StepGenerate onFirstReport={() => setPlay(true)} /> : null}
          {step === 5 ? <StepResult play={play} setPlay={setPlay} /> : null}
        </div>
      </main>

      <DraftDialog open={draftOpen} onClose={() => setDraftOpen(false)} />
    </div>
  );
}
