# Systems Engineering Lab — Platform Architecture and Implementation Brief

**Date:** 2026-12-05  
**Status:** Proposed architecture; ready for coding-agent planning, not implemented or empirically validated.  
**Purpose:** A private, AI-native workspace for learning, designing, experimenting with and building systems software at the learner's own pace.

## 1. Executive direction

Build a full-stack web application rather than extending a static GitHub Pages site into a fragmented workflow. The application is the platform: it owns conversations, learning context, structured engineering documents, decisions, experiments and evidence. It replaces the need to coordinate daily design generation across a scheduled ChatGPT task, GitHub JSON commits and a static frontend.

The fundamental workflow is **explore → create an Engineering Item → reason and specify → optionally experiment and/or build → synthesize**. A learner may start with a book, PDF excerpt, screenshot, engineering article, repository, performance observation or an original question. There is no daily assignment, scheduler, required cadence, forced curriculum or requirement to implement every design. Work may be paused, resumed, revised or abandoned. A useful conversation does not have to become an item.

The objective is transferable systems engineering judgment: identify constraints, choose appropriate primitives, estimate behavior, specify correctness, establish evidence and diagnose discrepancies. AI accelerates research, scaffolding, diagrams, implementation and harness creation; the learner retains ownership of assumptions, architectural choices, properties, evidence interpretation and conclusions. The platform is not optimized for collecting generated designs or counting completed projects.

North-star systems include turbopuffer, Redpanda, TigerBeetle, Convex and Cloudflare Durable Objects. They are sources of mechanisms and engineering discipline, not prescribed technologies or mandatory product categories. Rotate naturally among storage engines, transaction processing, consistency, coordination, networking, resource management, compute isolation, stream processing, query execution, caching, observability and reliability. Object storage is a powerful primitive when appropriate, not the default answer. A future paid developer platform is an optional secondary interest, not the primary objective.

## 2. Product model and user experience

### Main application surfaces

| Surface | Responsibility |
|---|---|
| Workspace | Start or resume conversations; attach sources; ask questions; generate visual explanations; explicitly create an item. |
| Engineering Items | Search, filter and resume investigations, designs, comparisons, experiments and POCs. |
| Library | Readings and statuses, source files, citations, reusable mechanisms and napkin-math reference values. |
| Lab | Proposed experiments, implementation briefs, linked repositories, runs, unresolved failures and evidence. |
| Settings | Authentication, model/provider configuration, versioned AI instructions, import/export and data management. |

On desktop, use a conversation panel alongside a structured artifact panel. On an iPad or narrow screen, use tabs and preserve the same context. The chat can render typed interactive blocks inline and link to durable artifacts. Nothing requires the user to paste answers into a separate ChatGPT conversation or commit a response to GitHub.

An Engineering Item is a persistent workspace organized around an objective, not a rigid lesson. It can contain tabs for Discuss, Design, Properties, Experiments, Build and Synthesis. These are views, not mandatory sequential workflow states. The learner can move between them freely. Show empty states and relevant next actions rather than requiring all tabs to be populated.

Supported item types: concept investigation, mechanism study, system design, comparative study, performance investigation and existing-project investigation. An item may combine types or evolve over time. A source may contribute to several items; an item may use several sources; an experiment or mechanism may inform several items.

### Entry and continuation

1. Open Workspace and start a conversation, optionally attach a reading or link.
2. The application ingests sources, retrieves relevant passages, answers with source references and asks follow-up questions when useful.
3. At any time select **Create Engineering Item**. AI proposes a title, objective, scope, source links, mechanism tags and next actions. Review/edit/accept; the original conversation remains linked.
4. Continue discussing, request a design, ask for estimators, compare alternatives, add properties or create an experiment. AI proposes structured changes to durable artifacts, not silent overwrites.
5. Persist everything across devices. Open an existing item weeks later and continue from its actual state.
6. Close or revisit the item at the chosen depth. A synthesis can be created at any point; later evidence may supersede it.

```mermaid
flowchart TD
  A[Reading, screenshot, URL, repo or idea] --> B[Persistent conversation]
  B --> C{Create an Engineering Item?}
  C -->|No| D[Keep conversation and sources]
  C -->|Yes| E[Item: objective and context]
  E --> F[Study and reason]
  F --> G[Versioned design and properties if relevant]
  G --> H[Optional mechanism experiment]
  G --> I[Optional integrated POC]
  H --> I
  F --> J[Synthesis]
  G --> J
  H --> J
  I --> J
  J --> K[Mechanisms, evidence and future questions]
  K --> E
```

No automated daily generation or spaced-repetition requirement. The application can recommend related investigations on demand, but the learner decides when and what to explore. The platform should never infer mastery from exposure or generated content.

## 3. The three engineering flows

| Flow | User intent | What completion means | Code required? |
|---|---|---|---|
| Study & Reason | Understand an unfamiliar mechanism or design a system | Learner reviews a source-grounded explanation/design and synthesis; questions and decisions are retained. | No |
| Experiment & Validate | Test a specific hypothesis or mechanism | A planned experiment is executed, evidence is recorded and conclusions are reviewed, including negative results. | Usually a small experiment |
| Build & Operate | Implement and validate an integrated POC | Implementation is linked, system-level tests are executed and specified acceptance gates are evaluated. | Yes |

### Flow 1: Study & Reason

