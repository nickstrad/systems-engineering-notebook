// Validates design/*.json tutorials. Called by validate.mjs during `npm run build`,
// or run on its own:
//
//   node pages/scripts/validate-design.mjs [dir]
//
// `dir` (default: the repo's design/ folder) is the folder whose *.json files are
// checked; the schema is always the repo's design/schema.json. Used for test fixtures.
//
// Two passes per file:
//   1. design/schema.json, using a small interpreter for the subset of JSON Schema
//      2020-12 that the schema uses. Any other keyword in the schema throws, so
//      schema and validator cannot drift apart silently.
//   2. semantic checks the schema cannot express (slug == filename, real date,
//      diagram references, estimator formulas, tradeoff row lengths, ...).
//
// Errors read: design/<file>.json: <json path> (<block type>): <problem>

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseFormula } from '../shared/formula.mjs';

const REPO_DESIGN_DIR = fileURLToPath(new URL('../../design/', import.meta.url));

// ---------------------------------------------------------------- schema subset

const ANNOTATIONS = ['$schema', '$id', 'title', 'description', 'examples', '$defs'];
const SUPPORTED = new Set([
  ...ANNOTATIONS,
  '$ref', 'type', 'properties', 'required', 'additionalProperties', 'items',
  'minItems', 'maxItems', 'enum', 'const', 'pattern', 'minLength', 'minimum',
  'maximum', 'oneOf',
]);
const TEXT_REF = '#/$defs/text';
// oneOf branches are told apart by a `const` on these properties, tried in order.
const DISCRIMINATORS = [
  ['type', 'block type'],
  ['kind', 'widget kind'],
];

/** Throw if the schema uses a keyword this interpreter does not implement. */
function assertSupported(node, where) {
  for (const [key, value] of Object.entries(node)) {
    if (!SUPPORTED.has(key))
      throw new Error(
        `design/schema.json uses unsupported keyword "${key}" at ${where}. ` +
          `Implement it in pages/scripts/validate-design.mjs or remove it.`,
      );
    if (key === 'additionalProperties' && value !== false)
      throw new Error(`design/schema.json: additionalProperties at ${where} must be false`);
    if (key === 'properties' || key === '$defs')
      for (const [name, child] of Object.entries(value))
        assertSupported(child, `${where}/${key}/${name}`);
    if (key === 'items') assertSupported(value, `${where}/items`);
    if (key === 'oneOf') value.forEach((child, i) => assertSupported(child, `${where}/oneOf/${i}`));
  }
}

const jsonType = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
const typeMatches = (type, v) =>
  type === 'integer' ? Number.isInteger(v)
  : type === 'number' ? typeof v === 'number' && Number.isFinite(v)
  : jsonType(v) === type;
const show = (v) => JSON.stringify(v);
const child = (path, key) => (path ? `${path}.${key}` : key);

/** Checks the text of a $defs/text value; returns a problem string or undefined. */
function inlineProblem(text) {
  if ((text.match(/`/g) ?? []).length % 2)
    return 'unbalanced backtick: close every `code` span';
  const plain = text.replace(/`[^`]*`/g, '');
  if ((plain.match(/\*\*/g) ?? []).length % 2)
    return 'unbalanced **: close every **strong** span';
  for (const [, label, url] of plain.matchAll(/\[([^\]]*)\]\(([^)]*)\)/g))
    if (!/^https:\/\/\S+$/.test(url))
      return `link "${label}" must use an https:// URL, got "${url}"`;
}

function resolveRef(root, ref) {
  const m = /^#\/\$defs\/([\w-]+)$/.exec(ref);
  if (!m || !root.$defs?.[m[1]]) throw new Error(`design/schema.json: cannot resolve $ref ${ref}`);
  return root.$defs[m[1]];
}

function validateAgainst(root, schema, value, path, errors) {
  const fail = (problem, at = path) => errors.push({ path: at, problem });

  if (schema.$ref !== undefined) {
    const before = errors.length;
    validateAgainst(root, resolveRef(root, schema.$ref), value, path, errors);
    if (schema.$ref === TEXT_REF && errors.length === before) {
      const problem = inlineProblem(value);
      if (problem) fail(problem);
    }
  }
  if (schema.type !== undefined && !typeMatches(schema.type, value)) {
    fail(`expected ${schema.type}, got ${jsonType(value)}`);
    return;
  }
  if (schema.const !== undefined && value !== schema.const)
    fail(`must be ${show(schema.const)}, got ${show(value)}`);
  if (schema.enum && !schema.enum.includes(value))
    fail(`${show(value)} is not allowed; use one of: ${schema.enum.join(', ')}`);

  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength)
      fail('must not be empty');
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value))
      fail(`${show(value)} is not valid: must be ${schema.description ?? `a match for ${schema.pattern}`}`);
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum)
      fail(`${value} is too small (minimum ${schema.minimum})`);
    if (schema.maximum !== undefined && value > schema.maximum)
      fail(`${value} is too large (maximum ${schema.maximum})`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems)
      fail(`needs at least ${schema.minItems} item${schema.minItems === 1 ? '' : 's'}, has ${value.length}`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems)
      fail(`allows at most ${schema.maxItems} items, has ${value.length}`);
    if (schema.items)
      value.forEach((item, i) => validateAgainst(root, schema.items, item, `${path}[${i}]`, errors));
  }
  if (jsonType(value) === 'object') {
    const props = schema.properties ?? {};
    for (const name of schema.required ?? [])
      if (!(name in value)) fail(`missing required field "${name}"`);
    if (schema.additionalProperties === false)
      for (const name of Object.keys(value))
        if (!(name in props))
          fail(`unknown field "${name}" (allowed: ${Object.keys(props).join(', ')})`, child(path, name));
    for (const [name, sub] of Object.entries(props))
      if (name in value) validateAgainst(root, sub, value[name], child(path, name), errors);
  }
  if (schema.oneOf) validateOneOf(root, schema.oneOf, value, path, errors);
}

