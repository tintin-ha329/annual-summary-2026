import { STEP_LABELS } from '../data/options';
import { useAppStore } from '../state/AppStore';
import type { Step } from '../types';

const STEPS: Step[] = [1, 2, 3, 4, 5];

export function WizardStepper() {
  const { state, goToStep } = useAppStore();
  return (
    <nav className="stepper" aria-label="生成步骤">
      <ol className="stepper-list">
        {STEPS.map((step) => {
          const accessible = step <= state.maxStep;
          const active = step === state.step;
          const done = step < state.step;
          return (
            <li
              key={step}
              className={`stepper-item ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}`}
            >
              <button
                type="button"
                className="stepper-button"
                onClick={() => goToStep(step)}
                disabled={!accessible}
                aria-current={active ? 'step' : undefined}
                aria-label={`第 ${step} 步：${STEP_LABELS[step].full}`}
              >
                <span className="stepper-index">{step}</span>
                <span className="stepper-name">
                  <span className="stepper-name-full">{STEP_LABELS[step].full}</span>
                  <span className="stepper-name-short">{STEP_LABELS[step].short}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
