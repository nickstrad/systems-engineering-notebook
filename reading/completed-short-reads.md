# Completed short reads

Move confirmed completions here with title, date if supplied, score, link and a brief takeaway. Preserve completed-book history separately; do not duplicate chapter reads as full book completions.

- FINISHED 2026-12-04 — BLOG — Protocol-Aware Deterministic Simulation Testing — TigerBeetle (2026-08-20) **98/100** (5/5/5/5/5/3) · 20–30 min. Compare internal replica/storage assertions with black-box history checking; define deep safety and recovery checks for a Go protocol. https://tigerbeetle.com/blog/2026-08-20-protocol-aware-dst/

- FINISHED 2026-12-04 — BLOG — Simulation Testing For Liveness — TigerBeetle (2023-07-06) **96/100** (5/5/5/5/4/3) · 10–15 min. Separate safety runs from conditional progress runs. Design an experiment with a healthy quorum and permanently unavailable non-core nodes. https://tigerbeetle.com/blog/2023-07-06-simulation-testing-for-liveness/
  - Reader takeaway: explicitly test progress under the stated failure model, including long-running scenarios with permanent partitions or other persistent faults where the guarantees permit progress. Hard constraints can expose unusual edge cases. Byzantine/arbitrary process behavior requires its own fault model and is not implied by crash/partition tolerance.
