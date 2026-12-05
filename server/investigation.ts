import { z } from "zod";

const version = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const title = z.string().trim().min(1).max(120);
const notes = z.string().trim().min(1).max(4_000);
const projectRepository = z.url({ protocol: /^https$/ }).max(250).transform((value) => new URL(value))
  .refine((url) => !url.username && !url.password && !url.search && !url.hash)
  .transform((url) => url.href.replace(/\/$/, ""));
const commit = z.string().trim().regex(/^[0-9a-f]{40}$/i).transform((value) => value.toLowerCase());
const project = z.object({ repository: projectRepository, commit });
const brief = z.object({
  hypothesis: notes,
  workload: notes,
  comparison: notes,
  oracle: notes,
  criteria: notes,
  replay: notes,
});

export const manifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: z.string().trim().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/),
  investigationId: z.uuid(),
  briefVersion: version,
  designVersion: version,
  project,
  provenance: z.enum(["illustrative", "reported"]),
  summary: notes,
  scope: notes,
});

const verdict = z.enum(["pass", "fail", "inconclusive"]);
const lifecycle = z.enum(["active", "paused"]);
const design = z.object({ version, text: notes });
const proposal = z.object({ id: version, base: version, text: notes, status: z.enum(["pending", "accepted", "rejected"]) });
const savedBrief = brief.extend({ version, designVersion: version });
const linkedProject = project.extend({ revision: version });
const review = z.object({
  runId: manifestSchema.shape.id, briefVersion: version, designVersion: version, projectRevision: version, verdict, note: notes,
});
const synthesis = z.object({ version, text: notes, reviewed: z.boolean() });

export const itemInput = z.object({ title, objective: notes, scope: notes, initialDesign: notes });

export const investigationSchema = z.object({
  schemaVersion: z.literal(1),
  conversationId: z.uuid(),
  title,
  objective: notes,
  scope: notes,
  lifecycle,
  designs: z.array(design).min(1),
  proposals: z.array(proposal),
  briefs: z.array(savedBrief),
  project: linkedProject.nullable(),
  runs: z.array(manifestSchema),
  reviews: z.array(review),
  syntheses: z.array(synthesis),
});

export const investigationCommand = z.discriminatedUnion("type", [
  z.object({ type: z.literal("propose"), base: version, text: notes }),
  z.object({ type: z.literal("decide"), proposalId: version, decision: z.enum(["accept", "reject"]) }),
  z.object({ type: z.literal("brief"), designVersion: version, fields: brief }),
  z.object({ type: z.literal("project"), project }),
  z.object({ type: z.literal("import"), manifest: manifestSchema }),
  z.object({ type: z.literal("sample"), briefVersion: version }),
  z.object({ type: z.literal("review"), runId: manifestSchema.shape.id, verdict, note: notes }),
  z.object({ type: z.literal("synthesis"), text: notes }),
  z.object({ type: z.literal("review-synthesis"), version }),
  z.object({ type: z.literal("lifecycle"), lifecycle }),
]);

export type Investigation = z.infer<typeof investigationSchema>;
export type InvestigationCommand = z.infer<typeof investigationCommand>;
export type ItemInput = z.infer<typeof itemInput>;
type Manifest = z.infer<typeof manifestSchema>;

export function newInvestigation(conversationId: string, { title, objective, scope, initialDesign }: ItemInput): Investigation {
  return {
    schemaVersion: 1, conversationId, title, objective, scope, lifecycle: "active",
    designs: [{ version: 1, text: initialDesign }], proposals: [], briefs: [],
    project: null, runs: [], reviews: [], syntheses: [],
  };
}

export type InvestigationFailure = "stale-design" | "invalid-reference" | "duplicate-run" | "closed-proposal" | "stale-synthesis";
export type Transition = Investigation | InvestigationFailure;

export function matchesProject(a: z.infer<typeof project>, b: z.infer<typeof project>) {
  return a.repository === b.repository && a.commit === b.commit;
}

