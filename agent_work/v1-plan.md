# Local V1 implementation

Source of truth for decisions, slice acceptance, and review status. The [delivery plan](../docs/delivery.md) retains the product direction and [vertical slices](../docs/vertical-slices.md) describe the reviewed interactions.

## 0. Work log

| When | Entry |
| --- | --- |
| 2026-12-05 | Astra reviewed the prototype and proposed R0–R3. The reader authorized continuing through the slices, with a review and commit before proceeding. |
| 2026-12-05 | R0 started with Sol. Docker daemon and cached PostgreSQL/SeaweedFS images available. Initial committed baseline is `7b2cbdf`. The builder/reviewer roles are available under `.claude/agents`. |
| 2026-12-05 | R0 review found that direct Playwright execution could select developer SQLite and that the Node minimum needed to match node:sqlite. Sent both fixes to Sol. |
| 2026-12-05 | R0 reviewed clean. Astra independently passed four unit/property tests and three Playwright tests after both fixes. Ready to land R0. |
| 2026-12-05 | R0 committed as 0ffc2dc. R1 started with Sol on the durable Local workspace. |
| 2026-12-05 | Disposable Docker probe passed authenticated PostgreSQL SQL and byte-identical SeaweedFS S3 PUT/GET over loopback. Application adapters remain R3. |
| 2026-12-05 | R1 reviewed clean after upload replay/version/disclosure changes. Build, nine unit/property tests and four Playwright tests independently passed. Gateway is buffered; no live provider calls were made. |
| 2026-12-05 | R1 committed as 5e00146. R2 started with Sol on the versioned investigation and evidence journey. |
| 2026-12-05 | Astra separated owner access (R3) and Docker persistence (R4) so both boundaries can be reviewed and verified independently. |
| 2026-12-05 | R2 review identified brief criteria as a missing gate scope and stale editor bases after refetch. Sol is applying both before acceptance. |
| 2026-12-05 | R2 reviewed clean after startup, brief pin, stale-draft and test locator fixes. Astra independently passed production build, 12 unit/property tests and five browser tests. |
| 2026-12-05 | R2 committed as f2d16d1. R3 started with Sol on Better Auth owner access. |
| 2026-12-05 | R3 review found non-idempotent test owner initialization across restart. Sol added exact fixture owner verification on reopen and retained one-time production provisioning. |
| 2026-12-05 | R3 reviewed clean after fixture-owner restart repair. Astra passed the build, 16 unit/property tests and seven authenticated Playwright tests. |
| 2026-12-05 | R3 committed as 6af0c82. R4 started with Sol. Direct SeaweedFS probe verified five conditional-create races. Application adapter verification follows. |
| 2026-12-05 | R4 reviewed clean. Astra independently verified build, 16 unit/property tests, seven SQLite browser journeys, and the Docker-backed concurrency and restart smoke. All five local slices accepted. |
| 2026-12-05 | Persistent local services started with named Docker volumes, and owner sign-in plus private workspace query passed on 127.0.0.1:5181. Gateway configuration loaded without making a provider request. Credentials are ignored. |
| 2026-12-05 | Imported the notebook archive to persistent local PostgreSQL and verified exact replay. The authenticated Library displays 141 reading records, 28 ordered queue entries and 21 archive documents. |
| 2026-12-05 | Astra reviewed the conversation model picker, regular chatbox and search integration. Search receives the current question only, stale model choice is rejected, and citation IDs are checked against the final trimmed context. Verified live catalog metadata without generation. |
| 2026-12-05 | Pushed the completed local platform through b3bcc53. Astra drafted the separate shared-library RAG plan with pgvector first and a defined turbopuffer comparison. Implementation has not started. |
| 2026-12-05 | Implemented single-source Library ingestion and default chat retrieval with turbopuffer or pgvector. Astra reviewed the slice, bounded PDF extraction incrementally and improved Library status announcements. Added visible chat fallback when Library retrieval fails. Verified pgvector with a disposable PostgreSQL instance and turbopuffer with a fake transport. Built separate concurrent OCR experiment and matched six known lines across two synthetic image-only pages through AI Gateway. |
| 2026-12-05 | Astra planned and reviewed the local scan-to-OCR flow. Sol added explicit page-range consent, concurrent page jobs with durable leases and checkpoints, transcript review before indexing, physical-page citations, and environment-based pgvector/turbopuffer defaults. Disposable Alpine pgvector and live synthetic turbopuffer checks passed; Playwright covered the scan-to-citation flow offline. |
| 2026-12-05 | Migrated the UI, Better Auth and tRPC to Next.js App Router. Astra planned and reviewed the isolated Cloudflare Poppler renderer. Verified the Next.js build, 38 unit tests, 10 offline browser tests, two renderer tests with local Poppler, and a Wrangler image build/dry run. Production Vercel and Cloudflare smoke tests remain on the release checklist. |
| 2026-12-05 | Added make owner-prod for interactive TypeScript provisioning against an explicit SSL Neon URL. A synthetic terminal check confirmed the URL and password stay hidden. Existing owner-auth tests passed against disposable SQLite. |
| 2026-12-05 | Added a server-side owner check before rendering the workspace and a dedicated sign-in page. Conversations is the landing view. Production navigation shows Conversations and Library, with investigations reachable through their conversations. |
| 2026-12-06 | Added signed-in Engineering Items and Lab indexes backed by saved investigations. Applied Astra’s UX review of title wrapping, objective previews, Lab empty states, and reported versus illustrative runs. The full Playwright suite passed, including navigation from Lab to saved briefs and evidence at phone through desktop widths. |
| 2026-12-06 | Added an archive and RAG maintenance CLI that shares the Library ingestion and index setup with the web app. The dry run found 163 searchable entries, including catalog metadata, notebook documents, and the ordered reading queues. |
| 2026-12-06 | Ran the archive seed in a staged Vercel production build using the existing Neon, R2, Gateway, and turbopuffer settings. All 163 archive entries became ready, and a separate status command reported all 164 Library readings indexed on the configured backend. The production environment pull excluded sensitive values. |

