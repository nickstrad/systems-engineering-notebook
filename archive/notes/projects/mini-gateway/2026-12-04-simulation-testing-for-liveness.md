# Mini-gateway — Simulation testing for liveness

- Discussion: December 4, 2026
- Reading: [Simulation Testing For Liveness](https://tigerbeetle.com/blog/2023-07-06-simulation-testing-for-liveness/), matklad, TigerBeetle, July 6, 2023.
- Reading status: completed, reader-confirmed December 4, 2026.
- Project: [mini-gateway](https://github.com/nickstrad/mini-gateway).
- Inspected project revision: [`8d7e13a90e020b85dfddd9f5af875f48604b464e`](https://github.com/nickstrad/mini-gateway/commit/8d7e13a90e020b85dfddd9f5af875f48604b464e).
- Related reading discussion: [Object store vs. TigerBeetle — protocol-aware DST](../object-store/2026-12-04-protocol-aware-dst-tigerbeetle.md).
- Status: source inspection and discussion; proposed experiments only. No new tests executed or project code modified.

## Reader takeaway

Explicitly testing liveness can reveal whether the overall system continues to work under partitions and other process faults, according to its promised failure model. Deliberately maintaining hard constraints, such as permanent partitions, over long simulated runs can expose unusual edge cases that random transient failures conceal.

Arbitrary/Byzantine faults require a separate model and corresponding guarantees. Neither a crash-tolerant consensus protocol nor malformed-wire-input testing alone establishes Byzantine fault tolerance.

## Reading in plain language

TigerBeetle's VOPR first explores random process, network and storage failures. It then selects an available quorum, restores its internal connectivity and failed members, and freezes failures involving the remaining replicas. The healthy core must process the outstanding transactions without relying on the failed components. Safety checks still matter during this phase.

The article illustrates two bugs:

- **Asymmetric partition:** a replica can transmit but not receive; repeated view-change attempts disrupt otherwise healthy replicas. Random healing can hide the livelock.
- **Repair resonance:** round-robin selection repeatedly sends each missing-log-entry request to a peer that lacks that entry, even though another peer holds it. Restarting resets the counter and may conceal the repeating pattern.

Source: original article, sections An Example, Teaching The VOPR, and Resonance. A finite timeout detects failure of a bounded test obligation; passing runs do not establish unbounded mathematical liveness.

## Project question and existing behavior

Mini-gateway is a Go Postgres proxy, not a replicated consensus database. It pools backend connections, regulates tenant admission and scheduling, manages cancellation and connection ownership, coalesces compatible reads and supports statically budgeted gateway fleets. The same sans-I/O core is exercised by the deterministic simulator and real runtime.

See [project README](https://github.com/nickstrad/mini-gateway/blob/8d7e13a90e020b85dfddd9f5af875f48604b464e/README.md), [simulated world chapter](https://github.com/nickstrad/mini-gateway/blob/8d7e13a90e020b85dfddd9f5af875f48604b464e/book/chapters/02-simulated-world.md) and [simulated world knowledge notes](https://github.com/nickstrad/mini-gateway/blob/8d7e13a90e020b85dfddd9f5af875f48604b464e/docs/knowledge/sim-world.md).

The analogue of a TigerBeetle quorum is not a numeric majority: it is the set of reachable resources sufficient to satisfy a specific gateway service promise.

```text
TigerBeetle                        mini-gateway
Healthy consensus quorum           Eligible clients + healthy gateway
+ permanent outside faults         + reachable Postgres capacity
           |                                    |
           v                                    v
Process outstanding transactions   Sustain successful service and cleanup
without failed replicas            without depending on failed resources
```

If the only Postgres server is permanently unavailable, successful database work cannot be required. Bounded rejection, timeout, cleanup and recovery when dependencies return remain meaningful obligations.

## Persistent-fault comparison

| Persistent condition | Existing inspected coverage | Proposed stronger obligation |
| --- | --- | --- |
| Broken backend connection | [Pool scenarios](https://github.com/nickstrad/mini-gateway/blob/8d7e13a90e020b85dfddd9f5af875f48604b464e/test/e2e/c07_scenarios.go): blackhole, mass death, held slots and connection checks | Keep the affected path blackholed throughout the observation window; healthy connections continue serving eligible requests, unusable leases are retired, and reconnection does not exhaust budgets. |
| Noisy tenant | [Fairness scenarios](https://github.com/nickstrad/mini-gateway/blob/8d7e13a90e020b85dfddd9f5af875f48604b464e/test/e2e/c09_fairness.go): noisy-neighbor workloads, weighted scheduling and recovery phase | Maintain the adversarial load; measure the quiet tenant's successful completions and longest eligible no-service interval. |
| Gateway instance unavailable | [Fleet guarantees](https://github.com/nickstrad/mini-gateway/blob/8d7e13a90e020b85dfddd9f5af875f48604b464e/docs/fleet-guarantees.md): one of three instances killed at 80% load and restarted four seconds later; [fleet checks](https://github.com/nickstrad/mini-gateway/blob/8d7e13a90e020b85dfddd9f5af875f48604b464e/test/e2e/c13_scenarios.go) include connection limits and renewed goodput | Omit the restart. Redirect traffic to survivors, require sustained successful goodput at feasible load, and retain the fleet connection cap. |
| Slow or silent client | README describes streaming backpressure, bounded coalescer waiters and cancellation; simulated world models silent queries, stalls, trickle replies and half-open connections | Never restore the stalled client; healthy clients continue completing while abandoned resources are reclaimed under the configured deadlines. |

The extensions are proposals, not verified omissions from the full test suite.

## Safety and conditional liveness

| Component | Safety | Conditional progress |
| --- | --- | --- |
| Pool | No double lease; connection cap respected | Eligible waiters acquire healthy capacity or terminate according to contract. |
| Admission | Bounded queues | Requests execute or receive a terminal rejection by their applicable deadline. |
| Fairness | Resource accounting and configured limits hold | Eligible quiet tenants receive service with sufficient capacity; no indefinite starvation under the specified scheduler assumptions. |
| Cancellation | Do not cancel another client's query | Cancel/drain/reset or retire a connection within the applicable cleanup budget. |
| Circuit breaker | Respect trial traffic limits | Resume successful work when the database is reachable and healthy. |
| Coalescer | Do not share incompatible results | Eligible healthy followers complete despite another waiter disconnecting. |
| Fleet | Aggregate connection budget never exceeded | Remaining instances serve within their allocated resources after permanent instance loss. |

Terminal outcomes alone are insufficient: a gateway rejecting every request can satisfy termination without delivering useful service. Pair termination checks with successful goodput and per-tenant progress obligations under feasible offered load.

## Why random healing can conceal a bug

Illustrative, not measured:

```text
Virtual time       0       10s        30s              end
Random healing     serving | stuck    | restart -> serving
Persistent fault   serving | stuck -----------------> FAIL
```

A final-state recovery assertion may pass in the first run even if progress was impossible without a restart. The second run requires the algorithm itself to recover or isolate the problem. A progress assertion with an explicit deadline can detect this without waiting indefinitely.

## Proposed testing campaigns

1. **Safety:** randomized faults and workloads; continuously check ownership, isolation, accounting and correctness.
2. **Recovery:** inject faults and heal them; assert recovery and cleanup by scenario-specific deadlines.
3. **Persistent-fault liveness:** establish sufficient healthy resources but deliberately leave other faults in place. Require successful work and component-level progress without external rescue.
4. **Long-running stability:** sustain adversarial workloads and fault constraints; look for starvation, resource accumulation, livelock and periodic retry/scheduler resonance.

Candidate resonance experiments include synchronized reconnect/backoff timers, repeated selection of unusable pool slots and periodic interference between admission and adaptive-limit updates. These are hypotheses, not diagnosed bugs.

## Verification plan

- **Assumptions:** explicitly identify healthy client paths, available gateway instances, reachable Postgres, capacity, fairness, and the failure modes allowed to persist. Keep offered healthy load within a feasible service envelope.
- **Safety checks:** retain existing connection ownership, write-log, isolation, queue and fleet-budget checks. Do not weaken safety to obtain progress.
- **Progress checks:** independently count successful client responses, terminal outcomes, longest eligible no-progress interval per tenant, healthy backend acquisition, cleanup deadlines, and resource levels over windows. Use per-component obligations to avoid hiding stalled workers behind aggregate goodput.
- **Fault schedule:** randomized prefix followed by a fixed healthy core and persistent outside faults. Test asymmetric communication and long-running combinations separately from global recovery. Assert that faults actually remain active.
- **Oracle:** use client observations, independent request accounting and underlying Postgres evidence where appropriate, rather than relying solely on gateway self-reported success. The [simulated-world chapter](https://github.com/nickstrad/mini-gateway/blob/8d7e13a90e020b85dfddd9f5af875f48604b464e/book/chapters/02-simulated-world.md) describes complete write-log replay checks and real Postgres fidelity testing.
- **Replay:** preserve project revision, seed, workload, fault schedule, virtual-time deadlines, traces, snapshots and exact replay command. Use canaries or deliberately broken progress behavior to show the checks can fail.
- **Acceptance:** choose quantitative thresholds before running; require nonzero and sustained feasible goodput, bounded eligible-service gaps and cleanup, safety throughout, and reproducible failure. Calibrate deadlines to the configuration rather than choosing arbitrary universal values.

Tier S deterministic scenarios and DuckDB assertions complement Tier R live Postgres verification. A simulator result is evidence about its modeled environment, not a proof of real-network, operating-system or Byzantine behavior.

## Open questions

- Which minimum resources and routing assumptions define the healthy core for each gateway mechanism?
- What is an appropriate per-tenant progress deadline under weighted fairness, rate limiting and admission shedding?
- Can persistent faults keep a retry or scheduling cycle repeating even while other clients make progress?
- Which proposed scenarios already exist elsewhere in the full suite, and which should be added?
- How should long-running runs separate successful work, fast rejection and resource reclamation?

The human engineer owns the failure model, guarantees, progress conditions and evidence thresholds. AI can implement the scenario harness, instrumentation and seed sweeps. No new test result or implementation decision was produced during this discussion.
