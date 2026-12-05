import type { Tutorial, TutorialEntry } from './types';

// Discovery: every design/<slug>.json except the schema. The build validator
// guarantees the shape; the generic parameter documents that trust.
const modules = import.meta.glob<Tutorial>(
  ['../../../design/*.json', '!../../../design/schema.json'],
  { eager: true, import: 'default' },
);

const WORDS_PER_MINUTE = 220;

// Words in every string of the blocks, found by walking the JSON. Slightly
// over-counts (ids, enums) which is fine for a reading-time estimate.
function countWords(value: unknown): number {
  if (typeof value === 'string') return value.split(/\s+/).filter(Boolean).length;
  if (Array.isArray(value)) return value.reduce((n: number, v) => n + countWords(v), 0);
  if (value && typeof value === 'object')
    return Object.values(value).reduce((n: number, v) => n + countWords(v), 0);
  return 0;
}

export const tutorials: TutorialEntry[] = Object.values(modules)
  .map((tutorial) => ({
    ...tutorial,
    minutes: Math.max(1, Math.round(countWords(tutorial.blocks) / WORDS_PER_MINUTE)),
  }))
  .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));

export const findTutorial = (slug: string) => tutorials.find((t) => t.slug === slug);
