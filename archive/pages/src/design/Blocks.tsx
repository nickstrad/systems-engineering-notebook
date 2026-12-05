import type { ReactNode } from 'react';
import { DiagramView } from './Diagram';
import { EstimatorWidget } from './Estimator';
import { Inline, RichText } from './Inline';
import { StepperWidget } from './Stepper';
import type {
  Block,
  CalloutBlock,
  CodeBlock,
  GlossaryBlock,
  OverviewBlock,
  ReferencesBlock,
  SectionBlock,
  TradeoffsBlock,
  WidgetBlock,
} from './types';

const TONE_LABEL: Record<CalloutBlock['tone'], string> = {
  insight: 'Insight',
  pitfall: 'Pitfall',
  interview: 'Interview tip',
};

function Overview({ block }: { block: OverviewBlock }) {
  return (
    <section className="block overview">
      <p className="lede">
        <Inline text={block.lede} />
      </p>
      <div className="overview-grid">
        <div className="overview-prompt">
          <p className="eyebrow">The prompt</p>
          <p>
            <Inline text={block.prompt} />
          </p>
        </div>
        <div className="overview-learn">
          <p className="eyebrow">You will learn</p>
          <ul>
            {block.learn.map((item, i) => (
              <li key={i}>
                <Inline text={item} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Section({ block }: { block: SectionBlock }) {
  return (
    <section className="block prose">
      <h2>{block.heading}</h2>
      <RichText body={block.body} />
    </section>
  );
}

function Code({ block }: { block: CodeBlock }) {
  return (
    <figure className="block code-block">
      <div className="code-lang">{block.language}</div>
      <pre tabIndex={0}>
        <code>{block.code}</code>
      </pre>
      {block.caption && (
        <figcaption>
          <Inline text={block.caption} />
        </figcaption>
      )}
    </figure>
  );
}

function Glossary({ block }: { block: GlossaryBlock }) {
  return (
    <section className="block">
      <h2>{block.heading ?? 'Glossary'}</h2>
      <dl className="glossary">
        {block.terms.map((t) => (
          <div key={t.term} className="glossary-term">
            <dt>{t.term}</dt>
            <dd>
              <Inline text={t.definition} />
            </dd>
            {t.why && (
              <dd className="why">
                <span>Why it matters here</span> <Inline text={t.why} />
              </dd>
            )}
          </div>
        ))}
      </dl>
    </section>
  );
}

function WidgetFrame({ block, eyebrow, children }: { block: WidgetBlock; eyebrow: string; children: ReactNode }) {
  return (
    <section className="block widget">
      <p className="eyebrow">{eyebrow}</p>
      <h3>{block.title}</h3>
      {block.intro && (
        <p className="widget-intro">
          <Inline text={block.intro} />
        </p>
      )}
      {children}
    </section>
  );
}

function Widget({ block }: { block: WidgetBlock }) {
  switch (block.kind) {
    case 'estimator':
      return (
        <WidgetFrame block={block} eyebrow="Try it · estimator">
          <EstimatorWidget block={block} />
        </WidgetFrame>
      );
    case 'stepper':
      return (
        <WidgetFrame block={block} eyebrow="Walk through it">
          <StepperWidget block={block} />
        </WidgetFrame>
      );
    default:
      return <UnknownBlock raw={block} what={`widget kind "${(block as { kind?: unknown }).kind}"`} />;
  }
}

function Callout({ block }: { block: CalloutBlock }) {
  return (
    <aside className={`block callout callout-${block.tone}`}>
      <p className="eyebrow">{block.title ?? TONE_LABEL[block.tone]}</p>
      <p>
        <Inline text={block.body} />
      </p>
    </aside>
  );
}

function Tradeoffs({ block }: { block: TradeoffsBlock }) {
  return (
    <section className="block">
      <h2>{block.heading ?? 'Tradeoffs'}</h2>
      <div className="table-scroll" tabIndex={0} role="group" aria-label="Tradeoffs table">
        <table className="tradeoffs">
          <thead>
            <tr>
              <td />
              {block.options.map((option) => (
                <th key={option} scope="col">
                  {option}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.dimensions.map((dimension) => (
              <tr key={dimension.name}>
                <th scope="row">{dimension.name}</th>
                {block.options.map((option, i) => (
                  <td key={option} data-option={option}>
                    {dimension.values[i] && <Inline text={dimension.values[i]} />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {block.verdict && (
        <p className="verdict">
          <span>Verdict</span> <Inline text={block.verdict} />
        </p>
      )}
    </section>
  );
}

function References({ block }: { block: ReferencesBlock }) {
  return (
    <section className="block">
      <h2>{block.heading ?? 'Go deeper'}</h2>
      <ul className="references">
        {block.items.map((item) => (
          <li key={item.url}>
            <a href={item.url} target="_blank" rel="noreferrer">
              {item.title}
              <span className="outbound" aria-label=" (opens in a new tab)">
                {' '}
                ↗
              </span>
            </a>
            <p>
              <Inline text={item.note} />
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Shown when a block's type/kind is not one we can render: loud, never silent.
function UnknownBlock({ raw, what }: { raw: unknown; what: string }) {
  return (
    <div className="block block-error" role="alert">
      <strong>Cannot render {what}.</strong> This tutorial uses a block this site does not know. The
      validator should have caught it at build time.
      <pre>{JSON.stringify(raw, null, 2).slice(0, 400)}</pre>
    </div>
  );
}

/** One renderer per block type. Adding a type to `Block` without a case here is a TS error. */
export function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case 'overview':
      return <Overview block={block} />;
    case 'section':
      return <Section block={block} />;
    case 'code':
      return <Code block={block} />;
    case 'diagram':
      return (
        <section className="block">
          <DiagramView block={block} />
        </section>
      );
    case 'glossary':
      return <Glossary block={block} />;
    case 'widget':
      return <Widget block={block} />;
    case 'callout':
      return <Callout block={block} />;
    case 'tradeoffs':
      return <Tradeoffs block={block} />;
    case 'references':
      return <References block={block} />;
    default: {
      const unknown: never = block;
      return <UnknownBlock raw={unknown} what={`block type "${(unknown as { type?: unknown }).type}"`} />;
    }
  }
}
