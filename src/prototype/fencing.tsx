export const fencingScope = "Once the destination accepts token 2, it rejects later writes carrying token 1. This relies on the destination checking and updating the token atomically with the write.";

export const delayedWrite = {
  setup: [
    "Worker A holds token 1. It checks its lease and sends a write that gets delayed.",
    "A’s lease expires. The coordinator grants worker B token 2.",
  ],
  applied: [
    "B’s write reaches the destination. The destination accepts token 2 and applies the write.",
    "A’s delayed write arrives carrying token 1.",
  ],
  grantOnly: [
    "B has token 2, but its write has not reached the destination.",
    "A’s delayed write arrives while the destination’s highest accepted token is still 1.",
  ],
  question: "After the destination applies B’s write, would it accept A’s delayed write in each design?",
  fixtureHypothesis: "A worker-side lease check is sufficient to reject A’s delayed write after B’s write is accepted.",
};

export function FencingTimeline({ newerWrite }: { newerWrite: boolean }) {
  const events = [...delayedWrite.setup, ...(newerWrite ? delayedWrite.applied : delayedWrite.grantOnly)];
  return <ol className="event-list">{events.map((event) => <li key={event}>{event}</li>)}</ol>;
}
