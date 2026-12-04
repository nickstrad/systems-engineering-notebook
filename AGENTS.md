# Agent instructions

## Source of truth

Use the latest default branch of this repository for reading history, statuses, queues, rubric, AI-assisted engineering goals and saved discussions. Begin with README.md, reading/current.md, both queues, book-catalog.md, both completed lists, and engineering/ai-assisted-engineering.md, reading-rubric.md and weekly-curation.md. Latest explicit reader instructions override stale repository state. Read before editing.

## Reading status

An explicit “I read X” confirms completion. Resolve the exact title/source/edition; move the item to the appropriate completed file, keep score and source, record confirmed date, and remove it from active queues and uncompleted catalog. Reading a chapter does not finish its book. Never infer ownership, completion, start, pause or resumption. Keep deferred books, including Building Multi-Tenant SaaS Architectures, until the reader changes status. Re-rank affected queues.

## Discussion

Read the original source; distinguish its claims from interpretation. Explain mechanism, assumptions, guarantees, limitations and tradeoffs. When a project is named, inspect its current repository or supplied revision and tests if accessible. Distinguish observed implementation from inference. Discuss candidate changes, safety invariants, conditional liveness, fault models, independent oracles, reproducible seeds, workload and acceptance criteria. Keep human ownership of correctness; AI may implement the mechanics. If access fails, state what is unverified.

## Save useful conversations

Only save on request. Use templates/reading-discussion.md or templates/project-reading-discussion.md. Write a concise synthesis to notes/readings/YYYY-MM-DD-topic.md or notes/projects/<project-slug>/YYYY-MM-DD-topic.md. Use meaningful kebab-case filenames. Update notes/README.md and relevant project index. Link original source, project revision, evidence and open questions. Do not invent a conversation, decision, code inspection or test result. Never publish credentials, private Drive links, personal coursework, employer-confidential information, or copyrighted source PDFs. Ask before including nonpublic details in this public repository.

## Weekly curation

Follow engineering/weekly-curation.md and engineering/reading-rubric.md. Paid-platform fit is the lowest criterion (5%). Verify original sources, avoid duplicates, preserve completed history, and maintain ranked short and longer queues. Do not infer reading changes.

## Repository maintenance

Use relative links, plain Markdown and small coherent commits. Inspect latest branch before writing, reconcile concurrent changes, verify changed files and commit by readback. Report commit and links or failure. Do not implement changes in project repos without request. Keep research notes distinct from project code and experiments.
