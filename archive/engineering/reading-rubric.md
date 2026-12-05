# Reading rating rubric (version 1.2)

Score the value of this material for my AI-assisted engineering goals. A specialist title can earn a high score for depth in a single field. Evaluate against the [greenfield learning scope](learning-scope.md), not the current feature set of practice repositories. The time allocation in the learning guide is separate from this rubric.

Rate each dimension from 0 to 5 in J/M/V/P/N/S order. Use 0 for absent, 1 for superficial, 2 for limited, 3 for useful, 4 for strong and 5 for exceptional. Record the six integer ratings along with the total.

| Dimension | Weight | What earns credit |
| --- | ---: | --- |
| J · Engineering judgment | 29% | Weigh tradeoffs, state guarantees and assumptions, identify invariants and recognize mistakes in generated designs. |
| M · Mechanism depth | 24% | Explain an algorithm or the behavior of a runtime, storage engine, network or concurrent system. |
| V · Verification and diagnosis | 19% | Design an independent check, exercise a fault, replay a failure, interpret a counterexample or measure actual behavior. |
| P · Practical transfer | 14% | Transfer the mechanism to an unfamiliar system, new implementation, analytical model, source study, lab, design review or verification artifact. No existing-project match required. |
| N · Marginal return on reading time | 9% | New capability relative to my reading history, prior education and demonstrated knowledge. Reward critical gaps in the broader discipline even if no current project uses the mechanism. Account for overlap and dated tooling. For completed titles, rate present revisit value. |
| S · Operating a paid developer platform | 5% | Deploy and operate a service for external tenants through isolation, provisioning, upgrades, recovery, service objectives, metering, cost tracking or support. Rate 0 for no connection, 1–2 for indirect foundations, 3 for one usable operational technique, 4 for a direct customer-facing decision with a check, and 5 for a worked method for delivering or verifying a service promise. |

**Score out of 100** = (29J + 24M + 19V + 14P + 9N + 5S) / 5, rounded to the nearest whole number. Each prior dimension contributes one percentage point to the new dimension. SaaS relevance can contribute at most five points. P rewards whether I can try something myself. S rewards how directly it helps me operate a service for paying customers.

90–100 exceptional · 80–89 high · 70–79 selective · 60–69 project-specific or reference · below 60 archive or remove from the active queue. Keep completed history and reader-requested deferred titles. Ratings are provisional judgments of personal fit.

For each new item, identify the decision I would own, what AI could implement, and the independent evidence I would check. Prefer a focused chapter when it fills the gap. Revisit a score when the reader’s knowledge or goals change. Do not grant bonus points merely for matching an existing repo or penalize missing repo applicability. A high-value conceptual or theoretical work can earn practical-transfer credit through design reasoning and independent validation, not just coding. Preserve all six weights and the 5% secondary platform criterion. Existing scores are estimates under the prior framing; reassess as candidates are reviewed, without inventing new ratings.