/** oneOf by elimination: JSON type first, then the `type` / `kind` discriminators. */
function validateOneOf(root, branches, value, path, errors) {
  const fail = (problem) => errors.push({ path, problem });
  const resolved = branches.map((b) => (b.$ref ? resolveRef(root, b.$ref) : b));
  let candidates = resolved.filter((b) => !b.type || typeMatches(b.type, value));
  if (!candidates.length) {
    const wanted = [...new Set(resolved.map((b) => b.type))].join(' or ');
    return fail(`expected ${wanted}, got ${jsonType(value)}`);
  }
  for (const [key, label] of DISCRIMINATORS) {
    if (candidates.length < 2 || !candidates.every((b) => 'const' in (b.properties?.[key] ?? {}))) continue;
    const allowed = [...new Set(candidates.map((b) => b.properties[key].const))];
    const hint = `allowed ${label}s: ${allowed.join(', ')}`;
    if (!(key in value)) return fail(`missing required field "${key}"; ${hint}`);
    candidates = candidates.filter((b) => b.properties[key].const === value[key]);
    if (!candidates.length) return fail(`unknown ${label} ${show(value[key])}; ${hint}`);
  }
  if (candidates.length !== 1) throw new Error('design/schema.json: oneOf branches are not distinguishable');
  validateAgainst(root, candidates[0], value, path, errors);
}

// -------------------------------------------------------------- semantic checks

const isRealDate = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

function duplicates(values, report) {
  const seen = new Set();
  values.forEach((v, i) => {
    if (seen.has(v)) report(v, i);
    seen.add(v);
  });
}

function checkDiagram(block, at, add) {
  const ids = new Set();
  const cells = new Map();
  block.nodes.forEach((node, i) => {
    if (ids.has(node.id)) add(`${at}.nodes[${i}].id`, `duplicate node id "${node.id}"`);
    ids.add(node.id);
    const cell = `${node.col},${node.row}`;
    if (cells.has(cell))
      add(`${at}.nodes[${i}]`, `shares grid cell col ${node.col}, row ${node.row} with node "${cells.get(cell)}"; give it its own cell`);
    else cells.set(cell, node.id);
  });
  const known = `nodes in this diagram: ${[...ids].join(', ')}`;
  block.edges.forEach((edge, i) => {
    for (const end of ['from', 'to'])
      if (!ids.has(edge[end])) add(`${at}.edges[${i}].${end}`, `unknown node "${edge[end]}" (${known})`);
    if (edge.from === edge.to) add(`${at}.edges[${i}]`, `edge from "${edge.from}" to itself; use two different nodes`);
  });
  (block.boundaries ?? []).forEach((boundary, i) =>
    boundary.nodes.forEach((id, j) => {
      if (!ids.has(id)) add(`${at}.boundaries[${i}].nodes[${j}]`, `unknown node "${id}" (${known})`);
    }),
  );
}

const SCENARIOS = [
  ['default', (input) => input.default],
  ['minimum', (input) => input.min],
  ['maximum', (input) => input.max],
];

