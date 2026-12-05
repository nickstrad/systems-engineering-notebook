import { useMemo, useState } from 'react';
import { parseFormula } from '../../shared/formula.mjs';
import { Inline } from './Inline';
import type { EstimatorFormat, EstimatorInput, EstimatorWidgetBlock } from './types';

const SLIDER_STEPS = 1000;
const SUFFIXES = ['', 'K', 'M', 'B', 'T'];
const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/** Three significant digits, no trailing zeros, never exponent notation for normal sizes. */
function sig3(n: number): string {
  return String(Number(n.toPrecision(3)));
}

// Scale `n` down by 1000s through `units`, e.g. 1234567 -> "1.23M".
function scaled(n: number, units: string[], joiner = ''): string {
  let value = Math.abs(n);
  let i = 0;
  while (value >= 999.5 && i < units.length - 1) {
    value /= 1000;
    i++;
  }
  return `${n < 0 ? '-' : ''}${sig3(value)}${joiner}${units[i]}`;
}

export function formatValue(n: number, format: EstimatorFormat = 'number'): string {
  if (Number.isNaN(n)) return '—';
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '-∞';
  switch (format) {
    case 'bytes':
      return scaled(n, BYTE_UNITS, ' ');
    case 'rate':
      return `${scaled(n, SUFFIXES)}/s`;
    case 'percent':
      return `${sig3(n * 100)}%`;
    case 'number':
      return scaled(n, SUFFIXES);
  }
}

// Log sliders move through [0, SLIDER_STEPS] and map exponentially onto [min, max].
const toPosition = (input: EstimatorInput, value: number) =>
  input.scale === 'log'
    ? (Math.log(value / input.min) / Math.log(input.max / input.min)) * SLIDER_STEPS
    : value;

function fromPosition(input: EstimatorInput, position: number): number {
  if (input.scale !== 'log') return position;
  const raw = input.min * (input.max / input.min) ** (position / SLIDER_STEPS);
  const snapped = Math.round(Number(raw.toPrecision(3)) / input.step) * input.step;
  return Math.min(input.max, Math.max(input.min, snapped));
}

export function EstimatorWidget({ block }: { block: EstimatorWidgetBlock }) {
  const [values, setValues] = useState<Record<string, number>>(() =>
    Object.fromEntries(block.inputs.map((input) => [input.id, input.default])),
  );
  // Parse once per block; outputs are evaluated in order so they may use earlier outputs.
  const parsed = useMemo(
    () => block.outputs.map((output) => ({ output, formula: parseFormula(output.formula) })),
    [block.outputs],
  );
  const env: Record<string, number> = { ...values };
  const results = parsed.map(({ output, formula }) => {
    const value = formula.ok ? formula.evaluate(env) : NaN;
    env[output.id] = value;
    return { output, value, error: formula.ok ? undefined : formula.error };
  });

  return (
    <div className="estimator">
      <div className="estimator-inputs">
        {block.inputs.map((input) => {
          const isLog = input.scale === 'log';
          const value = values[input.id];
          const shown = `${formatValue(value)}${input.unit ? ` ${input.unit}` : ''}`;
          return (
            <label key={input.id} className="estimator-input">
              <span className="estimator-label">
                <span>{input.label}</span>
                <output>{shown}</output>
              </span>
              <input
                type="range"
                min={isLog ? 0 : input.min}
                max={isLog ? SLIDER_STEPS : input.max}
                step={isLog ? 1 : input.step}
                value={isLog ? toPosition(input, value) : value}
                aria-valuetext={shown}
                onChange={(event) =>
                  setValues({
                    ...values,
                    [input.id]: fromPosition(input, Number(event.target.value)),
                  })
                }
              />
              <span className="estimator-range">
                <span>{formatValue(input.min)}</span>
                <span>{formatValue(input.max)}</span>
              </span>
            </label>
          );
        })}
      </div>
      <dl className="estimator-outputs" aria-live="polite">
        {results.map(({ output, value, error }) => (
          <div key={output.id} className="estimator-output">
            <dt>{output.label}</dt>
            <dd>
              {error ? (
                <span className="estimator-error">formula error: {error}</span>
              ) : (
                <>
                  <b>{formatValue(value, output.format)}</b>
                  {output.unit && <span className="unit"> {output.unit}</span>}
                </>
              )}
            </dd>
            {output.note && (
              <dd className="note">
                <Inline text={output.note} />
              </dd>
            )}
          </div>
        ))}
      </dl>
    </div>
  );
}
