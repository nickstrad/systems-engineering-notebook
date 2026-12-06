# Agent instructions

## Platform work

Read the [README](README.md), [delivery sequence](docs/delivery.md), [supported flows](docs/flows.md), [view inventory](docs/views.md) and [platform brief](systems-engineering-lab-platform.md) before changing the app. Follow the user's staged delivery order. Treat schemas, endpoints and implementation order in the platform brief as proposals. Prototype and review flows with fake data before deriving schemas and APIs.

## Active V1 work

Read the [V1 plan and work log](agent_work/v1-plan.md) before resuming an active build. Keep per-slice evidence under `agent_work/` and durable findings in the [knowledge store](docs/knowledge/README.md). Use the canned provider and disposable SQLite in automated coverage.

## Learning and notebook work

The [previous notebook instructions](archive/AGENTS.md) still guide reading history, curation, learning discussions and repo-linked widget breakdowns when requested. Resolve their notebook paths under `archive/`. Use the latest default branch for notebook state and read the [learning scope](archive/engineering/learning-scope.md) before recommendations or general explanations. Reading status changes require explicit reader confirmation. Keep private learning data and source files out of public history.

Preserve archived data and source paths when preparing migration. Design tutorial content and its validator are under `archive/design/` and `archive/pages/`. Verify the archived site with `npm --prefix archive/pages run build` when changing its data or rendering. Keep app changes and external project experiments separate.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
