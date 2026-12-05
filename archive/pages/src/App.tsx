import { useEffect, type MouseEvent } from 'react';
import DesignIndex from './design/DesignIndex';
import TutorialPage from './design/TutorialPage';
import { findTutorial } from './design/tutorials';
import ReadingHome from './ReadingHome';
import { parseRoute, useHash } from './route';

const SITE = 'Systems Engineering Notebook';

function pageTitle(route: ReturnType<typeof parseRoute>): string {
  switch (route.name) {
    case 'home':
      return SITE;
    case 'design':
      return `Systems design · ${SITE}`;
    case 'tutorial':
      return `${findTutorial(route.slug)?.title ?? 'Not found'} · Systems design · ${SITE}`;
  }
}

export default function App() {
  const hash = useHash();
  const route = parseRoute(hash);
  const isHome = route.name === 'home';

  useEffect(() => {
    document.title = pageTitle(parseRoute(hash));
    if (hash.startsWith('#/')) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    } else if (hash.length > 1) {
      // Arriving from a design route: the target section was not mounted when
      // the browser tried to scroll to it.
      document.getElementById(hash.slice(1))?.scrollIntoView();
    }
  }, [hash]);

  // The reading home uses #top as an anchor; on other routes that would leave the route.
  const backToTop = (event: MouseEvent) => {
    if (isHome) return;
    event.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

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
          <a href="#top" className={isHome ? 'active' : ''} aria-current={isHome ? 'page' : undefined}>
            Reading
          </a>
          <a href="#/design" className={isHome ? '' : 'active'} aria-current={isHome ? undefined : 'page'}>
            Systems design
          </a>
          <a href="https://github.com/nickstrad/systems-engineering-notebook" className="repo-link">
            Repository ↗
          </a>
        </nav>
      </header>
      {route.name === 'home' && <ReadingHome />}
      {route.name === 'design' && <DesignIndex />}
      {route.name === 'tutorial' && <TutorialPage slug={route.slug} />}
      <footer>
        <span className="brand-mark">
          S<span> / </span>E
        </span>
        <p>A notebook for deeper engineering judgment.</p>
        <a href={isHome ? '#top' : hash || '#/design'} onClick={backToTop}>
          Back to top ↑
        </a>
      </footer>
    </>
  );
}
