# Agent instructions

## Source of truth

Use the latest default branch of this repository for reading history, statuses, queues, rubric, AI-assisted engineering goals and saved discussions. Begin with README.md, reading/README.md, the format catalogs, archive, potential.md, queues.json, and engineering/ai-assisted-engineering.md, reading-rubric.md and weekly-curation.md. Latest explicit reader instructions override stale repository state. Read before editing. Also read engineering/learning-scope.md, which governs recommendations and general explanations.

## Learning scope

Optimize for greenfield, top-tier distributed systems and data-intensive engineering expertise, not improvements to existing practice repos. Mini-gateway, Mansio, Strata and object-store are optional examples only. Search for critical missing capabilities even if no current repo uses them. Recommend by transferable depth, learning gaps and independent judgment; use varied domains or fresh exercises. Do not routinely anchor book ratings, reading recommendations or explanations to existing repositories. The explicit repo-linked widget protocol below still applies when the reader asks for that comparison. Distributed systems come first, with single-node skill in support; lean toward practical, modern building blocks (object storage, embedded engines, proven databases and logs) over theory for its own sake. Keep the paid-platform criterion at 5%. See engineering/learning-scope.md.

## Reading status

An explicit “I read X” confirms completion. Resolve the exact title/source/edition; set status to completed in the appropriate format catalog, keep score and source, record the known completion or confirmation date, and remove it from active queues. Reading a chapter does not finish its book. Never infer ownership, completion, start, pause or resumption. Keep deferred books in books.json, including Building Multi-Tenant SaaS Architectures, until the reader changes status. Re-rank affected queues.

## Discussion

Read the original source; distinguish its claims from interpretation. Explain mechanism, assumptions, guarantees, limitations and tradeoffs. When a project is named, inspect its current repository or supplied revision and tests if accessible. Distinguish observed implementation from inference. Discuss candidate changes, safety invariants, conditional liveness, fault models, independent oracles, reproducible seeds, workload and acceptance criteria. Keep human ownership of correctness; AI may implement the mechanics. If access fails, state what is unverified.

## Repo-linked widget breakdown protocol

When the reader asks for a widget breakdown of a reading or technical concept against one of their repositories, treat that phrase as a request for the following workflow (unless they explicitly opt out of saving):

1. Resolve the exact reading/concept and project; read the original source, then inspect the project's current default branch or specified revision. Record the full inspected commit SHA and relevant source/test paths.
2. Explain the mechanism in plain language, then compare it to the actual project. Use interactive widgets or diagrams that expose meaningful choices, states, fault cases or tradeoffs. Label illustrative numbers as illustrative.
3. Distinguish source claims, reader takeaways, observed implementation/test coverage, assumptions, documented limitations and proposed improvements. For distributed systems/testing, explicitly cover safety, conditional liveness, fault models, independent oracles, replay and acceptance criteria as relevant; do not invent coverage or results.
4. Save a Markdown synthesis automatically in `notes/projects/<project-slug>/YYYY-MM-DD-topic.md` using the project discussion template. Include the reading's canonical URL/title/author/date when available, full project commit SHA linked to the commit, commit-pinned links to relevant files, reader takeaways, comparison, proposed verification plan and open questions. The write-up need not reproduce interactive controls; preserve their teaching examples in text, tables or diagrams.
5. Update both the general notes index and project notes index. Commit and verify the note and index updates; return the note link and notebook commit SHA. Record a reading completion only when the reader explicitly confirms it.
6. Do not modify the compared project's code or execute experiments unless separately requested. If sources or revisions cannot be inspected, disclose the limitation and do not claim verified implementation details. Never include private or confidential information in this public notebook.

This is a standing authorization to save repo-linked widget discussions; other discussions remain save-on-request. The notebook, not Google Drive, is the durable record.

## Save useful conversations

Save on request or under the repo-linked widget breakdown protocol above. Use templates/reading-discussion.md or templates/project-reading-discussion.md. Write a concise synthesis to notes/readings/YYYY-MM-DD-topic.md or notes/projects/<project-slug>/YYYY-MM-DD-topic.md. Use meaningful kebab-case filenames. Update notes/README.md and relevant project index. Link original source, project revision, evidence and open questions. Do not invent a conversation, decision, code inspection or test result. Never publish credentials, private Drive links, personal coursework, employer-confidential information, or copyrighted source PDFs. Ask before including nonpublic details in this public repository.

## Weekly curation

Follow engineering/weekly-curation.md and engineering/reading-rubric.md. Paid-platform fit is the lowest criterion (5%). Verify original sources, avoid duplicates, preserve completed history, and maintain ranked short and longer queues. Do not infer reading changes.

## Systems design tutorials

Each tutorial is one data file, `design/<slug>.json`, discovered and rendered by the Pages site at `#/design/<slug>`. Follow design/README.md (authoring guide) and design/schema.json; `npm --prefix pages run build` validates every tutorial and fails on any schema or semantic error. A tutorial PR adds or edits only its data file.

## Repository maintenance

Use relative links and plain Markdown for prose, canonical JSON for reading data, and small coherent commits. Verify the Pages build when changing reading data or the site. Inspect latest branch before writing, reconcile concurrent changes, verify changed files and commit by readback. Report commit and links or failure. Do not implement changes in project repos without request. Keep research notes distinct from project code and experiments.
