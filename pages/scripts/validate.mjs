import { readFile } from 'node:fs/promises';
import { validateDesign } from './validate-design.mjs';

const read = async (name) =>
  JSON.parse(
    await readFile(
      new URL(`../../reading/${name}.json`, import.meta.url),
      'utf8',
    ),
  );
const names = ['books', 'blogs', 'papers', 'archive'];
const groups = await Promise.all(names.map(read));
const queues = await read('queues');
const errors = [];
const ids = new Set();
const statuses = new Set([
  'reading',
  'completed',
  'deferred',
  'candidate',
  'potential',
  'archived',
]);
const kinds = new Set(['book', 'blog', 'paper', 'doc', 'chapter']);
for (const [index, group] of groups.entries()) {
  if (!Array.isArray(group)) {
    errors.push(`${names[index]} must be an array`);
    continue;
  }
  for (const item of group) {
    if (!item.id || typeof item.id !== 'string')
      errors.push(`${names[index]}: missing id`);
    else if (ids.has(item.id)) errors.push(`duplicate id: ${item.id}`);
    else ids.add(item.id);
    if (!item.title || typeof item.title !== 'string')
      errors.push(`${item.id}: missing title`);
    if (!statuses.has(item.status))
      errors.push(`${item.id}: invalid status ${item.status}`);
    if (!kinds.has(item.kind))
      errors.push(`${item.id}: invalid kind ${item.kind}`);
    if (
      item.score !== undefined &&
      (typeof item.score !== 'number' || item.score < 0 || item.score > 100)
    )
      errors.push(`${item.id}: score must be between 0 and 100`);
  }
}
for (const name of ['long', 'short']) {
  if (!Array.isArray(queues[name])) {
    errors.push(`queues.${name} must be an array`);
    continue;
  }
  const seen = new Set();
  for (const id of queues[name]) {
    if (!ids.has(id)) errors.push(`queues.${name}: unknown id ${id}`);
    if (seen.has(id)) errors.push(`queues.${name}: duplicate id ${id}`);
    seen.add(id);
  }
}
const design = await validateDesign();
errors.push(...design.errors);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`Validated ${ids.size} reading entries and both queues.`);
console.log(`Validated ${design.count} design tutorials.`);