function checkEstimator(block, at, add) {
  const kinds = new Map(); // id -> 'input' | 'output'
  const claim = (id, kind, path) => {
    if (kinds.has(id)) add(path, `duplicate id "${id}" (already used by an ${kinds.get(id)})`);
    else kinds.set(id, kind);
  };
  block.inputs.forEach((input, i) => {
    const p = `${at}.inputs[${i}]`;
    claim(input.id, 'input', `${p}.id`);
    if (!(input.min < input.max)) add(p, `min (${input.min}) must be less than max (${input.max})`);
    if (!(input.step > 0)) add(`${p}.step`, `step must be greater than 0, got ${input.step}`);
    if (input.default < input.min || input.default > input.max)
      add(`${p}.default`, `default ${input.default} must be between min ${input.min} and max ${input.max}`);
    if (input.scale === 'log' && !(input.min > 0)) add(`${p}.min`, 'a log-scale input needs min above 0');
  });
  const outputIds = new Set(block.outputs.map((o) => o.id));
  const parsed = [];
  let formulasOk = true;
  block.outputs.forEach((output, i) => {
    const p = `${at}.outputs[${i}]`;
    const parse = parseFormula(output.formula);
    if (!parse.ok) {
      add(`${p}.formula`, `formula ${show(output.formula)} does not parse: ${parse.error}`);
      formulasOk = false;
    } else {
      for (const v of parse.vars) {
        if (kinds.has(v)) continue;
        formulasOk = false;
        const available = [...kinds.keys()].join(', ');
        add(
          `${p}.formula`,
          outputIds.has(v)
            ? `uses output "${v}", which is listed after it; outputs may only use inputs and earlier outputs (available: ${available})`
            : `uses unknown id "${v}" (available inputs and earlier outputs: ${available})`,
        );
      }
    }
    parsed.push(parse);
    claim(output.id, 'output', `${p}.id`);
  });
  if (!formulasOk || block.inputs.some((x) => !(x.min < x.max))) return;
  // Evaluate at default, min and max inputs: catches divide-by-zero and the like.
  for (const [scenario, pick] of SCENARIOS) {
    const env = Object.fromEntries(block.inputs.map((input) => [input.id, pick(input)]));
    const bad = block.outputs.findIndex((output, i) => !Number.isFinite((env[output.id] = parsed[i].evaluate(env))));
    if (bad >= 0)
      return add(`${at}.outputs[${bad}].formula`, `gives a non-finite result (divide by zero?) with every input at its ${scenario} value`);
  }
}

function checkTutorial(data, add) {
  if (!isRealDate(data.date)) add('date', `${show(data.date)} is not a real calendar date (use YYYY-MM-DD)`);
  duplicates(data.tags, (tag, i) => add(`tags[${i}]`, `duplicate tag "${tag}"`));
  data.blocks.forEach((block, i) => {
    const at = `blocks[${i}]`;
    if (block.type === 'diagram') checkDiagram(block, at, add);
    else if (block.type === 'widget' && block.kind === 'estimator') checkEstimator(block, at, add);
    else if (block.type === 'tradeoffs') {
      duplicates(block.options, (name, j) => add(`${at}.options[${j}]`, `duplicate option "${name}"`));
      block.dimensions.forEach((dim, j) => {
        if (dim.values.length !== block.options.length)
          add(
            `${at}.dimensions[${j}].values`,
            `has ${dim.values.length} value${dim.values.length === 1 ? '' : 's'} for dimension "${dim.name}" but there are ${block.options.length} options (${block.options.join(', ')}); give exactly one per option, in order`,
          );
      });
    } else if (block.type === 'glossary')
      duplicates(block.terms.map((t) => t.term.toLowerCase()), (term, j) =>
        add(`${at}.terms[${j}].term`, `duplicate term "${block.terms[j].term}"`),
      );
  });
}

// ------------------------------------------------------------------------ main

/**
 * Validate every <dir>/*.json except schema.json.
 * @param {{ dir?: string }} [options]
 * @returns {Promise<{ count: number, errors: string[] }>}
 */
export async function validateDesign({ dir = REPO_DESIGN_DIR } = {}) {
  const schema = JSON.parse(await readFile(join(REPO_DESIGN_DIR, 'schema.json'), 'utf8'));
  assertSupported(schema, '#');
  const files = (await readdir(dir))
    .filter((name) => name.endsWith('.json') && name !== 'schema.json')
    .sort();
  const errors = [];

  for (const file of files) {
    const prefix = `design/${file}`;
    let data;
    try {
      data = JSON.parse(await readFile(join(dir, file), 'utf8'));
    } catch (error) {
      errors.push(`${prefix}: invalid JSON: ${error.message}`);
      continue;
    }
    const found = [];
    validateAgainst(schema, schema, data, '', found);
    if (!found.length) {
      if (data.slug !== file.slice(0, -'.json'.length))
        found.push({
          path: 'slug',
          problem: `${show(data.slug)} must equal the filename without .json ("${file.slice(0, -5)}"); rename the file or change the slug`,
        });
      checkTutorial(data, (path, problem) => found.push({ path, problem }));
    }
    for (const { path, problem } of found) {
      const index = /^blocks\[(\d+)\]/.exec(path)?.[1];
      const block = index === undefined ? undefined : data?.blocks?.[index];
      const label = typeof block?.type === 'string'
        ? block.type + (block.type === 'widget' && block.kind ? `/${block.kind}` : '')
        : index === undefined ? 'tutorial' : 'block';
      errors.push(`${prefix}: ${path || '(file)'} (${label}): ${problem}`);
    }
  }
  return { count: files.length, errors };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { count, errors } = await validateDesign(process.argv[2] ? { dir: process.argv[2] } : {});
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  console.log(`Validated ${count} design tutorials.`);
}