## 1. Goal

Deliver a local V1 for reading, asking questions, practicing systems reasoning and evaluating evidence. Preserve the prototype's responsive layouts. Automated journeys use canned responses and temporary SQLite with no real model calls. The live development gateway is opt-in and server-side.

## 2. Decisions

| ID | Question | Decision | Status |
| --- | --- | --- | --- |
| Q1 | Local runtime | Next.js App Router with React, tRPC, React Query, explicit SQL, centralized dotenv and Zod config. | Agreed |
| Q2 | Model | Vercel AI SDK gateway. Configurable low-cost default `google/gemini-2.5-flash-lite`. Server accepts `AI_API` or `AI_GATEWAY_API_KEY`. Tests force the canned provider and skip dotenv. | Agreed |
| Q3 | Durable boundaries | SQLite for offline tests and local fallback. Use replaceable relational and blob adapters. Attempt Docker PostgreSQL and SeaweedFS before claiming parity. | Agreed |
| Q4 | Access | Better Auth email/password for an explicitly provisioned owner. Public registration is closed. Keep unauthenticated development slices on loopback. | Agreed |
| Q5 | Tests and code | Playwright connects through actual local routes. Use fast-check for useful domain invariants and Effect for typed effectful boundaries. Keep features readable and avoid premature abstraction. | Agreed |
| Q6 | Activation | Serve the existing fixture prototype while building the durable local V1. Confirm each path on the real local stack and keep fallback scope explicit. | Agreed |

## 3. Vocabulary

- **Canned provider** returns deterministic text and widget descriptions inside the test process.
- **Evidence gate** records a verdict on a specific design, property and implementation revision.
- **Knowledge store** indexes reusable facts under `docs/knowledge` using the repository's local `kb` config.

## 7. Status and backlog

| Status | Item | Notes |
| --- | --- | --- |
| Built | Responsive Vite walkthroughs and typed fake widget descriptions | Existing prototype through `7b2cbdf`. |
| Built | R0 durable workspace | `0ffc2dc`, reviewed and verified with disposable SQLite. |
| Built | R1 reading and Q&A | Cited turns, optional widgets, retry, and takeaways. Answers are buffered in this V1. |
| Built | R2 engineering investigation | Reviewed design history, exact run and gate scope, durable synthesis, pause/resume. |
| Built | R3 owner access | SQLite-backed Better Auth and authenticated offline coverage. |
| Built | R4 Docker persistence | Astra verified authenticated PostgreSQL, conditional SeaweedFS writes and restart recovery. |
| Deferred | Hosted deployment, full historical import, streaming and PDF/image extraction | The local V1 uses buffered answers and supports pasted or UTF-8 text and Markdown. |

