import { createHash } from "node:crypto";
import { tableSyntax, type SqlDatabase } from "./database.ts";
import { TRPCError } from "@trpc/server";
import type { ConversationRepository } from "./conversations.ts";
import { investigationSchema, newInvestigation, updateInvestigation, type Investigation,
  type InvestigationCommand, type InvestigationFailure, type ItemInput } from "./investigation.ts";

const failureMessages: Record<InvestigationFailure, string> = {
  "stale-design": "The accepted design changed. Compare against the current design before saving or accepting.",
  "invalid-reference": "This action requires a matching item, brief, design version and linked project revision.",
  "duplicate-run": "This run ID is already attached with different content.",
  "closed-proposal": "This proposal has already been reviewed or could not be found.",
  "stale-synthesis": "The synthesis changed. Read its latest version before reviewing.",
};

export async function createInvestigationStore(db: SqlDatabase, conversations: ConversationRepository) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS engineering_investigations (
      conversation_id TEXT PRIMARY KEY REFERENCES conversations(id),
      revision INTEGER NOT NULL,
      payload TEXT NOT NULL
    )${tableSyntax(db).strict};
  `);
  const read = db.statement("SELECT revision, payload FROM engineering_investigations WHERE conversation_id = ?");
  const list = db.statement(`
    SELECT i.payload FROM engineering_investigations i
    JOIN conversations c ON c.id = i.conversation_id
    ORDER BY c.created_at DESC, c.${db.orderColumn} DESC
  `);
  const insert = db.statement(`
    INSERT INTO engineering_investigations (conversation_id, revision, payload)
    VALUES (?, 1, ?) ON CONFLICT (conversation_id) DO NOTHING
  `);
  const update = db.statement(`
    UPDATE engineering_investigations SET revision = revision + 1, payload = ?
    WHERE conversation_id = ? AND revision = ?
  `);
  async function load(id: string) {
    const row = await read.get(id);
    if (!row) return null;
    return { revision: Number(row.revision), item: readItem(row.payload) };
  }
  function conflict(message = "The item changed in another view. Review the current version and try again."): never {
    throw new TRPCError({ code: "CONFLICT", message });
  }
  async function requireConversation(id: string) {
    if (!await conversations.find(id)) throw new TRPCError({ code: "NOT_FOUND" });
  }
  async function requireItem(id: string) {
    const current = await load(id);
    if (!current) throw new TRPCError({ code: "NOT_FOUND" });
    return current;
  }
  return {
    async list() {
      return (await list.all()).map(({ payload }) => {
        const { conversationId, title, objective, lifecycle, briefs, project, runs } = readItem(payload);
        const reportedRunCount = runs.filter((run) => run.provenance === "reported").length;
        return {
          conversationId, title, objective, lifecycle,
          briefVersion: briefs.at(-1)?.version ?? null,
          hasProject: project !== null,
          reportedRunCount,
          illustrativeRunCount: runs.length - reportedRunCount,
        };
      });
    },
    async get(id: string) {
      await requireConversation(id);
      return load(id);
    },
    async create(id: string, input: ItemInput) {
      await requireConversation(id);
      const initial = newInvestigation(id, input);
      await insert.run(id, JSON.stringify(initial));
      const saved = await requireItem(id);
      const { title, objective, scope, designs } = saved.item;
      if (title !== input.title || objective !== input.objective || scope !== input.scope || designs[0].text !== input.initialDesign) {
        conflict("This conversation already has an engineering item.");
      }
      return saved;
    },
    async apply(id: string, expectedRevision: number, command: InvestigationCommand) {
      const current = await requireItem(id);
      const next = updateInvestigation(current.item, command);
      if (typeof next === "string") conflict(failureMessages[next]);
      if (next === current.item) return current;
      if (current.revision !== expectedRevision) conflict();
      if ((await update.run(JSON.stringify(next), id, expectedRevision)).changes !== 1) conflict();
      return { revision: expectedRevision + 1, item: next };
    },
    async exportBrief(id: string, version: number) {
      const { item } = await requireItem(id);
      return briefExport(item, version);
    },
  };
}

function readItem(payload: unknown) {
  return investigationSchema.parse(JSON.parse(String(payload)));
}

function briefExport(item: Investigation, version: number) {
  const brief = item.briefs.find((candidate) => candidate.version === version);
  const design = item.designs.find((candidate) => candidate.version === brief?.designVersion);
  if (!brief || !design) throw new TRPCError({ code: "NOT_FOUND" });
  const content = { schemaVersion: 1, investigationId: item.conversationId, title: item.title, design, brief };
  return { content, sha256: createHash("sha256").update(JSON.stringify(content)).digest("hex") };
}

export type InvestigationStore = Awaited<ReturnType<typeof createInvestigationStore>>;