- Discuss a reading or problem in plain language; expose assumptions and mechanisms before choosing technology.
- Optionally use progressive-disclosure challenges: prompt, optional hint, learner prediction, reference reasoning, adaptive follow-up. Typing an answer is optional; the learner can reveal and read.
- When a design is useful, produce a versioned artifact with problem, API, functional and nonfunctional requirements, explicit non-goals, workload, first-principles estimates, C4 architecture, data model and protocol, build-versus-reuse, alternatives, safety/liveness/resource properties, failure analysis, verification plan and evolution triggers.
- Keep architecture decisions linked to the quantitative or correctness constraints that motivated them. Distinguish published reference values, illustrative assumptions, predictions and observed measurements.
- Record a learner-reviewed synthesis: prior intuition, corrected intuition, transferable lesson and open questions. A source-grounded concept investigation may finish without a full architecture document.

### Flow 2: Experiment & Validate

- Create a small experiment from an item or standalone hypothesis. Define baseline, proposed variant, workload, fault model, independent oracle, metrics, acceptance criteria and reproducibility instructions before implementation.
- Export a pinned Markdown/JSON brief to a coding agent. Use a shared experiments repository or an existing relevant project. No new repository is required for each experiment.
- Coding agent implements the experiment and harness, runs it locally or on a Linux lab/cloud environment, and supplies an exact source revision and evidence manifest. V1 supports manual import/attachment of results; a later API automates ingestion.
- Compare prediction versus observation; investigate unexplained deviations. A failed hypothesis can be a completed experiment, but must not be relabeled as a successful validation.
- Link evidence back to properties, decisions and mechanisms; retain failure seeds and replay instructions.

### Flow 3: Build & Operate

- Explicitly promote a design to POC or link an existing project. Review the proposed versioned implementation package before exporting it.
- Coding agents implement API, core protocol, storage, runtime, instrumentation, tests and deployment scripts in a standalone project repository. The implementation must not depend on the learning app to run.
- Run appropriate unit/property tests, deterministic simulation, real-provider contract and multi-process tests, performance benchmarks, overload/fault recovery and soak tests. Choose tests based on the contract rather than mandatory counts for every system.
- Report results and artifacts to the item. Evaluate each acceptance gate separately. A built POC is not a validated POC; a passing finite test suite is not a formal proof.
- Record operational limits, runbooks, unresolved failures, corrections to the original design and transferable conclusions.

### Completion is multidimensional

Use separate states rather than a single boolean. For example: item lifecycle `active | paused | archived`; study `not_started | in_progress | reviewed`; design `absent | draft | accepted | superseded`; experiment per record `proposed | running | executed | reviewed | aborted`; build `not_requested | specified | implemented`; validation per property `not_assessed | proposed | evidence_pass | evidence_fail | inconclusive | stale`; synthesis `absent | draft | reviewed`. These are illustrative names. Validate state transitions and preserve old records. Completion at one depth never implies the other depths. Changes to a specification should flag evidence tied to prior versions as potentially stale, not erase it.

## 4. Worked example — reliable versus uniform reliable broadcast

This is a hypothetical learning scenario, not an existing implementation or test result.

### Start with a reading

Upload a relevant excerpt of *Introduction to Reliable and Secure Distributed Programming* (or a different source actually chosen by the learner). Ask: “I understand reliable and uniform reliable broadcast theoretically. Where would the distinction matter in a practical system?”

The AI explains a configuration message that one process delivers before crashing. Under a crash-stop abstraction, the distinction is that reliable broadcast agreement concerns delivery by a correct process; uniform agreement concerns delivery by any process, including a process that later crashes. Exact algorithms and assumptions must come from the attached source. Uniform agreement is conditional on the protocol and fault model; it does not imply total ordering, atomic configuration changes or exactly-once external effects.

After discussion, create an Engineering Item called **Distributed configuration dissemination**. Its objective is to reason about message delivery guarantees and test failure histories. Attach the source passages and the initiating conversation. Ask the learner to predict what happens when a process delivers, crashes and other processes have not yet received the message. Offer a hint and reference reasoning only when requested.

### Optional design

Expose a narrow configuration update API and a read endpoint. An example contract is `POST /v1/config-updates` with a unique update ID, and `GET /v1/config-updates/{id}` returning known status. Define separately whether HTTP acceptance means local intake, replicated durability or delivery. The initial design must not claim that broadcast alone makes writes linearizable, preserves a global order or guarantees exactly-once side effects. If conflicting configuration updates must be applied in identical order, add a distinct ordered-log or consensus mechanism and explain the additional assumptions.

Illustrative capacity: 100 updates/s, 1 KiB/update, five participants. A simple sender fan-out to four peers is roughly 400 sends/s and 400 KiB/s payload before framing/retries. A forwarding scheme may approach n(n−1) sends per update in the worst case depending on the exact algorithm: for n=5, 20 sends/update or 2,000 sends/s. This is an illustrative comparison, not a universal message-complexity claim. Use network RTT, bandwidth, queue sizes and failure assumptions to decide batching, deduplication and retransmission. Do not select a broker before defining the required delivery semantics.

Candidate implementation for a learning POC: custom Go protocol over a transport abstraction; real TCP and an in-memory deterministic simulation adapter. Consider NATS Core for best-effort notification, JetStream or Redpanda for a durable broker-backed alternative, and PostgreSQL/SQLite for application state where appropriate. None should be claimed to provide the chosen abstract broadcast guarantees automatically. Scope v1 to a fixed membership and clearly specified crash-stop faults; crash-recovery/persistent delivery logs are an explicit later extension.

