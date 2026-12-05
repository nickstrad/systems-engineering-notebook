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

Use Node.js 22.12+ or 24+.

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). The Vite app runs the fake-data walkthroughs. Prototype changes stay in the current browser. Use `npm run build` for the production bundle and `npm run preview` to serve it locally.

## Notebook archive

The archive preserves the reading catalogs and queues, notes, engineering guidance, templates, design tutorials, and the old Vite reader with its original directory relationships. To build the archived reader locally:

```sh
npm --prefix archive/pages ci
npm --prefix archive/pages run build
```

The legacy Pages deployment workflow is stored under `archive/.github/workflows/`. GitHub Actions discovers workflows at the repository root, so this archived copy is inactive on branches with the new layout.
