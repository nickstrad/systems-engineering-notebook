import { tutorialHref } from '../route';
import { tutorials } from './tutorials';
import type { TutorialEntry } from './types';

export function TutorialCard({ tutorial, number }: { tutorial: TutorialEntry; number: number }) {
  return (
    <article className="tutorial-card">
      <div className="entry-index">{String(number).padStart(2, '0')}</div>
      <div className="tutorial-card-main">
        <div className="entry-meta">
          <span>{tutorial.date}</span>
          <span>{tutorial.level}</span>
          <span>{tutorial.system}</span>
          <span>{tutorial.minutes} min read</span>
        </div>
        <h3>
          <a href={tutorialHref(tutorial.slug)}>{tutorial.title}</a>
        </h3>
        <p className="description">{tutorial.summary}</p>
        <ul className="tags" aria-label="Tags">
          {tutorial.tags.map((tag) => (
            <li key={tag}>{tag}</li>
          ))}
        </ul>
      </div>
      <a className="tutorial-open" href={tutorialHref(tutorial.slug)} aria-label={`Open ${tutorial.title}`}>
        →
      </a>
    </article>
  );
}

export function TutorialList({ items }: { items: TutorialEntry[] }) {
  return (
    <div className="tutorial-list">
      {items.map((tutorial, i) => (
        <TutorialCard key={tutorial.slug} tutorial={tutorial} number={i + 1} />
      ))}
    </div>
  );
}

export default function DesignIndex() {
  return (
    <main className="design-page">
      <section className="design-hero">
        <p className="eyebrow">SYSTEMS DESIGN</p>
        <h1>
          How to think about
          <br />
          <em>designing systems.</em>
        </h1>
        <p className="design-hero-copy">
          Worked tutorials that start from requirements and numbers, then evolve a design one decision at a time,
          with diagrams, estimators and the tradeoffs behind each choice.
        </p>
      </section>
      <section className="section-wrap design-list">
        <div className="list-heading">
          <h3>All tutorials</h3>
          <span>{String(tutorials.length).padStart(2, '0')} TUTORIALS</span>
        </div>
        {tutorials.length ? (
          <TutorialList items={tutorials} />
        ) : (
          <p className="empty">No tutorials yet.</p>
        )}
      </section>
    </main>
  );
}
