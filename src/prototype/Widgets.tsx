import { useState } from "react";
import type { ViewProps } from "./Study";
import { EventList } from "./ui";
import type { WidgetDescription, WidgetProgress } from "./widget-fixtures";

type WidgetViewProps = {
  widget: WidgetDescription;
  progress: WidgetProgress;
  update: (patch: WidgetProgress) => void;
};

function WidgetView({ widget, progress, update }: WidgetViewProps) {
  switch (widget.kind) {
    case "timeline": {
      const selected = progress.selectedCase ?? widget.initialCase;
      const scenario = widget.cases[selected] ?? widget.cases[widget.initialCase];
      return <section className="widget" aria-label={widget.title}>
        <h3>{widget.title}</h3>
        <label>{widget.question}<select value={selected} onChange={(event) => update({ selectedCase: Number(event.target.value) })}>
          {widget.cases.map((option, index) => <option key={option.label} value={index}>{option.label}</option>)}
        </select></label>
        <EventList events={[...widget.setup, ...scenario.events]} />
        <p className="widget-result" role="status">{scenario.outcome}</p>
      </section>;
    }
    case "estimator": {
      const workers = progress.workers ?? widget.workers.start;
      const offered = workers * widget.ratePerWorker;
      const accepted = Math.min(offered, widget.destinationLimit);
      return <section className="widget" aria-label={widget.title}>
        <h3>{widget.title}</h3>
        <p>Illustrative inputs</p>
        <label><span>Workers <span aria-hidden="true">· {workers}</span></span>
          <input type="range" min={widget.workers.min} max={widget.workers.max} value={workers}
            onChange={(event) => update({ workers: Number(event.target.value) })} />
        </label>
        <dl className="widget-metrics">
          <div><dt>Offered load</dt><dd>{offered.toLocaleString()} writes/s</dd></div>
          <div><dt>Estimated accepted</dt><dd>{accepted.toLocaleString()} writes/s</dd></div>
        </dl>
        <p className="widget-result" role="status">{offered > widget.destinationLimit
          ? "The destination is the bottleneck. Adding workers increases the excess load."
          : offered === widget.destinationLimit
            ? "The destination is at capacity. It has no spare throughput."
            : "The destination has spare throughput under these assumptions."}</p>
        <p>{widget.ratePerWorker.toLocaleString()} writes/s per worker · destination limit {widget.destinationLimit.toLocaleString()} writes/s.</p>
        <p>{widget.assumption}</p>
      </section>;
    }
    case "prediction":
      return <details className="widget practice" open={progress.open ?? false} onToggle={(event) => {
        if (event.currentTarget.open !== (progress.open ?? false)) update({ open: event.currentTarget.open });
      }}>
        <summary>{widget.title}</summary>
        <EventList events={widget.context} />
        <p><strong>{widget.question}</strong></p>
        <label>Your prediction (optional)<textarea value={progress.prediction ?? ""}
          onChange={(event) => update({ prediction: event.target.value })} rows={2} /></label>
        <details><summary>Reveal a hint</summary><p>{widget.hint}</p></details>
        <details><summary>Reveal reference reasoning</summary><p>{widget.reasoning}</p></details>
        <details><summary>Try a transfer question</summary><p>{widget.transfer.question}</p>
          <details><summary>Reveal transfer reasoning</summary><p>{widget.transfer.reasoning}</p></details>
        </details>
      </details>;
    case "unsupported":
      return <section className="widget" aria-label={widget.title}>
        <h3>{widget.title}</h3>
        <p>Text summary</p><p>{widget.summary}</p>
      </section>;
  }
}

export function WidgetBlock({ widget, id, session, change }: ViewProps & { widget: WidgetDescription; id: string }) {
  return <WidgetView widget={widget} progress={session.widgets[id] ?? {}} update={(patch) => change((current) => ({
    widgets: { ...current.widgets, [id]: { ...current.widgets[id], ...patch } },
  }))} />;
}

export function InteractiveWidget({ widget }: { widget: WidgetDescription }) {
  const [progress, setProgress] = useState<WidgetProgress>({});
  return <WidgetView widget={widget} progress={progress}
    update={(patch) => setProgress((current) => ({ ...current, ...patch }))} />;
}
