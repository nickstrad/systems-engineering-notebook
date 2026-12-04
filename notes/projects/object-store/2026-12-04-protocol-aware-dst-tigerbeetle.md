# Object store vs. TigerBeetle — protocol-aware deterministic simulation testing

- Discussion: December 4, 2026
- Reading: [Protocol-Aware Deterministic Simulation Testing](https://tigerbeetle.com/blog/2026-08-20-protocol-aware-dst/), Chaitanya Bhandari, August 20, 2026.
- Reading status: completed, reader-confirmed December 4, 2026.
- Project: [object-store](https://github.com/nickstrad/object-store)
- Inspected commit: [`f83b36810e34f1b7086549e0e58b78602ba7a6dd`](https://github.com/nickstrad/object-store/commit/f83b36810e34f1b7086549e0e58b78602ba7a6dd)
- Status: source inspection and discussion; no new experiments executed, no implementation changes.

## Reading in plain language

Protocol-aware DST combines reproducible execution with knowledge of what the protocol is supposed to do internally. A healthy API can conceal a stalled replica or corrupted intermediate state. TigerBeetle checks agreement at each commit, compares storage checkpoints and examines replica recovery, including whether coordination was actually needed (with a header/prepare view mismatch exception). Matching physical blocks allow recovery even when no single replica holds the complete intact state.

The transferable lesson is to design internal checks for the guarantees of our own protocol, not to copy another system's consistency model.

## Project question and existing behavior

TigerBeetle uses consensus to order transactions. Object-store accepts concurrent versions and reconciles metadata with last-writer-wins (LWW), causal lineage and Merkle anti-entropy. Its content is split into erasure-coded shards; each node need not hold a full identical copy.

```text
TigerBeetle                     Object store
Ordered committed operations    Concurrent object versions
         |                               |
         v                               v
Same committed history          Reconcile winning manifest
         |                               |
         v                               v
Matching checkpoint blocks      Distributed data/parity shards
```

Object-store already contains protocol-aware tests: the simulator controls time, network, disk and faults; node tests inspect manifests, durable shards, acknowledgement lineage, garbage collection and recovery. See the [simulation chapter](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/book/chapters/01-deterministic-simulation.md) and [integrated node chapter](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/book/chapters/07-object-store-and-sync-engine.md).

## Safety — what must never happen

| Layer | TigerBeetle | Object-store contract and inspected evidence |
| --- | --- | --- |
| Client-visible agreement | Strict serializability | LWW reconciliation, not strict serializability; concurrent successful writes may have different versions. [Partition/heal test](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/dst_partition_test.go) checks post-heal convergence and acknowledged-write accounting. |
| Data integrity | Matching committed WAL entries and deterministic storage | A successful GET returns correct bytes of a legitimate version, not corrupted or mixed data. [PUT/GET](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/dst_putget_test.go) and [bit-rot](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/dst_bitrot_test.go) tests compare original payloads and shard checksums. |
| Acknowledged writes | Committed transaction history remains consistent | Acknowledged versions are accounted for as current/current-copy, superseded or discarded; not every acknowledged version remains current. [Lineage oracle](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/nodetest/lineage.go) records those explanations. |
| Physical data lifecycle | Matching checkpoint storage | Do not collect shards of a possible winning version or later commit a collected version; the [GC oracle](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/oracle_test.go) intercepts disk deletes independently of the production collection counter, subject to documented residual cases. |
| Deletes and loss | Preserve committed logical state through recovery | No resurrection of deleted keys in the tested crash scenario (absent a legitimate new write); do not declare a reconstructable version lost. [Crash test](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/dst_crash_test.go) and [PUT/GET test](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/dst_putget_test.go). |

Post-heal convergence itself is a liveness obligation; the safety side is that a resolved winner must be legitimate under the reconciliation rules. These tests are scenario evidence, not mathematical proofs of universal correctness.

## Liveness — what must eventually happen

| Obligation | TigerBeetle | Object-store checks and assumptions |
| --- | --- | --- |
| Client progress | Responsiveness with a functioning majority and adequate communication | Successful GET when the necessary metadata and sufficient valid shards are reachable, under the tested fault model. No blanket availability claim during partitions. |
| Local recovery | Avoid unnecessary distributed coordination | Restarted nodes eventually regain expected shards; an analogous assertion forbidding unnecessary coordination was not established in the inspected tests. |
| Global recovery | Fetch matching intact blocks from peers | Reconstruct a missing shard given at least k valid shards per stripe and adequate connectivity. [Bit-rot test](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/dst_bitrot_test.go) checks exact bytes and bounded repair. |
| Background progress | Detect stuck individual replicas, even when a majority serves traffic | [Crash recovery](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/dst_crash_test.go), [quota reconciliation](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/dst_quota_test.go), [partition healing](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/dst_partition_test.go) and [dueling migrations](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/internal/node/dst_duel_test.go) check bounded convergence, repair, recount, collection and saga termination in their respective scenarios. |

Quotas may overshoot during partitions; the tested property is eventual agreement with a recount, not a globally strict quota. Loss declaration also requires binding absence evidence, not merely a timeout. The integrated node chapter documents unreachable holders, disk read errors and a remaining wiped-holder race that can cause a loss declaration despite enough valid shards. Preserve those limitations when describing the guarantee.

## Logical, physical and execution determinism

| Dimension | TigerBeetle | Object store |
| --- | --- | --- |
| Execution replay | Seeded simulator runs real protocol code against controlled dependencies | Single event loop, virtual time, named PRNG streams and controlled I/O; repeated runs compare event and state digests. |
| Logical determinism | Same committed sequence yields the same logical database state | Deterministic resolution for the same version information; different temporary views are allowed before reconciliation. Different workload schedules may produce different winners. |
| Physical determinism across replicas | Equivalent checkpoints converge to matching block locations and bytes | Full replica byte equality is not the goal. Expected shard identity, placement, valid contents and checksums matter. |
| Repair | Copy the matching block from a surviving replica | Decode/rebuild from sufficient valid shards. |

The object-store state digest compares **the entire simulated cluster across two executions of the same scenario**, not each node against every other node within one execution. That distinction prevents confusing reproducibility with physical replica equality.

### Small erasure-code example

```text
Node A: data shard 0
Node B: data shard 1
Node C: parity shard

2+1 coding:
3 valid shards -> intact
2 valid shards -> reconstructable
1 valid shard  -> currently insufficient; not proof of permanent loss
```

Even when two shards are available, a real read also needs the correct manifest, version and communication. A timeout alone is not proof that an unavailable shard has been destroyed.

## Candidate changes and tradeoffs

These are investigation proposals, not established missing tests.

1. Local recovery obligations: identify when local durable state is sufficient to resume a node or worker. Assert that unnecessary remote coordination does not block progress, while allowing legitimate synchronization.
2. Individual progress: keep a healthy subset serving clients while deliberately delaying a specific shard repair or reconciliation worker. Check that each eligible worker progresses when its dependencies are available.
3. Cross-layer assertions: relate live manifests, expected shard placement, valid durable bytes, migration state and GC decisions. Check at meaningful transitions instead of relying only on successful final GETs.

Global simulator visibility is valuable but can be expensive; use focused checks and measure harness cost. Do not require immediate metadata equality during partitions, equal disk contents on different shard holders, or progress while a required dependency remains unavailable.

## Proposed verification plan

- Safety: compare successful GET bytes against a client-side payload ledger; validate acknowledgement lineage and possible-winner protection; check loss declarations against independently observed valid shard counts and binding absence evidence.
- Conditional liveness: after faults heal, fair scheduling and reachable valid shards/metadata permit repair and convergence within explicit virtual-time deadlines. Track eligible work per node, not only successful client calls.
- Fault/workload model: concurrent PUT/GET/DELETE, conflicting updates, crashes, pauses, asymmetric partitions, bit-rot, read errors, wipes and restart; separate bounded recoverable faults from destructive scenarios.
- Independent oracle: intercept durable writes/deletes and maintain a test-owned ledger; avoid deriving expected outcomes solely from the production implementation. Audit existing lineage and GC oracles for shared assumptions.
- Seed/replay: retain commit, seed, scenario/configuration, event/state digests, failure tail and replay command. Preserve minimal failing scenarios as regressions.
- Acceptance criteria: no unexplained acknowledged versions or invalid successful reads in scoped scenarios; no protected shard collected; eligible per-node work completes by documented deadlines; replay reproduces the same failure. Plant deliberate canary faults to demonstrate that checks can fail.

## Decisions and open questions

- Which recovery steps can safely proceed using only local state?
- What per-node repair or reconciliation progress condition is meaningful without imposing a stronger availability contract than the design supports?
- Can independent shard/manifest assertions expose the documented wiped-holder residual earlier?
- Which checks belong in production assertions versus simulator-only global oracles?

No proposal has been selected or implemented. No test results were generated in this discussion. The repository chapter's historical sweep results are not a substitute for running tests against a new change.

## Follow-up

Read the [existing simulator design](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/book/chapters/01-deterministic-simulation.md), [node guarantees and narrowed claims](https://github.com/nickstrad/object-store/blob/f83b36810e34f1b7086549e0e58b78602ba7a6dd/book/chapters/07-object-store-and-sync-engine.md), and relevant tests before implementing any candidate. Keep implementation, replay artifacts and measured results in object-store; use this notebook for learning synthesis.
