import { z } from "zod";

const label = z.string().trim().min(1).max(120);
const explanation = z.string().trim().min(1).max(1400);
const events = z.array(explanation).max(10);
const count = z.number().int().min(0).max(1_000_000);
const workers = z.number().int().min(1).max(100);

const timeline = z.object({
  kind: z.literal("timeline"), title: label, question: explanation, setup: events,
  initialCase: z.number().int().min(0),
  cases: z.array(z.object({ label, events, outcome: explanation })).min(1).max(5),
}).refine((widget) => widget.initialCase < widget.cases.length &&
  new Set(widget.cases.map((scenario) => scenario.label)).size === widget.cases.length);

const estimator = z.object({
  kind: z.literal("estimator"), title: label, ratePerWorker: count, destinationLimit: count,
  workers: z.object({ min: workers, max: workers, start: workers }),
  assumption: explanation,
}).refine(({ workers }) => workers.min <= workers.start && workers.start <= workers.max);

const prediction = z.object({
  kind: z.literal("prediction"), title: label, context: events,
  question: explanation, hint: explanation, reasoning: explanation,
  transfer: z.object({ question: explanation, reasoning: explanation }),
});

const fallback = z.object({ kind: z.literal("unsupported"), title: label, summary: explanation });
const widget = z.union([timeline, estimator, prediction, fallback]);

export const answerSchema = z.object({
  version: z.literal(1).default(1),
  text: z.string().trim().min(1).max(16_000),
  citations: z.array(z.string().max(80)).max(3),
  widgets: z.array(widget).max(3),
});

export type Answer = z.infer<typeof answerSchema>;

export function validateAnswer(output: unknown, allowedCitations: ReadonlySet<string>): Answer | undefined {
  const core = z.object({
    text: answerSchema.shape.text,
    citations: z.unknown().optional(),
    widgets: z.unknown().optional(),
  }).safeParse(output);
  if (!core.success) return;
  const { text, citations, widgets } = core.data;
  const citationIds = Array.isArray(citations) ? citations.slice(0, 12) : [];
  const validatedIds = citationIds.filter((id): id is string => typeof id === "string" && allowedCitations.has(id));
  const parsedWidgets: Answer["widgets"] = [];
  for (const entry of Array.isArray(widgets) ? widgets.slice(0, 3) : []) {
    const parsed = widget.safeParse(entry);
    if (parsed.success) {
      parsedWidgets.push(parsed.data);
      continue;
    }
    const summary = z.object({ title: label, summary: explanation }).safeParse(entry);
    if (summary.success) parsedWidgets.push({ kind: "unsupported", ...summary.data });
  }
  return { version: 1, text, citations: [...new Set(validatedIds)].slice(0, 3), widgets: parsedWidgets };
}
