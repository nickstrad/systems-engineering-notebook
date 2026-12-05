# Potential books

Research date: **5 December 2026**.

Twenty specialist books for potential addition to the notebook, drawn from research into the skills needed for Convex-type work: building a reactive, realtime backend platform. The research used the [Convex founders AMA transcript](https://youtu.be/E01Uv8MPeJQ) and the [convex-backend source](https://github.com/get-convex/convex-backend/tree/f8e8c1448f147124fe5331d7afb1b09d48b7e9cb). Book-to-skill matches and ranks are research judgments.

Each entry preserves its N01–N20 report ID and its rank in the combined ranking of **81 records** (20 new books plus 61 existing notebook records). Ranks measure directness and depth for building a Convex-like platform; they are separate from the notebook's reading-rubric scores and reading order. These are candidates and specialist references; no ownership or reading status is implied.

## Candidates

N01 — **[Concurrency Control and Recovery in Database Systems](https://www.microsoft.com/en-us/research/people/philbe/book/)** — Philip A. Bernstein, Vassos Hadzilacos and Nathan Goodman. **Combined rank: 1/81.** Serializability, concurrency-control protocols, multiversion and replicated-data correctness, and recovery. The closest conceptual match to reasoning about OCC validation, conflicting read ranges and recovery guarantees. Older examples; the correctness arguments remain useful.

N02 — **[Transactional Information Systems: Theory, Algorithms, and the Practice of Concurrency Control and Recovery](https://www.sciencedirect.com/book/9781558605084/transactional-information-systems)** — Gerhard Weikum and Gottfried Vossen. **Combined rank: 2/81.** Detailed transaction models, concurrency control, recovery and distributed coordination. Fits engineers designing transaction behavior and its interaction with failures; a deeper alternative or reference alongside N01, with substantial overlap.

N03 — **[Transaction Processing: Concepts and Techniques](https://www.educate.elsevier.com/book/details/9780080519555)** — Jim Gray and Andreas Reuter. **Combined rank: 3/81.** Implementing transaction managers, WAL, redo/undo, checkpoints, buffer management and transactional access paths. Particularly useful for the AMA's logging and B-tree discussion. Historical platform material warrants selective reading.

N04 — **[More Modern B-Tree Techniques](https://www.nowpublishers.com/article/DownloadSummary/DBS-070#page=9)** — Goetz Graefe. **Combined rank: 4/81.** Insertion-optimized indexing, including LSM-trees and stepped-merge forests. A narrow match to update-heavy storage and write/read tradeoffs. A 2024 monograph, ISBN **978-1-63828-373-7**; complements the earlier *Modern B-Tree Techniques*.

N05 — **[Algorithms and Data Structures for External Memory](https://www.nowpublishers.com/article/DownloadSummary/TCS-014#page=6)** — Jeffrey Scott Vitter. **Combined rank: 9/81.** Designing indexes, sorting and buffered algorithms around block I/O and locality. Teaches how to reason about storage costs beyond CPU complexity. Book-length monograph, ISBN **978-1-60198-106-6**; adapt hardware assumptions to modern storage.

N06 — **[Rust Atomics and Locks](https://www.oreilly.com/library/view/rust-atomics-and/9781098119430/)** — Mara Bos. **Combined rank: 7/81.** Atomic memory ordering, synchronization, mutexes, condition variables and implementing primitives. Direct preparation for the backend's shared state, subscription workers and contention-sensitive Rust code.

N07 — **[Rust for Rustaceans: Idiomatic Programming for Experienced Developers](https://nostarch.com/rust-rustaceans)** — Jon Gjengset. **Combined rank: 10/81.** Ownership, type layout, traits, unsafe code, asynchrony, FFI and library design. Fits maintaining a large Rust backend and designing sound boundaries between runtime, database and components; assumes basic Rust proficiency.

N08 — **[Async Rust](https://www.oreilly.com/library/view/async-rust/9781098149086/)** — Maxwell Flitton and Caroline Morton. **Combined rank: 11/81.** Futures, pinning, wakeups, async queues, executors and actors. Closely maps to function execution, subscription fan-out and asynchronous work coordination. Runtime examples need normal version checks before use.

N09 — **[Functional Reactive Programming](https://www.manning.com/books/functional-reactive-programming)** — Stephen Blackheath and Anthony Jones. **Combined rank: 12/81.** Streams, cells, dependency propagation and coherent event updates. Useful for understanding reactive evaluation and avoiding inconsistent intermediate observations. Its examples and libraries are not Convex's database protocol.

N10 — **[Streaming Systems](https://www.oreilly.com/library/view/streaming-systems/9781491983867/)** — Tyler Akidau, Slava Chernyak and Reuven Lax. **Combined rank: 13/81.** Event time, watermarks, triggers, state and stream/table relationships. Fits incremental derived state and the AMA's planned realtime analytics. Stream-processing watermarks must not be conflated with database version-retention low watermarks.

N11 — **[Stream Processing with Apache Flink](https://www.oreilly.com/library/view/stream-processing-with/9781491974285/colophon01.html)** — Fabian Hueske and Vasiliki Kalavri. **Combined rank: 14/81.** Stateful dataflow, timers, checkpointing and recoverable streaming applications. Makes streaming state and recovery concrete. Useful transfer to reactive infrastructure and analytics; Flink application programming is not Convex engine implementation.

N12 — **[Specifying Systems: The TLA+ Language and Tools for Hardware and Software Engineers](https://lamport.azurewebsites.net/tla/book.html)** — Leslie Lamport. **Combined rank: 18/81.** State-machine specifications, invariants, fairness, liveness and TLC checking. Fits commit/snapshot ordering, job-state transitions and subscription progress under explicitly stated failures. A checked model still needs implementation-level tests.

N13 — **[Purely Functional Data Structures](https://assets.cambridge.org/97805216/63502/excerpt/9780521663502_excerpt.pdf)** — Chris Okasaki. **Combined rank: 20/81.** Persistent trees and queues, structural sharing, amortization and lazy scheduling. Useful for retaining immutable versions and cheap in-memory views. Persistence here means preserving earlier data-structure versions, not disk durability or a complete VM snapshot mechanism.

N14 — **[WebAssembly: The Definitive Guide](https://www.oreilly.com/library/view/webassembly-the-definitive/9781492089834/)** — Brian Sletten. **Combined rank: 21/81.** Wasm modules, linear memory, execution environments and language interoperability. Fits the AMA's proposed runtime and Rust-component direction. Foundation material; it does not supply Convex's determinism, metering or snapshot design.

N15 — **[Crafting Interpreters](https://github.com/munificent/craftinginterpreters)** — Robert Nystrom. **Combined rank: 22/81.** Constructing interpreters and a bytecode VM, including execution state and memory management. Gives concrete machinery for reasoning about embedded function runtimes and host boundaries. It implements Lox, not V8 or JavaScript semantics.

N16 — **[The Garbage Collection Handbook: The Art of Automatic Memory Management, 2nd edition](https://www.routledge.com/The-Garbage-Collection-Handbook-The-Art-of-Automatic-Memory-Management/Jones-Hosking-Moss/p/book/9781032218038)** — Richard Jones, Antony Hosking and Eliot Moss. **Combined rank: 23/81.** Tracing, barriers, allocation and parallel/concurrent/incremental collection. Fits runtime heap behavior and latency analysis. Relevant to the hosted language runtime, even though ordinary Rust backend ownership is not tracing garbage collection.

N17 — **[Introduction to Information Retrieval](https://nlp.stanford.edu/IR-book/)** — Christopher D. Manning, Prabhakar Raghavan and Hinrich Schütze. **Combined rank: 24/81.** Inverted indexes, postings, index construction/compression, ranking and retrieval evaluation. Focus on chapters 1–8 and 11 for the text-search engine skill; the later classification and web-search material is less directly relevant.

N18 — **[Managing Gigabytes: Compressing and Indexing Documents and Images, 2nd edition](https://shop.elsevier.com/books/managing-gigabytes/witten/978-0-08-051088-0)** — Ian H. Witten, Alistair Moffat and Timothy C. Bell. **Combined rank: 25/81.** Compression, compact text indexes and practical document-storage organization. A deeper physical-representation complement to N17 for efficient postings and stored content. Not an object-store replication or cloud-operations manual.

N19 — **[Similarity Search: The Metric Space Approach](https://link.springer.com/book/10.1007/0-387-29151-2)** — Pavel Zezula, Giuseppe Amato, Vlastislav Dohnal and Michal Batko. **Combined rank: 26/81.** Metric indexing, approximate similarity retrieval and distributed search structures. Fits reasoning about nearest-neighbor index tradeoffs. It predates modern HNSW implementations and does not make every vector similarity function a metric.

N20 — **[Principles of Model Checking](https://mitpress.mit.edu/9780262026499/principles-of-model-checking/)** — Christel Baier and Joost-Pieter Katoen. **Combined rank: 27/81.** Transition systems, temporal properties and algorithms for checking safety and progress. Useful when engineers need to understand verification assumptions and state-space limits. Deeper and less immediately applied than N12.

N01–N03 substantially overlap and can serve as alternatives. N10–N11 pair conceptual streaming semantics with a more implementation-oriented treatment. This is not a recommendation to read all twenty consecutively.

## Checks recorded in the research

The report checked all **61 existing book records** at notebook commit [0a768d54a6c5b6cd1eb1fdd2cb565eec42203d53](https://github.com/nickstrad/systems-engineering-notebook/tree/0a768d54a6c5b6cd1eb1fdd2cb565eec42203d53), including catalog, completed and current titles, roadmap references and explicitly removed records. It found **zero overlap** with these 20 candidates, comparing titles, subtitles, abbreviated queue names and edition families. The count retains separately listed editions and one unidentified removed record.

*Designing Data-Intensive Applications* (DDIA) and *Database Internals* were deliberately excluded from the new candidates as too generic for this specialist search. Their existing notebook records were retained in the combined ranking.
