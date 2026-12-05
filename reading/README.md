# Reading data

The [reading site](https://nickstrad.github.io/systems-engineering-notebook/) displays the JSON in this directory. GitHub Actions rebuilds it whenever the reading data or site changes on `main`.

| File | Records |
| --- | --- |
| [books.json](books.json) | Books, including current, completed, deferred and potential titles |
| [blogs.json](blogs.json) | Blogs, engineering write-ups, docs and selected chapters |
| [papers.json](papers.json) | Research papers |
| [archive.json](archive.json) | Removed books and the reason each was cut |
| [queues.json](queues.json) | Ordered IDs for the long and short queues |
| [potential.md](../potential.md) | Entry point for the cross-format reading reserve |

Each record has one stable `id`, a `title`, a `kind` and a `status`. Use `candidate` for a curated item, `potential` for the reserve and `archived` for a cut. Only the reader confirms `reading`, `deferred` or `completed`. Keep confirmed reading in its format catalog. Use `completedOn` for a known completion date and `confirmedOn` when only the date of confirmation is known.

Use `source` for the original public URL and `summary` for the mechanism or takeaway. For new recommendations include a reading estimate in `minutes` and describe the human `decision`, the mechanics to delegate to `ai` and the independent `evidence` to check. Record six rubric dimensions as `ratings` and their weighted total as `score`. Historical ratings and confirmation details are preserved. Reassessed entries retain prior ratings in `previousScore` and `previousRatings`. Unidentified or unscored items can omit ratings.

To change the reading order, edit the ID arrays in `queues.json`. To confirm completion, edit the row in its catalog, record the known date and remove its ID from the queue. To archive a book, move its row to `archive.json`, set `status` to `archived`, record the `reason` and remove its queue reference. See the [rubric](../engineering/reading-rubric.md) and [curation workflow](../engineering/weekly-curation.md).

## December 2026 re-rank

The completed history shows substantial OS, Go, logging, distributed design and testing work. The previous short queue concentrated on simulation and testing. The new long queue opens with serializability and concurrency control, then event-time and stateful streaming, queueing and capacity, and analytical query plans. Performance measurement, recovery, transport and verification follow. The current distributed programming book comes first.

The short queue starts with a transaction-history oracle, then uses a stream-processing model and a query optimizer study to broaden the next few sessions. Fan-out latency, spilling under a memory limit, incremental view maintenance, NUMA-aware scheduling and congestion control cover different mechanisms. Crash consistency, metastable failures, property-based testing, specifications and Go diagnostics keep correctness and production evidence in the sequence.

Queue order is an editorial decision based on prerequisites, breadth and next-session value. The catalogs display rubric fit. For example, queueing theory earns the highest book score, while the transaction text follows the active book to connect distributed safety reasoning to serializability. Candidate sources were reviewed for scope. Book judgments draw on contents and available excerpts.

The archive contains seven historical removals and five cuts from this pass. Introductory testing overlap accounts for three. Database Indexing and Production SQLite give way to primary material with broader transfer. The archive records each rationale.

Firecracker MicroVMs returned to Potential because the reader highlighted Firecracker’s use across stateless database compute, serverless functions and general-purpose sandboxes. The comparison with V8 isolates gives the reading a concrete architecture question about where to put the isolation boundary. The book’s depth remains provisional. [Aurora DSQL paper](https://arxiv.org/abs/2607.13276) · [AWS Lambda](https://aws.amazon.com/blogs/aws/run-isolated-sandboxes-with-full-lifecycle-control-aws-lambda-introduces-microvms/) · [Vercel Sandbox](https://vercel.com/docs/sandbox) · [Cloudflare Workers](https://developers.cloudflare.com/workers/reference/security-model/) · [Convex engineering](https://stack.convex.dev/horizontally-scaling-functions)

## December 2026 trim

The reader judged the re-rank too ambitious, and a review agreed. The long queue held 11 mostly graduate-length texts, fifteen unread books scored 92 or higher, and the specialist intake still carried titles justified by one Convex-style study. The long queue now holds six books: Database Internals, Concurrency Control and Recovery, Streaming Systems, Systems Performance, Performance Modeling and Property-Based Testing with PropEr.

Twenty-two books moved to the archive, each with its reason: surplus transaction and model-checking textbooks, Rust-, runtime- and search-specific titles from the specialist intake, overlapping build books and references. Seven candidates moved to Potential for selective chapters. Their scores are unchanged and remain estimates under the earlier framing.

Smaller sources replace them. PostgreSQL 14 Internals and TCP Congestion Control: A Systems Approach are candidates. Architecture of a Database System and Learn TLA+ joined the short queue. Database Design and Implementation, Latency, Performance Analysis and Tuning on Modern CPUs and the Firecracker NSDI paper are in Potential. Ratings for the additions draw on publisher contents and reviews, not a full reading.

Chunk Management and Balancing stays in Potential, re-rated from 78 to 63 after the reader supplied a text sample. The sample reads as a survey; no independent listing of the book was found.

## December 2026 distributed and object-storage re-rank

The reader clarified the goal: distributed systems depth first, single-node skill alongside it, and a practical lean toward composing platforms from proven parts. The trim above had tilted toward single-node database internals and left no distributed book after the current one. The catalog also held no primary reading on consensus or object-storage-native design.

The long queue now alternates. DDIA 2nd edition leads because the authors reworked it around object storage and the control, data and compute plane split. Database Internals, Patterns of Distributed Systems, PostgreSQL 14 Internals, Streaming Systems, Systems Performance and Property-Based Testing follow. Concurrency Control and Recovery closes the queue as the one theory text. Performance Modeling moved to Potential, and Replication: Theory and Practice returned there from the archive.

The short queue opens with Raft, the SlateDB design docs and How Convex Works. It then mixes production designs (FoundationDB, Aurora DSQL, S3, turbopuffer, SQLite in Durable Objects, Redpanda, WarpStream, Firecracker) with independent evidence (Elle, Jepsen on Redpanda, the S3 ShardStore validation paper). Eleven earlier short reads moved to Potential. Litestream, DuckLake, Delta Lake, Restate and OpenData are in Potential.

The MIT 6.5840 labs are a candidate outside the queues, as the hands-on companion in Go. Redpanda’s R2 post is in Potential as a reader interest, for how it uses TLA+, Lean and deterministic simulation testing to push AI-driven development. Ratings for all additions come from the sources’ own descriptions, several of them vendor-written, not from a full reading.
