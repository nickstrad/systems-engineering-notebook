import { delayedWrite, fencingScope } from "./fencing";

// These descriptions are authored fixtures for trying the views.
export type WidgetDescription =
  | {
      kind: "timeline";
      title: string;
      question: string;
      setup: readonly string[];
      initialCase: number;
      cases: readonly { label: string; events: readonly string[]; outcome: string }[];
    }
  | {
      kind: "estimator";
      title: string;
      workers: { start: number; min: number; max: number };
      ratePerWorker: number;
      destinationLimit: number;
      assumption: string;
    }
  | {
      kind: "prediction";
      title: string;
      context: readonly string[];
      question: string;
      hint: string;
      reasoning: string;
      transfer: { question: string; reasoning: string };
    }
  | { kind: "unsupported"; title: string; summary: string };

export type WidgetProgress = {
  selectedCase?: number;
  workers?: number;
  prediction?: string;
  open?: boolean;
};

export const writeOrder: WidgetDescription = {
  kind: "timeline",
  title: "Explore the write order",
  question: "What happens before A’s delayed write?",
  setup: delayedWrite.setup,
  initialCase: 0,
  cases: [
    {
      label: "Destination accepts B’s write",
      events: delayedWrite.applied,
      outcome: "Fenced destination rejects A: it recorded token 2.",
    },
    {
      label: "Coordinator grants B a token",
      events: delayedWrite.grantOnly,
      outcome: "Fenced destination can accept A: its highest accepted token is still 1.",
    },
  ],
};

export const writeCapacity: WidgetDescription = {
  kind: "estimator",
  title: "Estimate write throughput",
  workers: { start: 4, min: 1, max: 16 },
  ratePerWorker: 250,
  destinationLimit: 1500,
  assumption: "Each worker sustains the same rate. Workers share one destination. Retries and contention are excluded.",
};

export const staleWritePrediction: WidgetDescription = {
  kind: "prediction",
  title: "Try an optional reasoning exercise",
  context: [...delayedWrite.setup, ...delayedWrite.applied],
  question: delayedWrite.question,
  hint: "Compare what the worker checked before sending with what the destination can check when the write arrives.",
  reasoning: `With only a worker-side lease check, the destination can apply A’s write. With destination-side fencing, the destination rejects token 1 after seeing token 2. ${fencingScope}`,
  transfer: {
    question: "Now B has a newer token but has yet to write. Can the destination still apply A’s delayed write?",
    reasoning: "Yes, if its highest accepted token is still 1 and it has no other check. Issuing a grant and enforcing it at the destination are separate events.",
  },
};

const capacityPrediction: WidgetDescription = {
  kind: "prediction",
  title: "Predict when adding workers stops helping",
  context: ["Each worker can offer 250 writes/s.", "The shared destination can accept at most 1,500 writes/s."],
  question: "What happens to accepted throughput when you increase from 4 to 8 workers?",
  hint: "Compare the workers’ combined rate with the rate the destination can accept.",
  reasoning: "Four workers offer 1,000 writes/s. Eight workers offer 2,000 writes/s, but the destination caps accepted throughput at 1,500 writes/s.",
  transfer: {
    question: "If the excess work queues instead of being rejected, what might you observe?",
    reasoning: "At a sustained offered rate above capacity, the backlog can grow and latency can rise until backpressure, dropping, or a capacity change limits it.",
  },
};

type ExampleReply = {
  question: string;
  label: string;
  answer: string;
  widgets: readonly WidgetDescription[];
};

export const widgetExamples = [
  {
    label: "Compare write orders",
    question: "What if B gets a token but has yet to write?",
    answer: "The result depends on what the destination has accepted by the time A’s write arrives. Compare the two histories below.",
    widgets: [{ ...writeOrder, initialCase: 1 }],
  },
  {
    label: "Estimate throughput",
    question: "Will adding workers improve accepted write throughput?",
    answer: "Extra workers can continue to increase offered load. Accepted throughput stops rising once the shared destination reaches its limit. Use the example rates to find where that happens.",
    widgets: [capacityPrediction, writeCapacity],
  },
  {
    label: "Practice a prediction",
    question: "Give me a prediction exercise about fencing.",
    answer: "Trace the delayed request under two designs. You can reveal the reference reasoning whenever you want.",
    widgets: [staleWritePrediction],
  },
  {
    label: "Preview an unsupported widget",
    question: "Show a simulator this prototype does not support.",
    answer: "The sequence still has four meaningful events: A sends a write, B gets a grant, B’s write is accepted, and A’s write arrives.",
    widgets: [{
      kind: "unsupported",
      title: "Protocol simulator",
      summary: "The destination compares A’s token with the highest token it has already accepted. The outcome depends on when B’s write was applied.",
    }],
  },
] satisfies readonly ExampleReply[];

export function getExampleReply(question: string) {
  return widgetExamples.find((example) => example.question === question);
}