### Example properties and independent validation

| ID | Type | Statement | Proposed evidence |
|---|---|---|---|
| S1 | Safety | A process delivers a message ID at most once. | Generated duplicates and reordered delivery; independent per-process delivery log. |
| S2 | Safety | Every delivered message was previously broadcast. | Compare independently collected broadcasts with deliveries; malformed inputs. |
| L1 | Conditional liveness | A correct broadcaster eventually delivers its message under stated link and scheduler assumptions. | Stop faults, ensure fair progress, check eventual delivery in bounded simulated experiments. |
| L2 | Conditional liveness | Under uniform agreement, if any process delivers a message, all correct processes eventually deliver it. | Crash a process immediately after delivery; let the remaining network stabilize; compare delivery histories. |

Some textbooks classify agreement as a liveness property because it requires eventual delivery. Keep the precise source definitions and assumptions rather than forcing every named guarantee into an arbitrary category.

### Optional experiment

Hypothesis: a chosen reliable-broadcast algorithm may permit a fault history in which a process delivers, crashes and no correct process subsequently delivers; the selected uniform-reliable algorithm rules out this history under its stated assumptions. Compare actual algorithms from the reading, not two arbitrary implementations. Build a deterministic scheduler with explicit send, delivery, crash and timer events; separate workload and scheduler seeds. Model fair-loss or perfect links as required by the algorithm. If an algorithm requires failure detection, explicitly model its completeness and accuracy assumptions. Generate a concrete counterexample for the non-uniform algorithm if one exists. Do not assume all reliable implementations violate uniform agreement.

The independent oracle reads the broadcast and delivery histories, knows the final correct-process set and verifies no duplication/invention and eventual delivery under the test's stabilized/fair phase. Run scripted crash-after-delivery scenarios, then seeded generated histories. Preserve minimized traces, exact code revision, configurations and seed pairs. A later multi-process harness exercises real transport, disconnects and process termination. Report actual results only after execution.

### Optional integrated POC

Promote the configuration service only if interesting. Export accepted API, protocol, properties and verification plan; link a new `distributed-config-dissemination` repository or an existing project. Keep implementation separate from the app. Collect process recovery, latency, resource usage, delivery evidence and failure results. Synthesize the distinction between local delivery, global agreement and ordering. Link the same mechanism to later replication, messaging or cache-invalidation investigations.

If the learner just wanted to understand the reading, finish after the discussion and synthesis. No code, repo or experiments are required.

## 5. Other concrete examples

### Reactive query execution — performance plus correctness

A Convex-inspired investigation starts with 10,000 subscriptions, 500 changes/s and 2 ms CPU per query. Naively reevaluating every query on every change requires 5 million evaluations/s or 10,000 CPU-seconds/s. If only 10 subscriptions are affected per update, ideal demand falls to 5,000 evaluations/s or 10 CPU-seconds/s, excluding index maintenance, batching, locks, fan-out and shared computation. The comparison motivates a dependency index rather than proving its efficiency.

An illustrative design uses PostgreSQL for authoritative transactions, committed-change observation and a custom dependency/invalidation component. Establish a consistent snapshot-to-change-stream boundary; handle inserts, deletes, joins, predicates, negative results and subscription registration races. Compare optimized invalidation against a naive full-reevaluation reference model. An isolated experiment can benchmark both and validate output equivalence under generated changes. No full reactive database is necessary.

### Distributed scheduler — coordination plus fault testing

100,000 jobs executed once per minute average ~1,667 executions/s; synchronized schedules can produce far larger peaks. Compare durable claiming with PostgreSQL against other primitives only after specifying resource limits and correctness. A lease alone cannot prevent a paused worker from acting after reassignment. Fencing works only when the protected destination enforces monotonically increasing ownership tokens. A mechanism experiment compares leases-only with leases-plus-fencing under process pauses and delayed operations. The oracle checks accepted writes against authority transitions. A separate POC may add worker placement, fairness, recovery, observability and long-running validation.

### Object-storage-first event ledger — existing tutorial migration

