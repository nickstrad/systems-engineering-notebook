# Longer-book queue

Selection policy: prioritize transferable systems expertise and critical learning gaps, not current practice repos. See [learning scope](../engineering/learning-scope.md). This is the existing sequence pending a fresh gap-driven review under rubric v1.2; preserve confirmed status and do not assume that testing or storage must dominate the next selection.

1. Finish **Introduction to Reliable and Secure Distributed Programming** (90).
2. **Property-Based Testing with PropEr** (94) is the next focused book. Start with state-machine models and shrinking.
3. Choose **Build Your Own Database From Scratch in Go** (91) for an implementation or **Database Internals** (91) for a study of storage structures and recovery.
4. Use **100 Go Mistakes** (90) for code review, or **Patterns of Distributed Systems** (91) for protocol implementation. **Systems Performance** (97) continues as a chapter-based Linux lab.
5. When a hosted prototype becomes the project, use the [managed-platform books](book-catalog.md#managed-platform-books) by milestone. **Building Multi-Tenant SaaS Architectures** (80) is deferred by the reader until time allows.

## Recommended next reading sequence

1. Finish **Introduction to Reliable and Secure Distributed Programming**. Continue the existing Systems Performance lab as time permits.
2. Read **Property-Based Testing with PropEr** (94/100), starting with stateful models and shrinking. Use Go or fast-check for exercises. [Publisher](https://pragprog.com/titles/fhproper/property-based-testing-with-proper-erlang-and-elixir/)
3. Use **100 Go Mistakes** (90/100) chapter by chapter. Then choose **Database Internals** (91/100) or **Build Your Own Database From Scratch in Go** (91/100). **Patterns of Distributed Systems** (91/100) is an alternative for protocol implementation.
4. Pair advanced testing with production evidence. Test state-machine invariants, simulate partitions and crashes, preserve replay seeds, then run real Linux fault experiments. **The Fuzzing Book** (87/100) complements this work. [FoundationDB simulation and testing](https://apple.github.io/foundationdb/testing.html)
