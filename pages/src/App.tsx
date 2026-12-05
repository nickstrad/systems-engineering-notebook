import { useEffect, useMemo, useState } from 'react';
import books from '../../reading/books.json';
import blogs from '../../reading/blogs.json';
import papers from '../../reading/papers.json';
import archive from '../../reading/archive.json';
import queues from '../../reading/queues.json';

type Item = {
  id: string;
  title: string;
  kind: string;
  status: string;
  score?: number;
  ratings?: unknown;
  previousScore?: number;
  source?: string;
  author?: string;
  summary?: string;
  reason?: string;
  minutes?: string;
  completedOn?: string;
  confirmedOn?: string;
  details?: string;
  decision?: string;
  evidence?: string;
  ai?: string;
  focus?: string;
};
const items: Item[] = [...books, ...blogs, ...papers, ...archive] as Item[];
const byId = new Map(items.map((item) => [item.id, item]));
const sections = [
  'All',
  'Books',
  'Blogs & docs',
  'Papers',
  'Completed',
  'Deferred',
  'Potential',
  'Archive',
] as const;
type Section = (typeof sections)[number];

function Entry({ item, number }: { item: Item; number?: number }) {
  const description = item.summary || item.reason || item.focus || item.details;
  return (
    <article className="entry">
      <div className="entry-index">
        {number ? String(number).padStart(2, '0') : '↗'}
      </div>
      <div className="entry-main">
        <div className="entry-meta">
          <span>{item.kind}</span>
          <span>{item.status}</span>
          {item.minutes && <span>{item.minutes}</span>}
          {item.completedOn && <span>Finished {item.completedOn}</span>}
          {item.confirmedOn && <span>Confirmed {item.confirmedOn}</span>}
        </div>
        <h3>
          {item.source ? (
            <a href={item.source} target="_blank" rel="noreferrer">
              {item.title}
              <span className="outbound" aria-label=" (opens in a new tab)">
                {' '}
                ↗
              </span>
            </a>
          ) : (
            item.title
          )}
        </h3>
        {item.author && <p className="author">{item.author}</p>}
        {description && <p className="description">{description}</p>}
        {item.reason && item.reason !== description && (
          <p className="description">
            <strong>Reason:</strong> {item.reason}
          </p>
        )}
        {item.details && item.details !== description && (
          <p className="description">{item.details}</p>
        )}
        {item.focus && item.focus !== description && (
          <p className="description">
            <strong>Focus:</strong> {item.focus}
          </p>
        )}
        {(item.decision ||
          item.evidence ||
          item.ai ||
          item.ratings ||
          item.previousScore !== undefined) && (
          <details>
            <summary>
              Reading notes <span>+</span>
            </summary>
            <div className="notes">
              {item.decision && (
                <p>
                  <strong>Decision</strong> {item.decision}
                </p>
              )}
              {item.ai && (
                <p>
                  <strong>AI could help</strong> {item.ai}
                </p>
              )}
              {item.evidence && (
                <p>
                  <strong>Evidence</strong> {item.evidence}
                </p>
              )}
              {item.ratings != null && (
                <p>
                  <strong>Ratings</strong>{' '}
                  {Array.isArray(item.ratings)
                    ? item.ratings.join(' / ')
                    : typeof item.ratings === 'object'
                      ? Object.entries(item.ratings)
                          .map(([key, value]) => `${key}: ${value}`)
                          .join(' · ')
                      : String(item.ratings)}
                </p>
              )}
              {item.previousScore !== undefined && (
                <p>
                  <strong>Previous score</strong> {item.previousScore}
                </p>
              )}
            </div>
          </details>
        )}
      </div>
      <div className="score">
        {item.score !== undefined ? (
          <>
            <b>{item.score}</b>
            <span> / 100</span>
          </>
        ) : (
          <span>unscored</span>
        )}
      </div>
    </article>
  );
}
function List({ ids }: { ids: string[] }) {
  return (
    <div className="entries">
      {ids.map((id, i) => {
        const item = byId.get(id);
        return item && <Entry key={id} item={item} number={i + 1} />;
      })}
    </div>
  );
}
export default function App() {
  const [section, setSection] = useState<Section>(
    location.hash === '#potential' ? 'Potential' : 'All',
  );
  useEffect(() => {
    const followHash = () => {
      if (location.hash === '#potential') {
        setSection('Potential');
        document.getElementById('catalog')?.scrollIntoView();
      }
    };
    followHash();
    window.addEventListener('hashchange', followHash);
    return () => window.removeEventListener('hashchange', followHash);
  }, []);
  const [query, setQuery] = useState('');
  const current = items.filter((item) => item.status === 'reading');
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesSection =
        section === 'All' ||
        (section === 'Books' && item.kind === 'book') ||
        (section === 'Blogs & docs' &&
          ['blog', 'doc', 'chapter'].includes(item.kind)) ||
        (section === 'Papers' && item.kind === 'paper') ||
        (section === 'Completed' && item.status === 'completed') ||
        (section === 'Deferred' && item.status === 'deferred') ||
        (section === 'Potential' && item.status === 'potential') ||
        (section === 'Archive' && item.status === 'archived');
      return (
        matchesSection &&
        (!q ||
          Object.values(item).some(
            (value) =>
              typeof value === 'string' && value.toLowerCase().includes(q),
          ))
      );
    });
  }, [section, query]);
  return (
    <>
      <header className="topbar">
        <a href="#top" className="brand">
          <span className="brand-mark">
            S<span> / </span>E
          </span>
          <span>
            Systems engineering
            <br />
            notebook
          </span>
        </a>
        <nav>
          <a href="#queue">The queue</a>
          <a href="#catalog">Browse</a>
          <a
            href="https://github.com/nickstrad/systems-engineering-notebook"
            className="repo-link"
          >
            Repository ↗
          </a>
        </nav>
      </header>
      <main id="top">
        <section className="hero">
          <div className="hero-kicker">
            <span>FIELD NOTES &amp; READING</span>
          </div>
          <div className="hero-grid">
            <div>
              <p className="eyebrow">A personal reading record</p>
              <h1>
                The reading
                <br />
                <em>room.</em>
              </h1>
            </div>
            <div className="hero-copy">
              <span className="asterisk">✳</span>
              <p>
                Ideas for building and understanding distributed systems, one
                considered read at a time.
              </p>
              <a href="#queue">
                Explore the reading list <span>↓</span>
              </a>
            </div>
          </div>
          <div className="hero-footer">
            <span>JUDGMENT / MECHANISMS / VERIFICATION</span>
            <span>SCROLL TO EXPLORE ↓</span>
          </div>
        </section>
        <section className="current section-wrap">
          <div className="section-heading">
            <div>
              <p className="eyebrow">ON THE DESK</p>
              <h2>
                Currently reading<span className="period">.</span>
              </h2>
            </div>
            <p>Where the attention is now.</p>
          </div>
          {current.length ? (
            <div className="entries">
              {current.map((item) => (
                <Entry key={item.id} item={item} />
              ))}
            </div>
          ) : (
            <p className="empty">Nothing marked as currently reading.</p>
          )}
        </section>
        <section id="queue" className="queue-section">
          <div className="section-wrap">
            <div className="section-heading">
              <div>
                <p className="eyebrow">WHAT'S NEXT</p>
                <h2>
                  The queue<span className="period">.</span>
                </h2>
              </div>
              <p>Ranked by learning value.</p>
            </div>
            <div className="queue-grid">
              <div>
                <div className="list-heading">
                  <h3>Long reads</h3>
                  <span>
                    {String(queues.long.length).padStart(2, '0')} ITEMS
                  </span>
                </div>
                <List ids={queues.long} />
              </div>
              <div>
                <div className="list-heading">
                  <h3>Short reads</h3>
                  <span>
                    {String(queues.short.length).padStart(2, '0')} ITEMS
                  </span>
                </div>
                <List ids={queues.short} />
              </div>
            </div>
          </div>
        </section>
        <section id="catalog" className="section-wrap catalog">
          <div className="section-heading">
            <div>
              <p className="eyebrow">THE COLLECTION</p>
              <h2>
                Browse the shelves<span className="period">.</span>
              </h2>
            </div>
            <p>A working catalog of things read, considered, and set aside.</p>
          </div>
          <div className="catalog-controls">
            <div className="filters" aria-label="Filter reading collection">
              {sections.map((s) => (
                <button
                  key={s}
                  className={section === s ? 'active' : ''}
                  aria-pressed={section === s}
                  onClick={() => setSection(s)}
                >
                  {s}
                </button>
              ))}
            </div>
            <label className="search">
              <span>⌕</span>
              <span className="sr-only">Search the collection</span>
              <input
                type="search"
                placeholder="Search the collection"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
          </div>
          <div className="result-count">
            {filtered.length} {filtered.length === 1 ? 'ENTRY' : 'ENTRIES'}{' '}
            <span>— {section.toUpperCase()}</span>
          </div>
          <div className="entries">
            {filtered.map((item) => (
              <Entry key={item.id} item={item} />
            ))}
          </div>
          {filtered.length === 0 && (
            <p className="empty">
              No entries match this search. Try a different term or filter.
            </p>
          )}
        </section>
      </main>
      <footer>
        <span className="brand-mark">
          S<span> / </span>E
        </span>
        <p>A notebook for deeper engineering judgment.</p>
        <a href="#top">Back to top ↑</a>
      </footer>
    </>
  );
}
