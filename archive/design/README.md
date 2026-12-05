# Systems design tutorials

Each file in this folder is one systems-design tutorial. The site (the **Systems design** section of the [notebook site](https://nickstrad.github.io/systems-engineering-notebook/#/design)) discovers every `design/<slug>.json` at build time, lists them newest first, and renders each at its own link, `#/design/<slug>`. There is no index to edit. To publish a tutorial, add one data file and open a pull request.

The template to imitate is [`url-shortener.json`](url-shortener.json): it uses every block type and both widget kinds. Read it before writing a new tutorial.

Contents: [Files and naming](#files-and-naming) · [Schema walkthrough](#schema-walkthrough) · [Inline text](#inline-text) · [Minimal example](#minimal-example) · [Block reference](#block-reference) · [Validate and build](#validate-and-build) · [PR checklist](#pr-checklist)

## Files and naming

- One tutorial is one file: `design/<slug>.json`.
- The `slug` field inside the file must equal the filename without `.json`. Both are kebab-case: lowercase letters and digits separated by single hyphens (`rate-limiter`, `chat-system`, `top-k-leaderboard`).
- The slug is the URL: the page is `#/design/<slug>`. Never rename a published file; links to it would break.
- `date` is the publish date in `YYYY-MM-DD` form (for example `2026-12-05`). It must be a real calendar date. The listing sorts by `date`, newest first, then by title.
- Only edit or add data files here. Do not touch `schema.json`, this README, or anything under `pages/` in a tutorial PR.
- The machine-readable contract is [`schema.json`](schema.json) (JSON Schema 2020-12). This guide explains it; the schema wins if they disagree.

## Schema walkthrough

A tutorial is one JSON object with metadata and an ordered list of `blocks`.

| Field | Required | Meaning |
| --- | --- | --- |
| `$schema` | no | Editor hint. Use `"./schema.json"` for completion and checks in editors that support it. |
| `slug` | yes | Kebab-case id, equal to the filename. |
| `title` | yes | Page title. Plain text. |
| `date` | yes | Publish date, `YYYY-MM-DD`. |
| `summary` | yes | One or two sentence teaser for the listing. Inline syntax allowed. |
| `system` | yes | The system being designed, such as `"URL shortener"`. |
| `level` | yes | `beginner`, `intermediate` or `advanced`. |
| `tags` | yes | One or more kebab-case tags, such as `["caching", "storage"]`. |
| `blocks` | yes | One or more blocks, rendered top to bottom. |

Reading time is computed from the text; do not write it.

Every block is an object with a `type` field that picks its renderer. Allowed types: `overview`, `section`, `code`, `diagram`, `glossary`, `widget`, `callout`, `tradeoffs`, `references`. An unknown type, an unknown field, or a missing required field fails the build. Optional fields may be left out but must not be empty strings.

Three value shapes recur:

- **Text**: a non-empty string that supports the [inline syntax](#inline-text).
- **Plain string**: a heading or label field. Written as plain text; inline syntax is not interpreted.
- **Rich**: an array of one or more items. Each item is either a paragraph (a Text string) or a list object `{ "list": [Text, ...], "ordered": true }`. `ordered` is optional and defaults to a bulleted list.

A good tutorial teaches how to *think* about the design: it starts with an `overview`, states requirements and numbers before architecture, and lets the design grow in steps. Mix prose `section` blocks with the interactive and visual blocks; do not stack all of one kind.

## Inline text

Text fields support four constructs and nothing else (no HTML, no headings, no images):

| Write | Result |
| --- | --- |
| `` `code` `` | inline code |
| `**strong**` | bold |
| `*em*` | italic |
| `[label](https://example.com)` | link (https only) |

Paragraph breaks and lists come from the JSON structure (separate array items), not from line breaks inside a string. Close every backtick and `**` pair; the validator rejects unbalanced ones and any non-`https` link. In JSON, a literal double quote is `\"` and a newline is `\n`.

## Minimal example

Copy this to `design/<your-slug>.json`, set `slug` to match the filename, and replace the content. It is valid as written (save it as `design/hello-cache.json`).

```json
{
  "$schema": "./schema.json",
  "slug": "hello-cache",
  "title": "Designing a tiny cache",
  "date": "2026-12-05",
  "summary": "Where a cache goes, what it costs, and how to size it.",
  "system": "Read cache",
  "level": "beginner",
  "tags": ["caching"],
  "blocks": [
    {
      "type": "overview",
      "lede": "A cache trades memory for latency. This tutorial shows how to decide if you need one.",
      "prompt": "Design a cache in front of a read-heavy lookup service.",
      "learn": ["Estimate the working set", "Pick an eviction policy"]
    },
    {
      "type": "section",
      "heading": "Start with the numbers",
      "body": [
        "Hot keys are usually a small share of all keys, so a **small cache** can absorb most reads.",
        { "list": ["Measure the hit rate", "Size memory for the hot set"] }
      ]
    },
    {
      "type": "widget",
      "kind": "estimator",
      "title": "Cache sizing",
      "inputs": [
        { "id": "keys", "label": "Hot keys", "min": 1000, "max": 100000000, "step": 1000, "default": 1000000, "unit": "keys" },
        { "id": "size", "label": "Bytes per entry", "min": 10, "max": 100000, "step": 10, "default": 500, "unit": "B" }
      ],
      "outputs": [
        { "id": "memory", "label": "Memory needed", "formula": "keys * size", "format": "bytes" }
      ]
    },
    {
      "type": "references",
      "items": [
        { "title": "Caching overview", "url": "https://en.wikipedia.org/wiki/Cache_(computing)", "note": "Terms and replacement policies." }
      ]
    }
  ]
}
```

## Block reference

Fields marked *optional* may be omitted; everything else is required. Blocks accept no other fields.

### `overview`

Opening block. Normally first, and used once.

| Field | Type | Notes |
| --- | --- | --- |
| `lede` | Text | One or two engaging opening sentences. |
| `prompt` | Text | The scenario, as an interviewer might pose it. |
| `learn` | Text[] (1+) | What the reader will be able to do afterwards. |

### `section`

A writing section with a heading.

| Field | Type | Notes |
| --- | --- | --- |
| `heading` | plain string | Section heading. |
| `body` | Rich | Paragraphs and lists. |

### `code`

A verbatim monospace sample. It is shown, not run or highlighted.

| Field | Type | Notes |
| --- | --- | --- |
| `language` | plain string | Label such as `http`, `sql`, `json`, `python`. |
| `code` | plain string | The code. Use `\n` for new lines in JSON. |
| `caption` | Text, *optional* | Shown under the block. |

### `diagram`

A C4-style architecture diagram drawn from data. There is no layout engine: you place each node on a grid with `col` (0 to 5, left to right) and `row` (0 to 5, top to bottom), so give each node its own cell and leave empty columns or rows where edges need room. A text list of the relationships appears under the drawing for small screens and screen readers.

| Field | Type | Notes |
| --- | --- | --- |
| `title` | plain string | Diagram title. |
| `level` | `context` \| `container` \| `component` | C4 level: the system and its users, the deployable parts inside it, or the parts inside one container. |
| `caption` | Text, *optional* | |
| `nodes` | Node[] (1+) | Boxes. |
| `edges` | Edge[] | Arrows. May be `[]`. |
| `boundaries` | Boundary[], *optional* | Dashed group boxes. |

**Node**: `{ "id", "label", "kind", "tech"?, "description"?, "col", "row" }`

- `id`: unique within the diagram; starts with a letter, then letters, digits, `-` or `_`.
- `label`: the name on the box.
- `kind`, which picks the shape and colour:
  - `person`: a user or actor.
  - `system`: the system you are designing, or another whole system.
  - `container`: a deployable part of your system (service, app).
  - `component`: a part inside a container.
  - `database`: a data store (drawn as a cylinder).
  - `queue`: a queue, log or stream.
  - `external`: a system you depend on but do not own (drawn grey).
- `tech`: technology in brackets, such as `"Redis"`. *Optional*.
- `description`: very short plain-text description. *Optional*.
- `col`, `row`: integers 0 to 5.

**Edge**: `{ "from", "to", "label", "tech"? }`. `from` and `to` are node ids that must exist. `label` is a verb phrase (`"Reads link"`). `tech` is the protocol (`"HTTPS"`). An edge cannot start and end at the same node.

**Boundary**: `{ "label", "nodes": [id, ...] }`. Draws a dashed box around the listed nodes; every id must exist.

### `glossary`

Technology list or glossary.

| Field | Type | Notes |
| --- | --- | --- |
| `heading` | plain string, *optional* | |
| `terms` | Term[] (1+) | `{ "term": plain string, "definition": Text, "why"?: Text }`. `why` says why the term matters in this design. Terms must be unique. |

### `widget`

Interactive widgets. `kind` picks the widget; any other `kind` fails validation. Both kinds share:

| Field | Type | Notes |
| --- | --- | --- |
| `kind` | `estimator` \| `stepper` | |
| `title` | plain string | |
| `intro` | Text, *optional* | One or two sentences on how to use it. |

#### `widget` with `kind: "estimator"`

A back-of-the-envelope calculator. Sliders (`inputs`) feed formulas (`outputs`) that recompute live.

| Field | Type | Notes |
| --- | --- | --- |
| `inputs` | Input[] (1+) | Sliders. |
| `outputs` | Output[] (1+) | Computed numbers, in display order. |

**Input**: `{ "id", "label", "min", "max", "step", "default", "unit"?, "scale"? }`

- `id`: an identifier for use in formulas: letters, digits and `_`, not starting with a digit (`newPerDay`, `read_ratio`). Unique across all inputs and outputs of the widget.
- `min` < `max`; `step` greater than 0; `default` between `min` and `max`. All numbers.
- `unit`: shown next to the value (`"urls/day"`). *Optional*.
- `scale`: `linear` (default) or `log`. Use `log` for ranges spanning many orders of magnitude; it needs `min` above 0.

**Output**: `{ "id", "label", "formula", "unit"?, "format"?, "note"? }`

- `id`: same rules as input ids. Later formulas may use it.
- `formula`: an arithmetic expression, see below.
- `unit`: text after the value. *Optional*.
- `format`: how to show the number. *Optional*; default is `number`.
  - `number`: compact, `1.2K`, `3.4M`, `5.6B`.
  - `bytes`: `B`, `KB`, `MB`, `GB`, `TB`, `PB` with decimal (1000) steps.
  - `rate`: a number followed by `/s`.
  - `percent`: the value times 100, with `%` (a formula result of `0.25` shows `25%`).
- `note`: Text. One-line explanation of the number. *Optional*.

**Formula syntax.** Numbers (`86400`, `0.5`, `1e6`), ids, the operators `+ - * / ^` (`^` is power), parentheses, unary minus, and the functions `min`, `max`, `ceil`, `floor`, `round`, `sqrt`, `log2`, `log10`. Functions take comma-separated arguments: `max(1, ceil(users / 1000))`. Nothing else is allowed (no variables other than ids, no strings, no `%`). A formula may use input ids and the ids of outputs listed *before* it. The validator parses every formula and evaluates it with all inputs at their default, minimum and maximum values; a formula that divides by zero or otherwise gives a non-finite number fails the build.

Example output chain:

```json
{ "id": "writes", "label": "Writes per second", "formula": "newPerDay / 86400", "format": "rate" },
{ "id": "reads", "label": "Reads per second", "formula": "writes * ratio", "format": "rate" }
```

#### `widget` with `kind: "stepper"`

A step-through of a request or data flow, with next and previous controls.

| Field | Type | Notes |
| --- | --- | --- |
| `steps` | Step[] (2+) | `{ "title": plain string, "actor"?: plain string, "body": Text }`. `actor` names who acts (`"Client"`, `"Cache"`). |

### `callout`

A highlighted aside.

| Field | Type | Notes |
| --- | --- | --- |
| `tone` | `insight` \| `pitfall` \| `interview` | Key idea, common mistake, or what to say in an interview. |
| `title` | plain string, *optional* | |
| `body` | Text | |

### `tradeoffs`

A table comparing options. Options are columns, dimensions are rows.

| Field | Type | Notes |
| --- | --- | --- |
| `heading` | plain string, *optional* | |
| `options` | plain string[] (2+) | The alternatives. Unique. |
| `dimensions` | Dimension[] (1+) | `{ "name": plain string, "values": Text[] }`. `values` has exactly one entry per option, in the same order as `options`. |
| `verdict` | Text, *optional* | Which option wins here, and why. |

### `references`

Further reading.

| Field | Type | Notes |
| --- | --- | --- |
| `heading` | plain string, *optional* | |
| `items` | Item[] (1+) | `{ "title": plain string, "url": https URL, "note": Text }`. `note` says what to take from it. |

## Validate and build

From the repository root:

```sh
npm --prefix pages ci                        # once, installs dependencies
node pages/scripts/validate-design.mjs       # validates every design/*.json
npm --prefix pages run build                 # validates reading data and design files, type-checks, builds
```

`npm --prefix pages run dev` serves the site locally; open `#/design` for the listing and `#/design/<slug>` for your page. Any validation failure stops the build and prints one line per problem:

```text
design/rate-limiter.json: blocks[3].edges[2].to (diagram): unknown node "cache" (nodes in this diagram: user, app, db)
```

The line gives the file, the JSON path of the problem (`blocks[3]` is the fourth block, counting from zero), the block type in parentheses, and what is wrong. Fix problems from the top; later ones are sometimes consequences of earlier ones. If the file is not valid JSON at all, the message names the file and the parse error; common causes are a trailing comma, a missing quote, or an unescaped `"` inside a string.

The validator checks the file against [`schema.json`](schema.json), then also checks: slug equals filename; the date exists on the calendar; tags and glossary terms are not repeated; diagram node ids are unique, each node has its own grid cell, and edges and boundaries refer to real nodes; estimator ids are unique, every formula parses and uses only known ids, and results stay finite; every tradeoff row has one value per option; links use `https`; backticks and `**` are balanced.

## PR checklist

- [ ] The PR adds exactly one new file, `design/<slug>.json`, and changes nothing else (no edits to `schema.json`, `pages/`, or other tutorials).
- [ ] `slug` equals the filename without `.json`, and is kebab-case and not already taken.
- [ ] `date` is the publish date in `YYYY-MM-DD` and a real date.
- [ ] `title`, `summary`, `system`, `level` and 1 or more `tags` are set; `tags` are kebab-case.
- [ ] The first block is an `overview`, and the tutorial uses a varied mix of blocks, as [`url-shortener.json`](url-shortener.json) does.
- [ ] Every link is `https`, and each reference has a note saying what to take from it.
- [ ] Every number is either computed by an `estimator` or labelled as an assumption in the text.
- [ ] Every diagram node has its own grid cell; every edge has a label.
- [ ] `node pages/scripts/validate-design.mjs` prints `Validated N design tutorials.` and `npm --prefix pages run build` passes.
- [ ] Previewed `#/design/<slug>` locally (or checked the built page) and it reads well on a narrow screen.
- [ ] No private, personal or confidential information, and no text copied from copyrighted sources.
