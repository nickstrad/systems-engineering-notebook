# AI-assisted engineering — learning and practice guide

Keep one substantial book active. When time allows, choose a paper, blog post or selected chapter alongside it. Favor mechanisms you can implement, probe or test. The [reading data](../reading/README.md) holds the queues and reading history. Only the reader can confirm a start, pause, resumption or completion.

Delegate the mechanics. Master the principles. Retain ownership of correctness.  
Goal: become a top-1%-caliber distributed systems and data-intensive applications engineer who can design, implement, reason about, validate, diagnose and operate unfamiliar high-performance systems, even when AI writes most of the code. Build transferable depth suitable for demanding infrastructure and database teams; see [learning scope](learning-scope.md). The practice repos are not the target curriculum. TigerBeetle-style rigor is about evidence of correctness, not merely generating an implementation.

## 1. Learning priorities

Suggested allocation of learning time (not an industry benchmark):  
25% — Systems design and correctness: master invariants, failure models, consistency, durability, concurrency, resource ownership and architectural tradeoffs.  
20% — Advanced testing: master property-based testing, deterministic simulation testing (DST), fault injection, test oracles, reproducibility and coverage gaps.  
20% — Runtime and infrastructure: master Linux processes, memory, networking, storage, isolation, containers, VMs and Kubernetes fundamentals.  
15% — Go: become highly proficient at reading, modifying and debugging real implementations; understand synchronization, cancellation, allocation, GC and I/O.  
10% — Performance engineering: interpret profiles, latency distributions, contention, saturation and benchmark results.  
5% — Continuous verification infrastructure: understand the evidence required; delegate most harness and automation construction.  
5% — Formal verification: understand specifications, assumptions, safety, liveness and proof boundaries; delegate most TLA+ and Lean authoring.

## 2. What to own and what to delegate

### Design and correctness

Own: requirements, invariants, failure assumptions, architecture and tradeoffs. Delegate: alternative designs, diagrams, implementation and documentation.

### Testing and formal verification

Own: properties, independent test oracles, fault models, acceptance criteria and interpretation of counterexamples. Delegate: generators, simulators, proof tactics, test runners and failure minimization. Review generated models and proofs for mismatches with the actual system; a verified model does not automatically verify Go code.

### Runtime, Go and performance

Own: critical code paths, concurrency, resource lifetimes and bottleneck diagnosis. Delegate: routine code, manifests, scripts, instrumentation and candidate optimizations. Maintain enough hands-on coding skill to independently debug and repair critical failures.

## 3. The engineering workflow

1. Specify requirements and guarantees; ask AI to challenge ambiguities.  
2. Compare architectures, failure modes and tradeoffs; choose the design.  
3. Model risky protocols with TLA+ and prove selected algorithm properties with Lean when justified. Review assumptions and counterexamples.  
4. Have AI implement in Go; inspect critical paths and resource ownership.  
5. Establish correctness with unit, property, simulation and real-environment tests. Use independent review or oracles where practical.  
6. Deploy, observe and benchmark under realistic workloads and resource limits.  
7. Review evidence, decide whether to release, and feed failures back into regression tests.

## 4. Build a reusable verification lab

Use Ubuntu, K3s, DigitalOcean and OpenTelemetry as a proving ground for independent experiments and new or existing practice projects. Choose the exercise for the skill, not the skill for the project. Put reusable execution and observation tooling in lab-tools; keep project-specific invariants and simulation logic with each project.  
Have AI build continuous runners for property tests, DST, fault injection, benchmarks and multi-day Release It!-style stress tests. Retain commit IDs, seeds, configurations, environment details, logs, traces, metrics and replay commands. Minimize failures and turn them into regression tests.  
Exercise crashes, restarts, partitions, slow disks, CPU throttling, memory pressure, contention and overload as applicable. Distinguish simulated failures from real-environment failures. A million passing seeds are weak evidence if the relevant fault is never exercised.

## 5. Current learning roadmap

Finish *Introduction to Reliable and Secure Distributed Programming*. Next, alternate distributed design (replication, consensus, object-storage-native systems) with single-node internals (storage, recovery, PostgreSQL), then streaming and performance measurement. Redpanda’s [R2 post](https://www.redpanda.com/blog/r2-the-engine-of-engines) is a long-range reference for combining simulation, TLA+ and Lean. Use short reads to connect those topics to independent oracles, real overload behavior and runtime diagnostics. See the [ordered queues](../reading/queues.json).

### Longer-term goal — operate a small paid developer platform

Eventually I would like to be able to sell access to software I build. A hosted service is one way to practice that ambition; the examples below are illustrative, not required product directions. The weekly reading search should reward work that connects a customer promise to a design decision and a test. My main learning priorities remain systems judgment, mechanisms and verification.

| Prototype | Customer promise | Evidence I would want before offering access |
| --- | --- | --- |
| Hosted mini-gateway | Each tenant can rely on its quota and understand its usage bill. | Keep tenant B’s traffic steady while A exceeds its quota. Measure B’s successful requests and tail latency. Replay a usage event and reconcile the mock invoice against an independent request log. |
| Hosted object store | A tenant can recover acknowledged data and understand the price of retaining it. | Restore one tenant into a clean namespace, compare object checksums with a client-side manifest, and measure recovery time and missing acknowledged writes. Estimate cost per GiB-month including replicas, requests, egress and idle capacity. |

Three services give me different design choices to study. TigerBeetle Cloud documents a dedicated cluster per customer. Convex describes how it separated pooled function execution from transaction commit. turbopuffer describes how it keeps durable state in object storage and serves reads with a cache. For my own service, I would decide which resources to share, what a successful write guarantees, and what the customer can observe when a component fails. [TigerBeetle Cloud](https://tigerbeetle.com/cloud) · [Convex engineering](https://stack.convex.dev/horizontally-scaling-functions) · [turbopuffer architecture](https://turbopuffer.com/docs/architecture)

**Commercialization baseline.** Existing skills include customer discovery, segmentation, competitive differentiation, acquisition and retention economics, and make-or-buy decisions. Prefer readings that translate these into engineering decisions, customer-visible service objectives, measured usage and operating cost, and recovery evidence.

## 6. Questions to revisit before releasing

Can I explain the guarantees and their assumptions? What happens under concurrency, crashes and overload? Are resources bounded? Do the tests independently check the intended behavior? Can failures be reproduced? Do measurements support the performance claims? Does the formal model match the implementation? Can I diagnose and recover the deployed system? What evidence is still missing?  
Measure progress by the complexity of systems you can understand, the quality of evidence you can produce, and the failures you can independently diagnose—not by the number of lines you write without AI.
