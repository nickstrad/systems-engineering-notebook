import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { Effect } from "effect";
import { readWebEvidence } from "../server/answer.ts";
import { openConversationRepository } from "../server/conversations.ts";
import { createDiscussionService } from "../server/discussion-service.ts";
import { createDiscussionRepository } from "../server/discussions.ts";
import { createModelCatalog, readGatewayModels } from "../server/model-catalog.ts";
import { answerInstructions, getGatewayAnswer } from "../server/model.ts";
import { localReadingBlobs } from "../server/readings.ts";

const rawModel = {
  id: "provider/model",
  name: "Gateway model",
  type: "language",
  tags: ["reasoning", "tool-use"],
  modalities: { input: ["text"], output: ["text"] },
  context_window: 128_000,
  pricing: { input: "0.0000001", output: "0.0000004" },
};

test("catalog uses canonical tool-capable text models and converts per-token prices", () => {
  const models = readGatewayModels({ data: [
    rawModel,
    { ...rawModel, id: "provider/media", modalities: { input: ["text"], output: ["image"] } },
    { ...rawModel, id: "provider/no-tools", tags: [] },
    { ...rawModel, id: "provider/model-batch" },
  ] });
  const rounded = models.map((entry) => ({ ...entry, inputPerMillion: Number(entry.inputPerMillion?.toFixed(4)), outputPerMillion: Number(entry.outputPerMillion?.toFixed(4)) }));
  assert.deepEqual(rounded, [{
    id: "provider/model", name: "Gateway model", reasoning: true, description: null,
    contextTokens: 128_000, inputPerMillion: 0.1, outputPerMillion: 0.4,
  }]);
});

test("catalog shares a fetch and remembers the last successful list after an outage", async () => {
  let count = 0;
  let time = 0;
  const catalog = createModelCatalog({ mode: "gateway", id: rawModel.id }, async () => {
    count++;
    return count === 1 ? Response.json({ data: [rawModel] }) : new Response(null, { status: 503 });
  }, () => time);
  await Promise.all([catalog.require(rawModel.id), catalog.list()]);
  assert.equal(count, 1);
  await assert.rejects(catalog.require("provider/misspelled"), /no longer available/);
  time += 300_001;
  assert.equal((await catalog.list()).status, "cached");
  assert.equal(await catalog.require(rawModel.id), rawModel.id);
  assert.equal(count, 2);
});

test("a conversation choice persists and a retry keeps the original turn model", async () => {
  const { connection, repository, close } = await openConversationRepository(":memory:");
  try {
    const conversationId = randomUUID();
    await repository.create({ id: conversationId, title: "Model choice", createdAt: new Date().toISOString() });
    const models = createModelCatalog({ mode: "fixture", id: rawModel.id }, () => {
      throw new Error("Fixture mode must never contact the catalog");
    });
    const turns = await createDiscussionRepository(connection.sql);
    const discussion = createDiscussionService(repository, turns, localReadingBlobs(undefined), (_prompt, attempt, id) =>
      attempt === 1 ? Effect.fail("provider" as const)
        : Effect.succeed({ text: `Recovered on ${id}`, citations: [], widgets: [], version: 1 as const }),
    { maxInputChars: 1000, timeoutMs: 1000 }, models);
    await assert.rejects(discussion.selectModel(conversationId, "provider/misspelled"), /no longer available/);
    await discussion.selectModel(conversationId, "fixture/reasoning");
    const input = { id: randomUUID(), question: "What is compaction?", sourceId: null, conversationId, expectedModelId: "fixture/reasoning" };
    const failed = await discussion.ask(input);
    assert.equal(failed?.modelId, "fixture/reasoning");
    await discussion.selectModel(conversationId, null);
    assert.deepEqual(await discussion.ask(input), failed);
    await assert.rejects(discussion.ask({ ...input, id: randomUUID() }), /conversation model changed/);
    const retried = await discussion.retry(conversationId, input.id, 1);
    assert.equal(retried?.answer?.text, "Recovered on fixture/reasoning");
    assert.equal((await discussion.models(conversationId)).selectedId, null);
  } finally {
    await close();
  }
});

test("general knowledge stays enabled with and without a reading and web links come from tool results", () => {
  assert.match(answerInstructions(false), /No reading is attached\. Answer normally from general knowledge/);
  assert.match(answerInstructions(true), /reading is optional context/);
  assert.match(answerInstructions(true), /Use web search/);
  const valid = { title: "Primary reference", url: "https://example.org/research" };
  assert.deepEqual(readWebEvidence([{ results: [valid, { title: "Script", url: "javascript:alert(1)" }, valid] }]), [valid]);
});

test("search context excludes prior turns and reading content", async () => {
  const privateContext = {
    question: "What does write amplification mean?",
    history: [{ question: "Private history", answer: "Earlier private answer" }],
    passages: [{ id: "reading:0", text: "Private reading excerpt" }],
  };
  const calls: { prompt: string; search: boolean }[] = [];
  const reply = await getGatewayAnswer(privateContext, 1000, async (step) => {
    calls.push(step);
    return { text: '{"text":"Answer","citations":[]}', searchOutputs: step.search ? [{ results: [
      { title: "Public reference", url: "https://example.org/reference", snippet: "Public evidence" },
    ] }] : [] };
  });
  assert.equal(calls.length, 2);
  assert.deepEqual(JSON.parse(calls[0].prompt), { question: privateContext.question });
  assert.equal(calls[0].search, true);
  assert.equal(calls[1].search, false);
  assert.match(calls[1].prompt, /Private reading excerpt/);
  assert.match(calls[1].prompt, /Public evidence/);
  assert.deepEqual(reply.webSources, [{ title: "Public reference", url: "https://example.org/reference" }]);
  const failed = await getGatewayAnswer({ ...privateContext, history: [], passages: [] }, 1000, async () =>
    ({ text: "General answer", searchOutputs: [{ error: "timeout" }] }));
  assert.equal(failed.webSearchUnavailable, true);
});

test("a full context budget keeps recent passages and makes room for public evidence", async () => {
  const full = {
    question: "When does this mechanism work?",
    history: [{ question: "Earlier question", answer: "x".repeat(600) }],
    passages: [{ id: "reading:0", text: "Most relevant excerpt" }],
  };
  const budget = JSON.stringify(full).length;
  const result = await getGatewayAnswer(full, budget, async (step) => {
    if (step.search) return { text: "Research", searchOutputs: [{ results: [
      { title: "Reference", url: "https://example.org", snippet: "Public support" },
    ] }] };
    assert.ok(step.prompt.length <= budget);
    assert.match(step.prompt, /Most relevant excerpt/);
    assert.match(step.prompt, /Public support/);
    assert.doesNotMatch(step.prompt, /Earlier question/);
    return { text: "Answer" };
  });
  assert.equal(result.webSearchUnavailable, false);
  assert.equal(result.webSources.length, 1);
});

test("only passages retained for synthesis can be cited", async () => {
  const prompt = {
    question: "What matters here?", history: [],
    passages: [{ id: "reading:0", text: "Relevant" }, { id: "reading:1", text: "x".repeat(250) }],
  };
  const result = await getGatewayAnswer(prompt, JSON.stringify(prompt).length, async (step) =>
    step.search ? { text: "", searchOutputs: [{ results: [{ title: "Reference", url: "https://example.org" }] }] }
      : { text: "Answer" });
  assert.deepEqual(result.passages.map(({ id }) => id), ["reading:0"]);
});
