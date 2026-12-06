import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { TRPCError } from "@trpc/server";
import { Effect } from "effect";
import fc from "fast-check";
import { answerSchema, validateAnswer } from "../server/answer.ts";
import { openConversationRepository } from "../server/conversations.ts";
import { createDiscussionService } from "../server/discussion-service.ts";
import { createDiscussionRepository } from "../server/discussions.ts";
import { boundedPrompt } from "../server/model.ts";
import { createRagLibrary } from "../server/rag/library.ts";
import { fixtureRag } from "../server/rag/index.ts";
import { localByteBlobs, localReadingBlobs, rankPassages, readingPassages } from "../server/readings.ts";

test("validation keeps the answer and only allows supplied citation IDs and bounded widget variants", () => {
  const supplied = ["passage:0", "passage:20"];
  fc.assert(fc.property(fc.array(fc.oneof(fc.string(), fc.constantFrom(...supplied)), { maxLength: 12 }), fc.integer({ min: 1 }), (citationIds, badIndex) => {
    const answer = validateAnswer({
      text: "Response",
      citations: citationIds,
      widgets: [{
        kind: "timeline", title: "Timeline", setup: [], question: "What follows?",
        cases: [{ label: "One", events: [], outcome: "An outcome" }], initialCase: badIndex,
        summary: "One event occurred",
      }, {
        kind: "estimator", title: "Estimator", workers: { min: 1, start: 3, max: 2 },
        ratePerWorker: 1, destinationLimit: 10, assumption: "Illustrative",
      }],
    }, new Set(supplied));
    assert.deepEqual(answer, {
      version: 1,
      text: "Response",
      citations: [...new Set(citationIds.filter((id) => supplied.includes(id)))],
      widgets: [{ kind: "unsupported", title: "Timeline", summary: "One event occurred" }],
    });
  }));
});

test("passages keep stable offsets and model context includes only excerpts within budget", () => {
  const suffix = "fencing rejects a stale write";
  const fullText = `${"x".repeat(799)}🚀 ${"baseline no match ".repeat(140)}${suffix}`;
  const passages = readingPassages("reading", fullText);
  assert.ok(passages.every(({ start, end, text, id }) => text === fullText.slice(start, end) && id === `reading:${start}`));
  assert.ok(passages[0].text.endsWith("x"));
  assert.ok(passages[1].text.startsWith("🚀"));
  const selected = rankPassages(passages, "How does fencing reject a stale write?");
  assert.ok(selected[0].text.includes(suffix));
  const prompt = boundedPrompt("What follows?", selected, [{ question: "old", answer: fullText }], 1000);
  assert.ok(prompt);
  const encoded = JSON.stringify(prompt);
  assert.ok(encoded.length <= 1000);
  assert.ok(!encoded.includes(fullText));
  assert.ok(encoded.includes(suffix));
});

test("one failed turn persists and an attempt-scoped retry cannot create or overwrite another turn", async () => {
  const { connection, repository, close } = await openConversationRepository(":memory:");
  const id = randomUUID();
  await repository.create({ id, title: "Example", createdAt: new Date().toISOString() });
  let calls = 0;
  const discussion = createDiscussionService(repository, await createDiscussionRepository(connection.sql), localReadingBlobs(undefined),
    (_prompt, attempt) => {
      calls++;
      return attempt === 1 ? Effect.fail("provider" as const)
        : Effect.succeed({ version: 1 as const, text: "Recovered", citations: [], widgets: [] });
    },
    { timeoutMs: 1000, maxInputChars: 1000 });
  try {
    const input = { id: randomUUID(), conversationId: id, question: "What happens?", sourceId: null };
    const failed = await discussion.ask(input);
    assert.equal(failed?.failure, "provider");
    assert.deepEqual(await discussion.ask(input), failed);
    await Promise.all([discussion.retry(id, input.id, 1), discussion.retry(id, input.id, 1)]);
    const thread = await discussion.thread(id);
    assert.equal(calls, 2);
    assert.equal(thread.turns.length, 1);
    assert.equal(thread.turns[0].id, input.id);
    assert.equal(thread.turns[0].question, input.question);
    assert.equal(thread.turns[0].attempt, 2);
    assert.equal(thread.turns[0].answer?.text, "Recovered");
  } finally {
    await close();
  }
});