### V1 release checklist

- Configure the Vercel Next.js project and Production variables for the canonical HTTPS domain.
- Provision the owner against production Neon and verify sign-in, sign-out and private access on the deployed origin.
- Smoke-test production Gateway chat, private R2 objects and turbopuffer citations with synthetic content. Load archived reading metadata if wanted.
- Deploy and verify the standalone Cloudflare renderer before setting `LAB_OCR_MODE=remote`. Verify a cold start, concurrent rendering, retries and a physical page citation.
- Walk the release flows on iPhone, iPad mini, a 13-inch MacBook and a wide desktop. Decide which large-book and bulk-import limits can stay for the initial release.

## 9. APIs and contracts

| Slice | Contract |
| --- | --- |
| R0 | Workspace procedures list, create and read durable conversations. Unknown IDs return a typed missing result. Repository, typed config and test harness establish the local boundary. |
| R1 | Authorized app-selected text references are the only excerpts sent for a reading turn. A chat provider returns a typed answer through the same abstraction in fixture and gateway modes. The supplied request and its retry share durable identity. Widgets have bounded fields and a text fallback. |
| R2 | Reviewed updates reject stale base revisions. Brief export pins the specification. Import and gate evaluation identify the exact evidence revision and linked implementation. Learner-authored synthesis has its own lifecycle. |
| R3 | All private routes require the provisioned owner session, including fixture tests. Public sign-up is closed. Test through the same auth gate with disposable SQLite. |
| R4 | SQLite/filesystem and Docker PostgreSQL/SeaweedFS use the same domain contracts. PostgreSQL preserves sequence and CAS semantics. The blob adapter proves exact replay/conflict under concurrency. |

## 10. Work breakdown

### 10a. Local V1

| ID | Task | Owner | Reviewer | Done when |
| --- | --- | --- | --- | --- |
| R0 | Durable workspace, SQLite and deterministic browser harness. | Opus medium / Sol medium | Opus high / Astra high | Build passes. Playwright creates, lists and reopens a durable conversation from a second browser context. Repository tests cover migration and persistence. |
| R1 | Reading upload or paste, explicit source selection, cited Q&A, validated widgets, failure/retry and takeaway. | Opus medium / Sol medium | Opus high / Astra high | Playwright runs a reading session and reopens a cited passage. Tests exercise reply shape and retry behavior with canned data. AI Gateway is available for explicit manual use. |
| R2 | Engineering item, versioned review, pinned brief, manual evidence and project link, synthesis. | Opus medium / Sol medium | Opus high / Astra high | Playwright follows the full investigation and reloads it. Tests exercise stale writes, duplicate or unresolved evidence and exact revisions. |
| R3 | Owner auth, provisioning and route enforcement. | Opus medium / Sol medium | Opus high / Astra high | Authenticated Playwright with SQLite exercises denial, closed signup, sign-in, core flows, and sign-out. Check phone and desktop widths. |
| R4 | Docker-backed PostgreSQL and SeaweedFS, same service contracts. | Opus medium / Sol medium | Opus high / Astra high | Run real local adapter checks under Docker for authenticated workspace, persisted blob citation, and restart. Exercise retry/atomicity across adapters, or record the exact blocker and validate SQLite/filesystem fallback. |

### 10c. Working protocol

The [builder role](../.claude/agents/lab-v1-builder-strong.md) runs as Opus medium or Sol medium. The [reviewer role](../.claude/agents/lab-v1-reviewer.md) runs as Opus high or Astra high. The controlling agent records decisions and owns commits. Sol builds one slice at a time without committing. Astra reviews that slice, reproduces its acceptance checks and ranks findings. Sol addresses actionable findings and Astra rechecks before the controlling agent commits. Keep the work log append-only. For resumption, read its last entries and compare `git status` with `git log -5`. An uncommitted slice remains in flight.