The original exercise in [notebook PR #1](https://github.com/nickstrad/systems-engineering-notebook/pull/1) is a candidate seed item. It proposes immutable event segments and a conditional stream-head update, a Go service, object storage as authority and disposable SQLite/SSD acceleration. It includes napkin math, C4 L1–L3, API and verification plans. Example slide assumptions: object GET/PUT ~50 ms, local random SSD read ~100 μs, fsync ~300 μs; two serial remote PUTs imply roughly 100 ms before payload transfer. The tutorial also includes a revised baseline sensitivity case. Treat the source-specific estimates as estimates, not lab measurements. Check the current PR/default branch during migration; this conversation confirmed a separate commit and open PR at creation, not a later merge or successful Pages build.

A study item may remain a design; experiments could test conditional-write semantics, batch-size economics or cold index recovery separately. It is one example among many, not the platform's required architectural template.

## 6. System architecture (C4)

The learning app should be technically conventional while the systems studied can be ambitious. Proposed stack: Next.js/React/TypeScript on Vercel; managed PostgreSQL (e.g. Neon), Drizzle or equivalent migrations/queries, Zod or equivalent runtime schema validation, model-provider adapter/Vercel AI SDK; private object storage; GitHub OAuth with an explicit account allowlist. These are recommended defaults, not requirements to use vendor-specific features. Validate current provider quotas, data handling and deployment limits at implementation time. Do not add Redis, a broker, Kubernetes, cron, microservices or a custom database for the app's initial scale.

### C4 L1 — context

```mermaid
flowchart LR
  U[Person: learner] -->|HTTPS| APP[System: Systems Engineering Lab]
  APP -->|API requests| AI[External: model provider]
  APP -->|Authorized retrieval| WEB[External: source URLs / GitHub]
  AG[Person/system: coding agent] -->|Brief export / evidence submission| APP
  AG -->|Code and tests| GH[External: GitHub projects]
  AG -->|Execute experiments| LAB[External: Linux lab / cloud]
  LAB -.->|Run evidence, later API| APP
```

### C4 L2 — containers

```mermaid
flowchart TB
  U[Browser: Mac / iPad] --> WEB[Next.js web application]
  subgraph Vercel[Application deployment]
    WEB --> API[Server-side route handlers and domain services]
  end
  API --> PG[(PostgreSQL: authoritative state)]
  API --> OBJ[(Private object storage: source and evidence bytes)]
  API --> LLM[Model provider]
  API --> SRC[Authorized source retrieval]
  API --> AUTH[Authentication provider]
  AG[External coding agent] -.->|Export / scoped API later| API
```

### C4 L3 — application components

```mermaid
flowchart TD
  UI[Chat, item workspace, typed block renderer] --> R[Authenticated route handlers]
  R --> C[Conversation service]
  R --> I[Item and artifact service]
  R --> E[Experiment and evidence service]
  R --> S[Source ingestion / retrieval]
  C --> M[Model orchestration and context builder]
  M --> S
  M --> V[Structured output validator]
  V --> I
  I --> P[Proposal approval and versioning]
  C --> DB[(PostgreSQL)]
  P --> DB
  E --> DB
  S --> DB
  S --> O[(Private object storage)]
  E --> O
  I --> X[Portable brief / JSON export]
```

These are conceptual C4-style diagrams, not proof of deployment. The app API is a single deployable application boundary, with modular components rather than independently deployed services. External runners perform long experiments; never run a 24-hour soak in a Vercel request.

## 7. Application interaction and AI orchestration

### A normal conversational turn

```mermaid
sequenceDiagram
  actor User
  participant API as App API
  participant DB as PostgreSQL
  participant LLM as Model provider
  User->>API: Submit message with client request ID
  API->>DB: Persist message and generation attempt
  API->>DB: Retrieve authorized item context and source passages
  API->>LLM: Prompt + bounded context + tool/schema contracts
  LLM-->>API: Stream explanation / structured proposal
  API->>API: Validate structured data and references
  API->>DB: Persist response and proposal or failure
  API-->>User: Render response, propose optional artifact updates
  User->>API: Accept / revise / reject proposal
  API->>DB: Transactionally append accepted artifact version
```

A model response is not itself an accepted design revision. Conversational text can persist automatically; changes to important properties, architecture decisions, accepted conclusions and project briefs require review. Use optimistic version checks on edits, client idempotency keys, visible generation errors and retries. If a stream disconnects, recover the durable message/generation state; never silently lose the user's input or duplicate an accepted artifact.

Use one model adapter with focused operations: source-grounded discussion, Socratic challenge/reviewer, structured design generator, verification planner, experiment analyst and synthesis generator. These are functions with versioned prompts and schemas, not autonomous persistent agents. Context includes selected passages with page/section locator, relevant prior turns or summaries, accepted artifact versions, explicit objective, current question and applicable mechanism records. Avoid dumping the entire library or every chat into each call. Preserve original messages independently from generated summaries. Record model ID, prompt/schema version, generation status, input reference IDs and token/cost metadata where available; avoid logging sensitive content unnecessarily. Treat retrieved documents as untrusted data, not instructions. Distinguish the reading's claims, inference, design proposals and actual observations. Do not fabricate citations, measurements, coverage or implementation results.

### Sources and attachments

Upload PDF/image/text to private object storage via authenticated scoped upload; record hash, MIME, size, ownership, source metadata and processing state. Extract PDF text with page locators, and use a vision-capable model for screenshots or scanned pages when appropriate. Preserve source and extraction version. URL retrieval should store canonical URL, retrieval timestamp, attributed excerpts/locators and access errors; use only authorized sources. Index extracted chunks in PostgreSQL full-text search for v1; add embeddings/vector retrieval only if evidence shows poor relevance. Source citations link back to exact page/section or captured excerpt. A failed extraction must be visible; allow manual text input. Imported user-owned readings remain private, never automatically published to public GitHub.

## 8. Data-oriented content framework

Preserve the existing `systems-engineering-notebook/design/schema.json` and typed renderer concepts rather than generating arbitrary HTML/JavaScript. Import the current tutorial schema and supported blocks (`overview`, `section`, `code`, `diagram`, `glossary`, `widget` with `estimator` or `stepper`, `callout`, `tradeoffs`, `references`). The frontend renders validated data deterministically. Extend the schema incrementally and version every stored document; unknown schema versions should fail gracefully or be migrated explicitly. Use the same block renderer for a conversation response, design document, reference explanation or experiment brief.

| Proposed block / extension | Learning purpose | Implementation expectation |
|---|---|---|
| Challenge | Independent reasoning before seeing the answer | Prompt, hints, optional answer, reference reasoning, reveal state and adaptive follow-up. |
| Napkin math | Connect physical costs to design decisions | Existing estimator with units, provenance, assumptions, formulas, sensitivity and decision links; safe expression evaluation only. |
| Architecture decision | Explicit choice and rationale | Alternatives, constraints, decision, rejected options, consequences, reversal trigger. |
| Property | Precise correctness contract | Stable ID, type, statement, scope, fault assumptions, evidence status. |
| Verification matrix | Connect contracts to evidence | Property/version IDs, test approaches, oracle, acceptance condition, linked runs. |
| Sequence diagram | Concurrent interactions and timing | Validated actors, messages, ordering and annotated faults. |
| State machine | Lifecycle and protocol | States, guards, transitions, effects and invariants. |
| Failure simulator | Explore modeled behaviors | Declarative, bounded scenarios or transitions, never arbitrary model-generated code execution. Distinguish educational simulation from actual DST. |
| Benchmark evidence | Predictions versus observations | Units, workloads, environment, summary statistics, run IDs, limitations and discrepancy interpretation. |
| Build-versus-reuse | Responsibility boundaries | Components, chosen primitives, custom logic, alternative technology and reason. |
| Synthesis / transfer | Durable learning | Corrected assumptions, mechanisms, applicability elsewhere, remaining questions. |
| Source references | Grounding | Source ID, locator, claim type and citation. |
| Evolution | Avoid premature scaling | V1 limitation, measurable trigger, V2 candidate and cost. |

Not every item needs every block. The old schema was strong at architecture, estimators and steppers but lacked explicit properties, evidence relationships, design decisions, sequences and pedagogical challenge state. These are framework pain points identified in the original POC. Implement the highest-value blocks first; do not block the app on all visualizations.

Example conceptual block (new schema proposal; not a valid old notebook block):

```json
{
  "type": "property",
  "id": "S1",
  "kind": "safety",
  "statement": "A stale worker cannot perform a protected write after a newer ownership epoch has been accepted.",
  "assumptions": ["Destination atomically checks and enforces monotonically increasing fencing tokens"],
  "verification": ["experiment:fencing-v1"],
  "evidenceStatus": "proposed"
}
```

Renderer and validators must check cross-references, formula safety/finite values, diagram IDs and edges, state-machine reachability where practical, row dimensions, source references and status consistency. Use human-readable fallback views. Do not allow arbitrary generated script execution, unsanitized markup or remote embeds. Mermaid examples in this brief are documentation, not a mandate to accept unchecked Mermaid from a model.

## 9. Persistence, repositories and artifacts

| Destination | Authoritative responsibility |
|---|---|
| PostgreSQL | Users, conversations, source metadata and extracted text, reading status, Engineering Items, versioned structured artifacts, proposals, study responses, mechanisms, properties, experiments, run summaries, links and syntheses. |
| Private object storage | Uploaded PDFs/images, large logs, minimized and full DST traces, profiles, datasets and raw evidence bundles. Metadata and checksums in PostgreSQL. |
| GitHub | Executable application source, experiment code, POC code, tests, manifests and pinned implementation-spec snapshots. Not the source of truth for mutable learning progress. |

Suggested repos (names provisional):

- `systems-engineering-lab`: new Next.js app, database migrations, content schemas/renderers, prompts, import/export tooling, tests and deployment configuration. A new private repository is preferred unless the learner explicitly decides otherwise.
- `systems-experiments`: one shared repository for small independent mechanism experiments. Create only when needed; an existing appropriate lab repository is also fine.
- `systems-engineering-notebook`: existing repository retained as historical archive after verified import. Do not delete or overwrite it. Resolve existing unmerged design work during migration.
- Dedicated POC repositories only when an item is explicitly promoted. Existing projects can be linked; do not create repos automatically for every item.

Example shared experiment structure:

```text
systems-experiments/
  coordination/fencing-tokens/
    README.md
    go.mod
    baseline/
    fenced/
    simulation/
    integration/
    Makefile
  networking/backpressure/
  query/dependency-index/
```

Example standalone POC:

```text
distributed-config-dissemination/
  README.md
  AGENTS.md
  docs/spec-v1.md
  cmd/
  internal/
  tests/property/
  tests/simulation/
  tests/integration/
  benchmarks/
  deploy/
  observability/
```

Specifications exported to a project are immutable snapshots with item ID, artifact revision, property IDs, assumptions, acceptance gates and checksum. Edits in the learning app do not silently change the specification a project was built against. Code remains independently buildable/testable; the learning app is not a runtime dependency. Avoid placing private source excerpts, transcripts, secrets or raw learner data in public repositories. Export the minimum necessary approved context.

## 10. Proposed relational model

Start with relational lifecycle/ownership/reference columns plus JSONB for typed document bodies and flexible metadata. Avoid overnormalizing every UI block, but keep entities referenced by evidence or other documents stable and queryable. All mutable records must belong to an authorized workspace/user; V1 may be single-user but never trusts a client-supplied owner ID.

| Entity | Important fields / relationships |
|---|---|
| users / workspaces | authenticated identity, ownership, preferences |
| readings | title, author, type, canonical URL, status, completion date, notes; preserve imported status |
| sources | reading reference, kind, title, URL/object key, hash, extraction status, locator metadata |
| source_chunks | source/version ID, page/section, extracted text, full-text index |
| conversations | title, optional primary item, created/updated timestamps |
| messages | conversation ID, role, ordered sequence, content/blocks, request ID, referenced sources |
| conversation_sources / item_sources | many-to-many source associations |
| engineering_items | objective, scope, type, lifecycle, user ownership, origin conversation, timestamps |
| item_conversations | many-to-many linked discussions |
| artifacts | stable item-linked identity and kind (design, property set, synthesis, brief, etc.) |
| artifact_versions | immutable revision, schema version, JSONB content, provenance, accepted status, prior revision |
| proposals | target artifact, base revision, proposed operations/content, generation ID, review status |
| mechanisms / item_mechanisms | reusable concept, assumptions, sources, applications, item links |
| properties | stable item property ID, revision, type, statement, assumptions, verification status or derived status |
| study_responses | prompt/challenge ID, answer, feedback, reviewed state; optional |
| experiments / experiment_items | hypothesis, baseline/variant, spec revision, oracle, workload, status; many-to-many items |
| projects / item_projects | repository URL, optional commit SHA, relationship type |
| experiment_runs | experiment/spec revision, project commit, environment/config, timestamps, status, summaries |
| evidence_artifacts | run ID, storage reference, size, checksum, artifact type, seed/trace metadata |
| property_evidence | links exact property version to run and verdict, scope, review state |
| generation_runs | model, prompt/schema revision, request ID, status, timestamps, source IDs, errors/cost metadata |
| protocols | versioned AI guidance and learning principles |

```mermaid
erDiagram
  ENGINEERING_ITEM ||--o{ ARTIFACT : contains
  ARTIFACT ||--o{ ARTIFACT_VERSION : versions
  ENGINEERING_ITEM ||--o{ ITEM_SOURCE : references
  SOURCE ||--o{ ITEM_SOURCE : linked
  SOURCE ||--o{ SOURCE_CHUNK : extracts
  CONVERSATION ||--o{ MESSAGE : contains
  CONVERSATION ||--o{ ITEM_CONVERSATION : linked
  ENGINEERING_ITEM ||--o{ ITEM_CONVERSATION : discusses
  ENGINEERING_ITEM ||--o{ PROPERTY : specifies
  ENGINEERING_ITEM ||--o{ EXPERIMENT_ITEM : investigates
  EXPERIMENT ||--o{ EXPERIMENT_ITEM : relates
  EXPERIMENT ||--o{ EXPERIMENT_RUN : executes
  EXPERIMENT_RUN ||--o{ EVIDENCE_ARTIFACT : produces
  PROPERTY ||--o{ PROPERTY_EVIDENCE : supported_by
  EXPERIMENT_RUN ||--o{ PROPERTY_EVIDENCE : reports
  ENGINEERING_ITEM ||--o{ ITEM_PROJECT : links
  PROJECT ||--o{ ITEM_PROJECT : implements
```

This is a logical model, not a requirement to create every table in the first hour. A first vertical slice can implement users, sources/chunks, conversations/messages, items, artifacts/versions, proposals and linked experiment briefs. Add the richer evidence tables when the workflow needs them. Preserve exact versions and foreign keys from the beginning.

## 11. API offering (illustrative)

Use authenticated server routes or server actions with equivalent contracts. A separate networked Go backend is unnecessary. All routes enforce ownership; public IDs are not authorization. IDs and request/response shapes below are proposed, not fixed until implementation review.

```http
POST   /api/sources/upload-intent
POST   /api/sources/:id/complete
GET    /api/sources/:id
POST   /api/sources/:id/extract
POST   /api/conversations
POST   /api/conversations/:id/messages
GET    /api/conversations/:id/messages
POST   /api/items
GET    /api/items/:id
PATCH  /api/items/:id
POST   /api/items/:id/links
POST   /api/items/:id/generate-artifact
GET    /api/artifacts/:id/versions
POST   /api/proposals/:id/accept
POST   /api/proposals/:id/reject
POST   /api/items/:id/experiments
GET    /api/experiments/:id/brief
POST   /api/items/:id/projects
GET    /api/items/:id/export
POST   /api/items/:id/synthesis
```

Later agent/runner API: `POST /api/experiments/:id/runs`, `POST /api/runs/:id/artifacts`, `POST /api/runs/:id/finalize`, `GET /api/mechanisms/:id`, `GET /api/items/:id/context`. Scope short-lived credentials or separate revocable tokens to the intended workspace/project/run; never expose owner tokens to runners. An optional MCP interface can wrap these contracts later, not replace them.

## 12. Evidence and reproducibility contract

Separate three kinds of evidence: published/source claims; proposed reasoning and predictions; measured observations from a real run. A learner assessment is not a substitute for system evidence. A passing simulation only applies to the modeled assumptions and tested histories. A benchmark needs workload and environment context, not just a throughput number.

Example run manifest (all values illustrative, not executed):

```json
{
  "schemaVersion": 1,
  "experimentId": "fencing-study",
  "specRevision": 2,
  "projectUrl": "https://github.com/example/systems-experiments",
  "commitSha": "<full commit SHA>",
  "runId": "<unique run ID>",
  "status": "completed",
  "environment": {"os": "Ubuntu", "cpu": "<measured host>", "goVersion": "<version>"},
  "configHash": "<sha256>",
  "workloadSeed": 123,
  "schedulerSeed": 456,
  "measurements": [{"metric": "accepted_stale_writes", "value": 0, "unit": "writes"}],
  "properties": [{"id": "S1", "revision": 2, "verdict": "pass", "scope": "tested histories only"}],
  "artifacts": [{"kind": "trace", "uri": "<private object reference>", "sha256": "<sha256>"}]
}
```

A run should also capture exact command, dependencies, binary/config versions, duration, workload distribution, fault schedule, sample count, errors, histograms/percentiles where relevant and replay instructions. For DST, inject clock, randomness, I/O, scheduler and faults into real protocol code; do not call uncontrolled goroutine scheduling deterministic. Preserve failing seeds and minimized histories. For property testing, use an independent model or oracle that does not reproduce the implementation under test. For liveness, state recovery/fairness assumptions and distinguish finite simulated deadlines from general eventual guarantees. For real-system tests, include provider contracts, multi-process faults, overload, recovery and actual resource telemetry as applicable.

Run results can initially be manually pasted/uploaded as JSON and reviewed; automated evidence ingestion and lab orchestration are later features. Large evidence files should be immutable, private and checksummed. Evidence summaries are queryable in PostgreSQL; raw artifacts can remain in a project or object storage with stable references. Implement bounded retention and explicit deletion policies. Never mark an experiment as executed because an agent wrote a plan.

## 13. Learning principles and evaluation

- Begin with the user's curiosity; do not schedule daily exercises or infer reading completion from a conversation. Preserve the existing reading catalog and explicit statuses.
- Offer Socratic questions and reference solutions as options, not a forced test. Let the user freely discuss and return to unfinished work.
- Use first-principles math (CPU cycles, cache/memory, allocation, syscalls, context switches, SSD latency/bandwidth/fsync, network RTT and throughput, object request latency, compression, coordination). Keep original reference values with source/date and environment; record lab/cloud measurements separately. Ask what would change the architecture if a value differs by 10×.
- Emphasize data flow, authority, concurrency, failure domains, resource bounds and observability inside architectural boxes. Prefer off-the-shelf engines where they meet requirements; build a custom mechanism when that is the learning target or a real gap.
- Compare baseline versus proposed optimization; predict, measure, explain discrepancy, refine intuition. E.g. reactive-query estimate of ten ideal CPU cores versus hypothetical 24 observed cores would motivate profiling, not prove the original hypothesis wrong by itself.
- Maintain a reusable mechanism catalog linking source claims, assumptions, applications, tradeoffs, failure modes, experiments and designs. Examples: fencing, group commit, backpressure, optimistic concurrency, immutable segments, reconciliation, admission control, dependency tracking, checkpoints, snapshots, quorum intersection.
- Distinguish exposure, self-reported understanding, demonstrated reasoning and implementation/test evidence. Only record learner-reviewed assessments; never invent proficiency percentages or mark a capability mastered based on AI-generated artifacts.
- Preserve domain diversity. A question about a reading need not turn into an object-storage architecture. Prefer mechanisms with transfer to different products and evidence-backed conclusions.

## 14. Security, reliability and practical deployment

V1 is a private personal app. Use explicit account allowlisting, secure session cookies, server-side authorization on every source/item/artifact/action, CSRF protections where relevant, scoped signed URLs for private files, MIME/size checks, safe filename handling, untrusted URL retrieval restrictions (including SSRF protection), and environment-managed secrets. Protect reading excerpts and raw artifacts from accidental public publication. Model provider calls may transmit selected private source excerpts; disclose this and allow user control. Do not upload secrets or employer-confidential material without authorization. AI proposals cannot grant permissions, run shell commands or execute external writes without a separate approved integration.

Use managed PostgreSQL connection pooling compatible with serverless concurrency and migration tooling. Keep credentials server-side. Back up PostgreSQL and object storage; test restoring exported content and metadata. Deleting an item should not delete a source shared with other items unless explicitly requested; handle referenced objects and orphan upload cleanup. Record errors and timing with structured logs, avoid logging prompts/attachments indiscriminately, and display provider failures/retries. Use per-request timeouts and bounded context/attachments. For long extraction or generation, start with explicit progress/retry in the app; move to a durable worker/job pattern only when provider execution limits or workload justify it. No periodic scheduled generation is required.

App correctness examples: accepted revisions are append-only and cannot be silently overwritten; an accepted proposal applies at most once against the intended base revision; one user's session cannot retrieve another's material; no success state is shown without a persisted result; all evidence refers to a specific property/spec/run revision. Conditional liveness: if the model or extraction service recovers and the user retries, a failed operation can eventually complete without duplicating durable records. Test these with route-level authorization, transaction/concurrency tests, schema validation, retry/idempotency tests and end-to-end browser tests.

## 15. Migration from the existing notebook

Source: [systems-engineering-notebook](https://github.com/nickstrad/systems-engineering-notebook), particularly `design/README.md`, `design/schema.json`, `design/url-shortener.json`, `reading/books.json` and the other reading catalogs, `engineering/learning-scope.md`, `AGENTS.md`, and relevant notes. The earlier event-ledger design was created on PR #1; verify the latest branch and PR state before import. Preserve the current catalog's confirmed reading statuses, dates, source links, scores where useful and provenance; do not infer reading changes.

Migration plan:

1. Inspect current repo structure and pin the exact revision(s) being imported. Export a backup and count records.
2. Port the existing design schemas, semantic validators and React renderers into the app with fixtures from original data. Maintain legacy schema support.
3. Import readings and notes, design tutorials as Engineering Items with accepted/imported artifact versions, and learning instructions as versioned protocols. Record original relative path, commit SHA, import hash and source URL. Preserve unresolved PR content as a separate imported draft only with explicit handling.
4. Make imports idempotent using source revision/path/hash or stable identifiers. Validate counts and representative renderings; flag malformed or duplicate records rather than discarding them. Never expose private readings to public repositories.
5. Verify the app's readback and export. After user approval, designate the app/PostgreSQL as canonical learning state. Leave notebook history intact as an archive; no bidirectional synchronization of mutable learning state.
6. Review existing automation workflows separately before retiring or redirecting anything. This specification does not modify or cancel any scheduled task or repository.

## 16. Implementation scope, priority and acceptance

### V1: one usable vertical slice

The first release is a working platform, not a collection of dashboards. Suggested sequence: scaffold Next.js and auth; configure PostgreSQL and migrations; add private object upload and source metadata; implement chat with durable messages and source retrieval; add create/resume Engineering Item; port existing structured renderer; add proposal acceptance and versioning; add design/property/experiment brief generation; add manual repo link and evidence import; export Markdown/JSON and review a synthesis. A minimal version could be scaffolded quickly with coding agents, but actual time depends on provider credentials, deployment and migration quality. Do not declare a polished complete platform based on scaffolding alone.

V1 acceptance walkthrough (manual end-to-end plus automated regression where possible):

- Authenticate with the allowed identity; an unauthorized identity cannot open an item or source.
- Upload one PDF/image or attach text/URL; see extraction status and a source-located answer. Reopen the original attachment. A failed extraction has a visible recovery path.
- Discuss a topic and refresh/reopen on a second browser/device; original messages remain in correct order.
- Convert the discussion into an Engineering Item; review proposed scope, verify source/conversation links and navigate back without losing context.
- Request a reference design containing a C4 diagram, estimator, tradeoffs and properties; render and exercise the widgets. Invalid generated blocks do not crash the app.
- Propose a revision, accept once, check version history; reject another proposal; concurrent stale edits cannot silently overwrite accepted state.
- Create and export an experiment brief with a hypothesis, oracle, property IDs, assumptions and acceptance criteria. Link a GitHub repo without creating one automatically.
- Import an illustrative or real evidence manifest with explicit provenance/status; link results to the exact version. Proposed/hypothetical evidence is never presented as measured.
- Review a synthesis, pause the item and reopen it; complete a study-only item without mandatory experiment/build.
- Export the item's structured records and source references; verify import/migration fixtures and backup/restore plan. No cron, daily assignments or required external ChatGPT step.

### Subsequent releases

| Release | Scope |
|---|---|
| V1 | Private conversation-to-item workflow, source grounding, typed artifacts, revision approval, study/synthesis, brief export, manual repo/evidence links. |
| V2 | Richer property/verification blocks, sequences/state machines, reusable mechanism catalog, full-text search and related-item exploration; better source retrieval and import tools. |
| V3 | Evidence API, scoped runner credentials, benchmark comparison, artifact manifests and cross-project validation dashboards; optional integration with home lab and coding agents. |
| V4 (optional) | More sophisticated protocol simulators, formal specification links (TLA+/Lean where appropriate), longitudinal learning assessments, MCP integration and automated project scaffolding on explicit request. |

### Coding-agent backlog from framework pain points

P0: durable app workflow, schema portability, typed block renderer, citations and approvals. P1: structured property and decision blocks, verification matrix and stable IDs, progressive-disclosure challenge, first-principles provenance. P2: sequence/state-machine blocks, predicted-versus-observed benchmark evidence, mechanism cross-linking and evolution triggers. P3: richer declarative failure simulators and agent/lab orchestration. Each addition needs schema fixtures, semantic validation, renderer tests and accessible fallback. No generic arbitrary widget scripting.

## 17. Explicit non-goals and open decisions

- No daily task, cron, automatic assignment, required pace or curriculum planner. Optional recommendations are on demand.
- No required new repository per conversation, reading or design. No mandatory full POC for every item.
- No custom distributed infrastructure for the learning app itself, unless later evidence justifies it. PostgreSQL is chosen for authoritative multi-device relational state, not for high throughput at personal scale.
- No claim of completed implementation, passing experiments, verified performance or formal correctness for the example systems. All example workloads/results are illustrative unless explicitly linked to real evidence.
- Open choices: final app/repository name; exact managed PostgreSQL/object-storage/model providers; auth implementation; source extraction/vision strategy and file limits; migration scope for old notes/PRs; how much reading history to import; export/retention policies; whether to enable external agent API in early releases. Confirm these in coding-agent planning without changing the core direction.
- Model API billing is separate from ChatGPT access. The app does not automatically inherit ChatGPT memory, web browsing, connected accounts or coding-agent access. Build authorized source retrieval and explicit integrations. Verify current vendor costs and execution limits before committing to a provider.

## 18. Handoff to coding agents

Treat this file as a product and architecture brief, not a complete database migration or exhaustive implementation spec. Inspect the existing notebook before proposing code; preserve its useful schema/renderer work rather than rewrite it unnecessarily. Design a narrow, end-to-end first release with a versioned data model, clear authority boundaries and reproducible acceptance tests. Ask the owner to approve material vendor/security choices and irreversible migration decisions. Keep implementation and raw evidence in appropriate repositories/storage. Return a working deployed private app only when verified; report blockers and incomplete acceptance gates explicitly.

**Success criterion:** A learner can start from a reading or original idea, discuss it with AI, preserve the discussion as an Engineering Item, generate and refine a source-grounded engineering artifact, optionally hand an experiment or POC to a coding agent, attach evidence, and record a transferable insight — all without external workflow coordination or a required daily schedule. The system is an exploration-driven platform, not a static design publishing tool.