function attachRun(item: Investigation, manifest: Manifest): Transition {
  const existing = item.runs.find((run) => run.id === manifest.id);
  if (existing) return JSON.stringify(existing) === JSON.stringify(manifest) ? item : "duplicate-run";
  const savedBrief = item.briefs.find((brief) => brief.version === manifest.briefVersion);
  if (manifest.investigationId !== item.conversationId || !savedBrief ||
      savedBrief.designVersion !== manifest.designVersion || !item.project || !matchesProject(item.project, manifest.project)) {
    return "invalid-reference";
  }
  return { ...item, runs: [...item.runs, manifest] };
}

export function updateInvestigation(item: Investigation, command: InvestigationCommand): Transition {
  const currentDesign = item.designs.at(-1)!;
  switch (command.type) {
    case "propose": {
      if (!item.designs.some(({ version }) => version === command.base)) return "invalid-reference";
      const next: z.infer<typeof proposal> = {
        id: item.proposals.length + 1, base: command.base, text: command.text, status: "pending",
      };
      return { ...item, proposals: [...item.proposals, next] };
    }
    case "decide": {
      const current = item.proposals.find(({ id }) => id === command.proposalId);
      if (!current || current.status !== "pending") return "closed-proposal";
      const accepted = command.decision === "accept";
      if (accepted && current.base !== currentDesign.version) return "stale-design";
      return {
        ...item,
        proposals: item.proposals.map((candidate) => candidate.id === current.id
          ? { ...candidate, status: accepted ? "accepted" : "rejected" } : candidate),
        designs: accepted ? [...item.designs, { version: currentDesign.version + 1, text: current.text }] : item.designs,
      };
    }
    case "brief": {
      if (command.designVersion !== currentDesign.version) return "stale-design";
      const next = { ...command.fields, version: item.briefs.length + 1, designVersion: currentDesign.version };
      return { ...item, briefs: [...item.briefs, next] };
    }
    case "project": {
      if (item.project && matchesProject(item.project, command.project)) return item;
      return { ...item, project: { ...command.project, revision: (item.project?.revision ?? 0) + 1 } };
    }
    case "import":
      return attachRun(item, command.manifest);
    case "sample": {
      const saved = item.briefs.find(({ version }) => version === command.briefVersion);
      if (!saved || !item.project) return "invalid-reference";
      const { repository, commit, revision } = item.project;
      return attachRun(item, {
        schemaVersion: 1, id: `sample-b${saved.version}-p${revision}`,
        investigationId: item.conversationId, briefVersion: saved.version,
        designVersion: saved.designVersion, project: { repository, commit }, provenance: "illustrative",
        summary: "Fictional example: a delayed write arrived after the destination recorded a newer token.",
        scope: "Fictional single-destination case with two workers and one delayed write. No experiment was executed.",
      });
    }
    case "review": {
      const run = item.runs.find(({ id }) => id === command.runId);
      if (!run || !item.project || run.briefVersion !== item.briefs.at(-1)?.version ||
          run.designVersion !== currentDesign.version || !matchesProject(item.project, run.project)) {
        return "invalid-reference";
      }
      const next = {
        runId: run.id, briefVersion: run.briefVersion, designVersion: run.designVersion, projectRevision: item.project.revision,
        verdict: command.verdict, note: command.note,
      };
      return { ...item, reviews: [...item.reviews, next] };
    }
    case "synthesis": {
      const latest = item.syntheses.at(-1);
      if (latest?.text === command.text) return item;
      return { ...item, syntheses: [...item.syntheses, { version: item.syntheses.length + 1, text: command.text, reviewed: false }] };
    }
    case "review-synthesis": {
      const latest = item.syntheses.at(-1);
      if (latest?.version !== command.version) return "stale-synthesis";
      if (latest.reviewed) return item;
      return { ...item, syntheses: [...item.syntheses.slice(0, -1), { ...latest, reviewed: true }] };
    }
    case "lifecycle":
      return item.lifecycle === command.lifecycle ? item : { ...item, lifecycle: command.lifecycle };
  }
}
