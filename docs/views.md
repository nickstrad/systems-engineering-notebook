# View inventory

Proposed navigation for the [supported flows](flows.md). Panels and dialogs can share an existing page when the learner benefits from retaining context.

The prototype can use `/workspace` for conversations, `/items` for Engineering Items, `/library` for readings and sources, `/lab` for experiments and projects, and `/settings` for account and data management. Give conversations, item tabs, sources and runs direct links so a learner can return to the relevant context.

| Surface | View or interaction | What the learner sees and does | Flows |
| --- | --- | --- | --- |
| Access | Sign-in and access recovery | Enter the owner email and password, resume after expiration, see denied access or sign out. | F13 |
| Workspace | Conversation index and new-thread start | Start blank or from a source. Search and resume prior threads, including threads without items. | F01, F11 |
| Workspace | Conversation detail | Ask questions and read answers, follow citations, retry a failed turn, and save a takeaway in the thread. Optional inline exercises reveal hints and reasoning on request. Create an item when deeper work is useful. | F01, F02, F03, F04 |
| Shared | Add source or choose existing source | Upload or link a source, preview it, see import/extraction progress, retry or enter text manually. | F01, F02, F12 |
| Shared | Source and citation inspector | View original file or captured text, location, excerpt, provenance and links to related work. Close it to return to the prior context. | F01, F02, F04, F11, F12 |
| Engineering Items | Item index | Search by objective or title, filter by kind and lifecycle, open paused or archived work, and create a blank item. | F03, F10, F11 |
| Engineering Items | Item creation review | Edit title, objective, scope, kind, proposed sources, conversation and next actions. Accept or cancel. | F03 |
| Engineering Items | Item shell and Discuss tab | See objective, links and separate work statuses. Continue a linked discussion, switch threads, or start another. Pause, resume or archive from the item menu. | F01, F03, F04, F10, F11 |
| Engineering Items | Design tab | Read a versioned design with requirements, workload, estimates, architecture and tradeoffs. View source citations and interactive diagrams. | F04, F05 |
| Engineering Items | Properties tab | Browse safety, conditional liveness and resource contracts. Inspect assumptions, independent oracles, verification plans and exact-version evidence. | F05, F07, F09 |
| Engineering Items | Experiments tab | List linked briefs and runs, start an experiment, and open the detailed Lab view in item context. | F06, F07 |
| Engineering Items | Build tab | Review promotion, implementation brief, repository and commit, acceptance gates, runbooks and operational limits. | F08, F09 |
| Engineering Items | Synthesis tab | Edit and review corrected intuition, lessons, sources, results and unresolved questions. Reopen a prior synthesis revision. | F04, F10 |
| Shared | Proposal comparison and version history | Compare base, accepted and proposed content. Edit, approve or reject. Inspect history and recover when the base revision is stale. | F05, F06, F08, F10, F13 |
| Shared | AI-generated interactive content | Render app-supported components configured by the model in chat and artifacts, including diagrams, steppers, estimators, and optional hints or answers. Show units, provenance and an accessible fallback. Later add richer sequence, state-machine and bounded failure simulations. | F04, F05, F09 |
| Library | Reading catalog and record detail | Browse queues, formats, reserve and history. Inspect original links, confirmed dates and scores. Explicitly update status or reorder queues. | F11, F12, F14 |
| Library | Source list and detail | Find originals, processing status, extracted passages and linked discussions or items. | F02, F11, F12 |
| Library | Mechanism and reference-value list and detail | Later, browse definitions, assumptions, examples, units, sources and links to uses or measurements. | F15 |
| Lab | Experiment, project and run index | Browse standalone and item-linked work. Filter by review status or unresolved failure and open a specific record. | F06, F07, F08, F09, F11 |
| Lab | Experiment brief detail and editor | Edit and review the hypothesis, workload, baseline, oracle, acceptance criteria and replay plan. Export a pinned revision. | F06 |
| Lab | Project link and implementation-package review | Set repository and commit, inspect the export contents and source revisions, and confirm the handoff. | F08 |
| Lab | Evidence import review | Attach or paste a manifest, review artifacts and checksums, confirm provenance, match the exact revisions and resolve duplicates or validation errors. | F07, F09 |
| Lab | Run detail and evidence comparison | Compare the tested prediction, baselines and observations. Keep an illustrative fixture’s hypothesis separate from the learner’s saved brief. Inspect environments, logs, seeds and replay instructions. Review evidence and update each relevant verdict. | F07, F09, F16 |
| Settings | Account, AI and instructions | Review access and provider preferences, inspect what selected context is sent, and edit or review versions of AI guidance. | F01, F13 |
| Settings | Import, export and data management | Preview catalog/notes import, see counts and errors, select export scope, and review the impact of deleting shared or linked material. | F12, F14 |
| Lab / Settings | Runner access and submission history | Later, inspect submissions, grant or revoke scoped access and compare benchmark runs. | F16 |

## Layout and states

- Desktop uses conversation and artifact panels side by side in an item workspace. On iPad and narrow screens, tabs switch between those panels and retain title, selection, input and navigation context.
- Each data view needs populated, empty, loading and recoverable error states as applicable. Test empty collections separately from searches with zero results. Include unavailable source and expired session examples where they affect the path.
- Reviews show the exact artifact, property or run being changed and whether the operation has completed. Inline controls need keyboard access, clear focus and a textual reading path.

## Prototype walkthroughs

See the [vertical slices](vertical-slices.md) for the implemented fake-data paths and device checks. Use these walkthroughs to extend fixture coverage before settling schemas.

1. **Study only.** Start from a broadcast reading. Open a cited passage, reveal a hint and reasoning, review a synthesis, pause the item and resume it. Keep a second conversation without an item.
2. **Design revision.** Open a design with a diagram and estimator. Accept a revision, reject another proposal, then resolve a stale proposal and inspect the prior accepted version. Repeat the navigation on a narrow layout with a chat draft in progress.
3. **Experiment.** Export a fencing experiment brief and import a fake run with a failing seed. Review it as a completed experiment with a failed hypothesis, then revise a property and find the now-stale evidence from its new revision.
4. **POC.** Link a repository and exact revision. Inspect passing, failing and unassessed gates for an implemented POC and return to the specific run from a gate. Review the operational limits separately.
5. **Library and recovery.** Recover a failed source extraction with pasted text, reopen its citation, confirm a reading-status change and preview a duplicate import. Reopen work after session expiration and retry an interrupted model turn.

The first review should answer whether each action has a clear entry point, whether users can predict what the action saves, and whether they can return to their prior context. Iterate the fake-data views against those questions before designing storage or API contracts.
