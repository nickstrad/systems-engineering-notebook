import { useSyncExternalStore } from 'react';

// Hash routes keep the site static-safe on GitHub Pages and compatible with the
// reading page's own in-page anchors (#queue, #catalog, #potential, #top).
//   #/design         -> tutorial listing
//   #/design/<slug>  -> one tutorial
//   anything else    -> reading home
export type Route =
  | { name: 'home' }
  | { name: 'design' }
  | { name: 'tutorial'; slug: string };

export function parseRoute(hash: string): Route {
  const match = /^#\/design(?:\/([^/?#]*))?\/?$/.exec(hash);
  if (!match) return { name: 'home' };
  if (!match[1]) return { name: 'design' };
  try {
    return { name: 'tutorial', slug: decodeURIComponent(match[1]) };
  } catch {
    return { name: 'tutorial', slug: match[1] }; // malformed escape: falls through to "not found"
  }
}

const subscribe = (notify: () => void) => {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
};

/** Current location hash; re-renders on `hashchange`. */
export const useHash = () => useSyncExternalStore(subscribe, () => location.hash);

export const tutorialHref = (slug: string) => `#/design/${slug}`;
