# Systems Engineering Lab

A personal workspace for studying distributed systems, developing designs, and linking experiments and implementation evidence.

| Start here | Contents |
| --- | --- |
| [Platform brief](systems-engineering-lab-platform.md) | Product direction and illustrative architecture |
| [Supported flows](docs/flows.md) | Learner journeys, outcomes and recovery paths |
| [View inventory](docs/views.md) | Screens, panels and prototype walkthroughs |
| [Vertical slices](docs/vertical-slices.md) | Connected prototype walkthroughs and device acceptance checks |
| [Delivery sequence](docs/delivery.md) | Workflow from fake-data views to schemas, API and implementation |
| [Notebook archive](archive/README.md) | The previous reading room, learning guides, notes and projects |
| [Archived design tutorials](archive/design/README.md) | Tutorial schema, sample content and authoring guide |

## Run locally

Use Node.js 22.13+ or 24+.

```sh
npm ci
npm run dev
```

Open [127.0.0.1:5173](http://127.0.0.1:5173). **Local workspace** creates and resumes conversations in `.data/workspace.sqlite`. The demo walkthroughs store their changes in the current browser.

Vite serves the workspace API on loopback during development and local preview. Use `npm run build` for the client bundle and `npm run preview` for the local preview.

Set server configuration in the environment or `.env.development.local`. `LAB_DB_PATH` overrides the SQLite path. `LAB_MODEL_MODE` defaults to `fixture`. The gateway configuration accepts `AI_GATEWAY_API_KEY` or `AI_API` and defaults to `google/gemini-2.5-flash-lite` through `LAB_MODEL_ID`. `LAB_MODEL_TIMEOUT_MS`, `LAB_MODEL_MAX_OUTPUT_TOKENS`, and `LAB_MODEL_MAX_INPUT_CHARS` control model limits. This workspace slice only stores conversation records.

Run `npm test` for repository and API tests. Run `npx playwright install chromium` once, then `npm run test:e2e` for the browser walkthrough against a temporary SQLite database.

## Notebook archive

The archive preserves the reading catalogs and queues, notes, engineering guidance, templates, design tutorials, and the old Vite reader with its original directory relationships. To build the archived reader locally:

```sh
npm --prefix archive/pages ci
npm --prefix archive/pages run build
```

The legacy Pages deployment workflow is stored under `archive/.github/workflows/`. GitHub Actions discovers workflows at the repository root, so this archived copy is inactive on branches with the new layout.
