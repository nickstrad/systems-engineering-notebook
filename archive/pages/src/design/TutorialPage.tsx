import { BlockView } from './Blocks';
import { findTutorial } from './tutorials';

export default function TutorialPage({ slug }: { slug: string }) {
  const tutorial = findTutorial(slug);
  if (!tutorial)
    return (
      <main className="design-page">
        <section className="section-wrap not-found">
          <p className="eyebrow">NOT FOUND</p>
          <h1>No such tutorial.</h1>
          <p>
            There is no systems-design tutorial called <code>{slug}</code>.
          </p>
          <a className="back-link" href="#/design">
            ← All tutorials
          </a>
        </section>
      </main>
    );
  return (
    <main className="design-page">
      <article className="tutorial">
        <header className="tutorial-header">
          <a className="back-link" href="#/design">
            ← All tutorials
          </a>
          <p className="eyebrow">
            SYSTEMS DESIGN <span>{tutorial.system}</span>
          </p>
          <h1>{tutorial.title}</h1>
          <p className="tutorial-summary">{tutorial.summary}</p>
          <div className="entry-meta">
            <span>{tutorial.date}</span>
            <span>{tutorial.level}</span>
            <span>{tutorial.minutes} min read</span>
          </div>
          <ul className="tags" aria-label="Tags">
            {tutorial.tags.map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
        </header>
        <div className="tutorial-body">
          {tutorial.blocks.map((block, i) => (
            <BlockView key={i} block={block} />
          ))}
        </div>
      </article>
    </main>
  );
}