test("reading submissions replay exactly and conflicting uploads preserve the committed blob", async () => {
  const root = await mkdtemp(join(tmpdir(), "lab-reading-"));
  const { connection, repository, close } = await openConversationRepository(":memory:");
  const conversationId = randomUUID();
  await repository.create({ id: conversationId, title: "Example", createdAt: new Date().toISOString() });
  const discussion = createDiscussionService(repository, await createDiscussionRepository(connection.sql), localReadingBlobs(root),
    () => Effect.fail("provider" as const), { timeoutMs: 1000, maxInputChars: 1000 });
  const input = { conversationId, id: randomUUID(), title: "Original", text: "Read this.", filename: "original.md" };
  const conflict = (error: unknown) => error instanceof TRPCError && error.code === "CONFLICT";
  try {
    const [first, replay] = await Promise.all([discussion.addReading(input), discussion.addReading(input)]);
    assert.deepEqual(first, replay);
    await assert.rejects(discussion.addReading({ ...input, title: "Changed" }), conflict);
    await assert.rejects(discussion.addReading({ ...input, text: "Changed" }), conflict);
    assert.deepEqual((await discussion.thread(conversationId)).sources, [first]);
    assert.equal((await discussion.read(conversationId, input.id)).text, input.text);

    const race = { ...input, id: randomUUID() };
    const contenders = await Promise.allSettled([
      discussion.addReading(race), discussion.addReading({ ...race, text: "Another file" }),
    ]);
    assert.equal(contenders.filter(({ status }) => status === "fulfilled").length, 1);
    const winnerText = contenders[0].status === "fulfilled" ? race.text : "Another file";
    assert.equal((await discussion.read(conversationId, race.id)).text, winnerText);
  } finally {
    await close();
    await rm(root, { recursive: true, force: true });
  }
});

test("unversioned answers read as version one", () => {
  const legacy = { text: "Saved answer", citations: [], widgets: [] };
  assert.deepEqual(answerSchema.parse(legacy), { version: 1, ...legacy });
  assert.equal(answerSchema.safeParse({ version: 2, ...legacy }).success, false);
});


test("a Library outage is disclosed while chat still answers and skipping Library bypasses search", async (t) => {
  const { connection, repository, close } = await openConversationRepository(":memory:");
  t.after(close);
  const conversationId = randomUUID();
  await repository.create({ id: conversationId, title: "Library outage", createdAt: new Date().toISOString() });
  const { embedder, index } = fixtureRag();
  let searches = 0;
  const rag = await createRagLibrary(connection.sql, localByteBlobs(undefined), embedder, {
    ...index,
    async search() {
      searches++;
      throw new Error("Fixture outage");
    },
  });
  const source = await rag.add({ title: "Example", kind: "text", text: "Example indexed content." });
  assert.equal(source.status, "ready");
  const service = createDiscussionService(repository, await createDiscussionRepository(connection.sql), localReadingBlobs(undefined),
    (prompt) => Effect.succeed({ version: 1 as const, text: prompt.question, citations: [], widgets: [] }),
    { timeoutMs: 1000, maxInputChars: 1000 }, undefined, rag);
  const question = { id: randomUUID(), conversationId, question: "Example question", sourceId: null };
  const answered = await service.ask(question);
  assert.equal(answered?.status, "answered");
  assert.equal(answered.answer?.text, question.question);
  assert.equal(answered.answer?.libraryUnavailable, true);
  const skipped = await service.ask({ ...question, id: randomUUID(), useLibrary: false });
  assert.equal(skipped?.answer?.libraryUnavailable, undefined);
  assert.equal(searches, 1);
});
