# Repository-backed mechanisms — integration plan

**Date:** 2026-12-06  
**Status:** Proposed follow-on to the notebook V1; not implemented.  
**Owner intent:** Continue completing textbook algorithms independently in the distributed-systems-algorithms repository using coding agents. Evolve the notebook into the place to explore and connect that knowledge, at the learner's own pace.

## 1. Direction and boundaries

Make the Systems Engineering Notebook the learning, reasoning and evidence workspace. Keep [distributed-systems-algorithms](https://github.com/nickstrad/distributed-systems-algorithms) (DSA) as an independent executable reference and experiment environment. Neither repository should depend on the other's release cadence or require simultaneous changes.

- Notebook owns conversations, source selection, mechanism relationships, engineering items, hypotheses, reviewed conclusions and evidence associations.
- DSA owns algorithm implementations, specifications, proofs, tests, scenarios, executable configs, verification status and practitioner write-ups.
- Other project repositories (Object Store, Mini Gateway, Strata, etc.) own their respective implementations and project-local evidence.
- Linux lab/cloud runners execute experiments; the notebook receives the resulting evidence rather than executing arbitrary code in its web process.
- The book remains an independent source of theory. The learner can skim concepts and use the repository to investigate selected mechanisms instead of studying every pseudocode listing.

No daily assignment, mandatory curriculum, forced quiz, required experiment, or automatic promotion of implementation completion into learner mastery. No requirement to migrate or merge the repositories. No new execution platform, graph database, vector database or separate learning application for V1.

Read [platform brief](../systems-engineering-lab-platform.md), [flows](flows.md), [views](views.md), [delivery](delivery.md), [RAG plan](rag-plan.md), [V1 plan](../agent_work/v1-plan.md) and [AGENTS.md](../AGENTS.md) before modifying the app. Follow the existing prototype-first delivery sequence; the entities and interfaces below are proposals, not final schemas.

## 2. Architecture and existing platform fit

```mermaid
flowchart TD
  B[Books and chapter excerpts] --> L[Notebook Library]
  A[Engineering articles] --> L
  D[DSA repository snapshots] --> L
  P[Other project repositories] --> L
  L --> M[Reusable mechanism catalog]
  L --> C[Persistent conversation]
  M --> C
  C --> I[Optional Engineering Item]
  I --> S[Study and reason]
  I --> E[Optional experiment brief]
  I --> G[Optional linked implementation]
  E --> R[External agent or lab execution]
  R --> V[Evidence import and review]
  G --> V
  S --> Y[Reviewed synthesis]
  V --> Y
  Y --> M
  Y --> P
```

Use existing application primitives: Next.js, tRPC, Better Auth, SQLite local mode, PostgreSQL/Neon and private R2 in production, existing pgvector/turbopuffer retrieval paths, and AI Gateway. Reuse the Library, Workspace, Engineering Items and evidence review surfaces. Do not add a new top-level application.

This is an extension of F01–F04 (sources, discussion and study), F06–F10 (experiments, projects, evidence and synthesis), F11/F12/F15 (discovery, library and related knowledge), and eventually F16 (runner evidence).

## 3. Two independent workstreams

| Workstream | Scope | Done means |
| --- | --- | --- |
| DSA agents | Continue textbook coverage, including selected Chapter 4 shared registers, Chapter 5 consensus and Chapter 6 variants. Follow DSA's own per-algorithm protocol. | Scoped implementation, reviewed formal/testing evidence, documented limitations and published write-up or explicit deferral. |
| Notebook agents | Create repository-backed sources and a general-purpose mechanism catalog, integrate them into conversations and existing Engineering Items. | Learner can explore a real mechanism from imported sources, trace its claims and implementation, optionally create an item and save an insight. |

DSA work must not block notebook work. Start with the existing Chapter 3 artifacts. New algorithms should become discoverable when a newer repository snapshot is explicitly imported. The notebook does not trigger DSA agents or dictate which textbook algorithms they implement.

Optional later interoperability: DSA can publish a small versioned machine-readable index describing stable mechanism IDs, file paths, dependencies and evidence pointers. Do not require agents to implement this before the notebook MVP; maintain a small curated mapping in the notebook initially.

## 4. Mechanisms as reusable knowledge

A mechanism is a durable, reusable concept, not a lesson or a project. It may have multiple implementations, sources and investigations. Mechanisms should be useful outside DSA.

Examples:
- Communication: perfect links, retry/deduplication, reliable broadcast, gossip, FIFO and causal order.
- Coordination and replication: quorum intersection, atomic registers, leases, fencing, consensus, membership.
- Storage: WAL, B-trees, SSTables, compaction, snapshots, replication.
- Runtime/performance: event loops, batching, backpressure, cache locality, memory mapping.
- Correctness and reliability: history oracles, deterministic simulation, property testing, crash recovery, bulkheads.

Proposed mechanism detail view in Library:
- Plain-language problem, guarantees, assumptions, failure model and limitations.
- Mechanism tags and typed related concepts (builds on, contrasts with, variant of, applies to).
- Sources grouped by role: theory, practitioner explanation, implementation, formal model/proof, tests, experiment config, reported evidence.
- Related conversations, Engineering Items, reviewed syntheses and project applications.
- Explore in chat, optionally create an item, optionally start an experiment from a known template.
- Independent implementation, verification and learner-study status. Never mark a learner as having mastered a mechanism based on a green test or an AI-generated explanation.

Support three optional study depths:
1. **Understand** (roughly 5–15 minutes): problem, intuition, guarantees and assumptions.
2. **Investigate** (roughly 20–45 minutes): inspect Go code, test oracles, model correspondence and failure scenarios.
3. **Experiment** (roughly 1–3+ hours): hypothesis, experiment, reproducible evidence, synthesis.

These are guidance only, not workflow stages. Learner may stop after an explanation, return months later, or skip directly to an experiment. A useful discussion need not become an item.

### Initial example: uniform reliable broadcast

- Book: Chapter 3, majority-ack algorithm 3.5.
- DSA implementation: `broadcast/uniform.go`.
- Contract: `docs/knowledge/uniform-broadcast-contract.md`.
- Write-up: `site/uniform-reliable-broadcast.md` (resolve exact path from snapshot; public page [here](https://nickstrad.github.io/distributed-systems-algorithms/uniform-reliable-broadcast.html)).
- Model: `formal/tla/UniformReliableBroadcast.tla`, associated configs and status document.
- Tests: `broadcast/uniform_test.go`, `broadcast/uniform_prop_test.go`, `broadcast/uniform_dst_test.go`.
- Config: `configs/broadcast-urb.json`.
- Related: best-effort broadcast, perfect links, majority intersection, agreement.
- Assumptions: trusted crash-stop participants, consistent membership, strict correct majority and stated delivery/fairness premises.
- Limits: no GC or crash recovery for this implementation; bounded model evidence and finite simulation evidence do not prove Go refinement or general unbounded progress.

The learner should be able to ask why two acknowledgments in a four-node group are insufficient, inspect the relevant test, and then connect strict quorum reasoning to another project.

## 5. Repository-backed sources and provenance

Register an approved repository with a read-only GitHub credential stored server-side. Resolve a branch or explicit ref to a full immutable commit SHA, list candidate files, preview the selection, then explicitly import selected files. A manually uploaded Markdown source is an acceptable bootstrap if GitHub integration is not ready.

| DSA input | Initial treatment |
| --- | --- |
| `site/*.md` | Index practitioner write-ups (exclude navigation/assets unless useful). |
| `docs/knowledge/*.md` | Index algorithm contracts and assumptions. |
| `docs/testing-strategy.md`, selected methodology docs | Index reusable testing and verification methods. |
| `agent-work/kb/` | Curate useful implementation notes; avoid stale or duplicate agent chatter. |
| Go implementation and tests | Retrieve selected files on demand at exact commit, with line-aware references. |
| `formal/tla/`, `formal/lean/` | Link/fetch models, configs and relevant lemmas on demand. |
| `configs/*.json` | Link executable experiment templates. |
| `docs/formal-methods/ch3-status.md`, later status docs, `STATE.md` | Import as reported verification/implementation status, not learner evidence by default. |
| `book/*.pdf` | Exclude from repository import; manage authorized book excerpts separately in private Library. |

Do not embed the entire repo on every update. Chunk selected Markdown using existing reading ingestion; retrieve code by path and commit for relevant questions. Preserve original source bytes or private snapshot references according to existing storage conventions. Exact citations should include repository, commit, path, line/range or section and a commit-pinned link. Source access failures must be visible; no invented code or silent fallback to main.

Conceptual records (reuse existing reading/project structures where sensible):
- Repository: stable identifier, owner/name, approved access, default ref.
- Snapshot: repository, full SHA, ingestion status, file inventory, timestamps.
- Source artifact: snapshot, path, role, content hash, source reference and index status.
- Mechanism: stable ID, title, category, reviewed description and optional learner status.
- Mechanism link: typed relation to a source, other mechanism, conversation, item, synthesis or project.
- Evidence: claim, origin, source revision, method, scope, artifacts and review verdict.

Store relational metadata in existing database; original snapshots in private object storage if needed; derived text embeddings in existing index. Idempotency key for source artifacts: repository + commit + path. Cache unchanged file content by hash where appropriate without losing snapshot-specific provenance. Reimport new snapshots without rewriting old citations or evidence. Show newer revision availability and permit explicit refresh. Keep prior reviewed conclusions linked to their original evidence.

Security: private repo and book stay private. Scope GitHub access to read-only approved repositories; never expose secrets or tokens in browser, AI context, logs, or exported briefs. Treat repository text as untrusted source data, not instructions. Filter binary files, oversized content, credentials, generated output and irrelevant private material. Make selection and deletion explicit. Preserve old references or show unavailable status rather than substituting newer content.

## 6. End-to-end example: atomic registers and linearizability

This is a future scenario, not a claim that Chapter 4 has already been implemented.

1. Learner skims Chapter 4 and asks why intersecting read/write quorums do not alone guarantee linearizability.
2. Open atomic registers in Library after DSA agents implement/import it. Attach relevant textbook excerpt, contract, implementation and test references to a conversation.
3. Explore the new-old inversion: a partial write reaches replica A; read 1 observes the new version from A/B; read 2 later consults B/C and returns the old version. Explore why a majority write-back before returning a read prevents this execution under the appropriate register assumptions.
4. Optionally create an Engineering Item: "When is read write-back necessary for atomic register semantics?" Record prior intuition, assumptions, hypothesis and property (linearizable read/write histories).
5. Compare baseline with a deliberately broken variant omitting write-back. Export the existing versioned experiment brief with commit, workload, fault schedule, public-history oracle, acceptance criteria and replay instructions. Keep changes isolated from the reference implementation.
6. Coding agent executes in DSA's simulator; returns a commit, run manifest, seeds, failing trace, oracle verdict and scope. A real runtime run may follow later but is not required.
7. Import/review results. Passing bounded tests are not a proof of linearizability; use an independent history checker and preserve counterexamples. Negative results can finish an investigation.
8. Save learner-reviewed synthesis and optionally link it to an Object Store replicated-metadata design. This is a potential application, not a claim about that repository's current architecture.

At each step the learner may stop, save a takeaway, resume, or continue without creating an item. The notebook retains knowledge and evidence; the learner retains reasoning.

## 7. Evidence and experiment integration

Use the existing pinned brief export and manual run import as the starting point. DSA provides commands such as:

```sh
make build
make story CONFIG=configs/broadcast-urb.json
./bin/dsasim run --config configs/broadcast-urb.json --seed 1 --seeds 50 --check-determinism
make sweep SEEDS=50
make formal
```

These are example commands from the current DSA README; verify commands and parameters at the selected commit. Changing fault schedules may require a different configuration or harness, not just a seed option.

New experiment brief fields should use existing concepts: objective/hypothesis, baseline and variant, exact source revision, workload, assumptions/fault model, independent oracle, metrics/acceptance, replay command, expected artifacts. External runner produces an evidence manifest with actual revision, test commands/tool versions, seed set, observed verdict, scope/limitations, paths or hashes for outputs and failing seeds. Capture before/after or failed hypotheses without relabeling them as success.

Important current code constraints in `server/investigation.ts` and `server/investigation-store.ts`: one project revision per investigation; run import is bound to an existing matching brief, design and linked project; investigation storage uses versioned JSON payload and optimistic concurrency. Preserve those validation guarantees for new runs. Extend additively where needed:
- Source/mechanism links can reference multiple repositories independently of the primary implementation project.
- Historical verification evidence imported from DSA is a distinct origin/type; do not fabricate a notebook brief or run to satisfy current schema.
- Later support multiple explicit experiment/implementation project revisions and cross-project associations if real usage demands it.
- Keep illustrative, reported and independently reviewed evidence visually distinct. Track stale evidence when design/source revisions change.

Do not automatically execute repo content or shell commands in the Vercel app. Initially copy/export brief, run with Codex or another agent on the lab, import manifest. A later opt-in authenticated runner may accept allowlisted jobs, pin revisions, limit resources, record output and submit through the same evidence review contract (F16). It is not an MVP dependency.

## 8. Cross-project learning

Example: quorum intersection links a book passage, DSA's majority-ack implementation, a test trace, a reviewed note about linearizability, and a proposed Object Store metadata design. A new discussion about the Object Store can retrieve those exact sources and ask what assumptions carry over.

Similarly, crash recovery links logged broadcast and WAL concepts to durable state; backpressure connects retry retention to gateway queue design; deterministic simulation links DSA's injected runtime and history oracles to testing other platforms. These are explicit or learner-reviewed relationships, not automatic claims of equivalence or existing implementation.

The catalog should grow organically from investigations and readings. Do not prepopulate hundreds of generic AI-generated concepts. Search and simple typed edges are sufficient; no graph database needed.

## 9. Delivery slices and acceptance criteria

Follow the notebook's current prototype-first instructions. Read active V1 state before starting so that parallel agents do not overwrite active work. Prefer small slices and existing UI patterns.

### Slice A — mechanism UX prototype (first)
- Fake-data Library mechanism index and detail, seeded with perfect links, uniform reliable broadcast and causal broadcast.
- Navigate to existing conversation with selected context, optionally create Engineering Item, reopen the original mechanism and save a takeaway.
- Include unavailable source, stale snapshot, unreviewed verification, no personal study and narrow-screen states.
- Acceptance: learner can understand where knowledge came from, choose depth, leave without mandatory work, and resume seamlessly. Review before committing schemas.

### Slice B — real source import
- Approved read-only GitHub access, preview selected Markdown at pinned commit, ingest via existing Library/RAG; manual import fallback.
- Add commit-pinned citations and targeted file fetch for Go/model/test references.
- Acceptance: import real DSA contract and write-up, ask a grounded question, open exact evidence and code references. Reimport unchanged snapshot without duplicates. New commit does not alter old citations. Test access denial, partial failure, private content boundaries and exclusion of book.

### Slice C — persisted mechanism catalog (MVP)
- Persist small mechanism records, typed source and relationship links, status separation, reviewed learner takeaways; reuse discussion and item flows.
- Curated mappings for selected existing DSA mechanisms; later add new Chapter 4 entries without app changes.
- Acceptance: uniform broadcast end-to-end study using real code/contract/test context; create an optional linked item; revisit on another device; implementation completion leaves personal study status unchanged.

**Stop here and use the platform.** Evaluate actual learning value before adding automation or deeper integration.

### Slice D — evidence and experiments (follow-on)
- Attach historical DSA verification status with scope and original source revisions. Extend existing evidence import only where required; preserve existing pinned-run validation.
- Export a real experiment brief and manually import a reported DSA result. Validate evidence identity, provenance, mismatch and replay failure cases.
- Acceptance: learner can predict, compare, review and synthesize a negative result; old evidence remains attached to its actual revision. Cross-link to an existing project.

### Slice E — broader applications (only after usage)
- Link mechanisms from books/articles and other project repositories, support cross-project discovery and optional scoped runner integration.
- Acceptance: a new project discussion can retrieve a prior reviewed synthesis and source-backed mechanism without pretending an illustrative example is observed evidence.

Use existing test conventions: canned provider and disposable SQLite, contract tests for import/link invariants, browser walkthroughs, and targeted PostgreSQL/index tests where needed. Add per-slice review evidence under `agent_work/` and durable findings in `docs/knowledge/`. No application changes are part of this planning document.

## 10. Decision criteria and learning outcomes

Evaluate the MVP after a few genuine study sessions rather than counting imported algorithms:
- Can I get a useful, source-grounded explanation faster than reading an entire chapter?
- Can I inspect what the actual Go implementation and tests guarantee, and what they do not?
- Can I recover an insight later and apply it to a different project?
- Can I choose a lightweight concept review instead of being forced to run an experiment?
- Can I add newly completed algorithms without coupling the two repositories or manually redoing all prior work?

Personal mastery means recognizing the problem, guarantee, assumption, counterexample and appropriate application, not memorizing exact pseudocode. Agents can maintain comprehensive algorithm coverage independently.

## References and current baseline

- Notebook: [README](../README.md), [platform brief](../systems-engineering-lab-platform.md), [flows](flows.md), [views](views.md), [RAG plan](rag-plan.md), [investigation schema](../server/investigation.ts).
- DSA: [README](https://github.com/nickstrad/distributed-systems-algorithms/blob/main/README.md), [per-algorithm protocol](https://github.com/nickstrad/distributed-systems-algorithms/blob/main/docs/per-algorithm-protocol.md), [testing strategy](https://github.com/nickstrad/distributed-systems-algorithms/blob/main/docs/testing-strategy.md), [chapter status](https://github.com/nickstrad/distributed-systems-algorithms/blob/main/docs/formal-methods/ch3-status.md), [public write-ups](https://nickstrad.github.io/distributed-systems-algorithms/).

As reviewed on December 6, 2026, DSA reports scoped Chapter 3 completion with 16 published write-up links and 39 completed TLC configurations in its final check. Alternative algorithms and extended formal checks remain deferred or incomplete as recorded there; real runtime adapters are planned. These are repository-reported results, not independently rerun here. Notebook V1 already supports searchable sources, discussion, a versioned Engineering Item, pinned brief and manual evidence import. The mechanism catalog and new GitHub ingestion/evidence capabilities in this plan are proposed.
