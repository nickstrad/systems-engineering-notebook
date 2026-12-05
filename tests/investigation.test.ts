import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { test } from "node:test";
import { TRPCError } from "@trpc/server";
import fc from "fast-check";
import { openConversationRepository } from "../server/conversations.ts";
import { newInvestigation, updateInvestigation, type Investigation, type InvestigationCommand } from "../server/investigation.ts";
import { createInvestigationStore } from "../server/investigation-store.ts";

const initial = { title: "Fencing", objective: "Reject stale writes", scope: "One resource", initialDesign: "Compare tokens" };
const commitA = "a".repeat(40);
const commitB = "b".repeat(40);
const project = { repository: "https://example.invalid/fencing", commit: commitA };
const briefFields = {
  hypothesis: "Reject old tokens",
  workload: "Delay one write",
  comparison: "No check vs token check",
  oracle: "Read the destination log",
  criteria: "Zero stale writes accepted",
  replay: "Run seed 5",
};

function step(item: Investigation, command: InvestigationCommand) {
  const result = updateInvestigation(item, command);
  assert.ok(typeof result !== "string");
  return result;
}

test("accepting a proposal appends one immutable design and blocks other proposals on that base", () => {
  fc.assert(fc.property(fc.array(fc.string({ minLength: 1, maxLength: 80 }), { minLength: 2, maxLength: 8 }),
    (proposed) => {
      let item = newInvestigation(randomUUID(), initial);
      for (const text of proposed) item = step(item, { type: "propose", base: 1, text });
      const first = step(item, { type: "decide", proposalId: 1, decision: "accept" });
      assert.deepEqual(item.designs, [{ version: 1, text: initial.initialDesign }]);
      assert.deepEqual(first.designs, [...item.designs, { version: 2, text: proposed[0] }]);
      for (let id = 2; id <= proposed.length; id++) {
        assert.equal(updateInvestigation(first, { type: "decide", proposalId: id, decision: "accept" }), "stale-design");
      }
      assert.equal(updateInvestigation(first, { type: "decide", proposalId: 1, decision: "accept" }), "closed-proposal");
      const rejected = step(first, { type: "decide", proposalId: 2, decision: "reject" });
      assert.deepEqual(rejected.designs, first.designs);
    },
  ));
});

test("the store rejects competing writes and keeps exact brief exports pinned", async () => {
  const { connection, repository, close } = await openConversationRepository(":memory:");
  try {
    const id = randomUUID();
    await repository.create({ id, title: "Conversation", createdAt: new Date().toISOString() });
    const store = await createInvestigationStore(connection.sql, repository);
    const saved = await store.create(id, initial);
    await store.apply(id, saved.revision, { type: "brief", designVersion: 1, fields: briefFields });
    await assert.rejects(() => store.apply(id, saved.revision, { type: "lifecycle", lifecycle: "paused" }),
      (error) => error instanceof TRPCError && error.code === "CONFLICT");
    const exported = await store.exportBrief(id, 1);
    const proposal = await store.apply(id, 2, { type: "propose", base: 1, text: "New design" });
    await store.apply(id, proposal.revision, { type: "decide", proposalId: 1, decision: "accept" });
    assert.deepEqual(await store.exportBrief(id, 1), exported);
    assert.equal(exported.content.design.text, initial.initialDesign);
    assert.equal(exported.sha256, createHash("sha256").update(JSON.stringify(exported.content)).digest("hex"));
    assert.equal((await store.get(id))?.item.lifecycle, "active");
  } finally {
    await close();
  }
});

test("evidence reconciles exact references and a changed project revision invalidates the review scope", () => {
  let item = newInvestigation(randomUUID(), initial);
  item = step(item, { type: "brief", designVersion: 1, fields: briefFields });
  item = step(item, { type: "project", project });
  const manifest = {
    schemaVersion: 1 as const, id: "run-1", investigationId: item.conversationId,
    designVersion: 1, briefVersion: 1, project, provenance: "reported" as const,
    summary: "Recorded one rejected write", scope: "One destination with one slow worker",
  };
  assert.equal(updateInvestigation(item, { type: "import", manifest: { ...manifest, briefVersion: 2 } }), "invalid-reference");
  assert.equal(updateInvestigation(item, { type: "import", manifest: { ...manifest, designVersion: 2 } }), "invalid-reference");
  assert.equal(updateInvestigation(item, { type: "import", manifest: { ...manifest, project: { ...project, commit: commitB } } }), "invalid-reference");
  item = step(item, { type: "import", manifest });
  assert.equal(updateInvestigation(item, { type: "import", manifest }), item);
  assert.equal(updateInvestigation(item, { type: "import", manifest: { ...manifest, scope: "Changed" } }), "duplicate-run");
  const verdict = { type: "review", runId: manifest.id, verdict: "pass", note: "Only under the recorded scope." } as const;
  item = step(item, verdict);
  const revisedCriteria = step(item, { type: "brief", designVersion: 1, fields: {
    ...briefFields, criteria: "At most 10 ms to reject a stale write",
  } });
  assert.equal(revisedCriteria.reviews[0].briefVersion, 1);
  assert.equal(revisedCriteria.briefs.at(-1)?.version, 2);
  assert.equal(updateInvestigation(revisedCriteria, verdict), "invalid-reference");

  const later = step(item, { type: "project", project: { ...project, commit: commitB } });
  assert.equal(later.runs[0], item.runs[0]);
  assert.equal(later.reviews[0], item.reviews[0]);
  assert.notEqual(later.project?.revision, later.reviews[0].projectRevision);
  assert.equal(updateInvestigation(later, verdict), "invalid-reference");
});
