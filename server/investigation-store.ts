import { createHash } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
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

export function createInvestigationStore(db: DatabaseSync, conversations: ConversationRepository) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS engineering_investigations (
      conversation_id TEXT PRIMARY KEY REFERENCES conversations(id),
      revision INTEGER NOT NULL,
      payload TEXT NOT NULL
    ) STRICT;
  `);
  const read = db.prepare("SELECT revision, payload FROM engineering_investigations WHERE conversation_id = ?");
  const insert = db.prepare(`
    INSERT INTO engineering_investigations (conversation_id, revision, payload)
    VALUES (?, 1, ?) ON CONFLICT (conversation_id) DO NOTHING
  `);
  const update = db.prepare(`
    UPDATE engineering_investigations SET revision = revision + 1, payload = ?
    WHERE conversation_id = ? AND revision = ?
  `);
  function load(id: string) {
    const row = read.get(id);
    if (!row) return null;
    return { revision: Number(row.revision), item: investigationSchema.parse(JSON.parse(String(row.payload))) };
  }
  function conflict(message = "The item changed in another view. Review the current version and try again."): never {
    throw new TRPCError({ code: "CONFLICT", message });
  }
  function requireConversation(id: string) {
    if (!conversations.find(id)) throw new TRPCError({ code: "NOT_FOUND" });
  }
  function requireItem(id: string) {
    const current = load(id);
    if (!current) throw new TRPCError({ code: "NOT_FOUND" });
    return current;
  }
  return {
    get(id: string) {
      requireConversation(id);
      return load(id);
    },
    create(id: string, input: ItemInput) {
      requireConversation(id);
      const initial = newInvestigation(id, input);
      insert.run(id, JSON.stringify(initial));
      const saved = requireItem(id);
      const { title, objective, scope, designs } = saved.item;
      if (title !== input.title || objective !== input.objective || scope !== input.scope || designs[0].text !== input.initialDesign) {
        conflict("This conversation already has an engineering item.");
      }
      return saved;
    },
    apply(id: string, expectedRevision: number, command: InvestigationCommand) {
      const current = requireItem(id);
      const next = updateInvestigation(current.item, command);
      if (typeof next === "string") conflict(failureMessages[next]);
      if (next === current.item) return current;
      if (current.revision !== expectedRevision) conflict();
      if (update.run(JSON.stringify(next), id, expectedRevision).changes !== 1) conflict();
      return { revision: expectedRevision + 1, item: next };
    },
    exportBrief(id: string, version: number) {
      const { item } = requireItem(id);
      return briefExport(item, version);
    },
  };
}

function briefExport(item: Investigation, version: number) {
  const brief = item.briefs.find((candidate) => candidate.version === version);
  const design = item.designs.find((candidate) => candidate.version === brief?.designVersion);
  if (!brief || !design) throw new TRPCError({ code: "NOT_FOUND" });
  const content = { schemaVersion: 1, investigationId: item.conversationId, title: item.title, design, brief };
  return { content, sha256: createHash("sha256").update(JSON.stringify(content)).digest("hex") };
}

export type InvestigationStore = ReturnType<typeof createInvestigationStore>;
