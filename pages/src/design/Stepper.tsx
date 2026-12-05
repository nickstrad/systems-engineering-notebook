import { useState } from 'react';
import { Inline } from './Inline';
import type { StepperWidgetBlock } from './types';

export function StepperWidget({ block }: { block: StepperWidgetBlock }) {
  const [index, setIndex] = useState(0);
  const last = block.steps.length - 1;
  const step = block.steps[index];
  const go = (to: number) => setIndex(Math.min(last, Math.max(0, to)));

  return (
    <div
      className="stepper"
      onKeyDown={(event) => {
        if (event.target instanceof HTMLInputElement) return;
        if (event.key === 'ArrowRight') go(index + 1);
        else if (event.key === 'ArrowLeft') go(index - 1);
      }}
    >
      <ol className="stepper-list">
        {block.steps.map((s, i) => (
          <li key={i}>
            <button
              type="button"
              className={i === index ? 'active' : i < index ? 'done' : ''}
              aria-current={i === index ? 'step' : undefined}
              onClick={() => go(i)}
            >
              <span className="stepper-num">{i + 1}</span>
              <span>{s.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="stepper-panel" aria-live="polite">
        <div className="stepper-meta">
          <span>
            Step {index + 1} of {block.steps.length}
          </span>
          {step.actor && <span>{step.actor}</span>}
        </div>
        <h4>{step.title}</h4>
        <p>
          <Inline text={step.body} />
        </p>
        <div className="stepper-controls">
          <button type="button" onClick={() => go(index - 1)} disabled={index === 0}>
            ← Previous
          </button>
          <button type="button" onClick={() => go(index + 1)} disabled={index === last}>
            Next →
          </button>
        </div>
      </div>
    </div>
  );
}
