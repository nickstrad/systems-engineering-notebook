import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { TRPCError } from "@trpc/server";
import { Effect, Result } from "effect";
import fc from "fast-check";
import { parseServerConfig } from "../server/config.ts";
import { openConversationRepository } from "../server/conversations.ts";
import { appRouter } from "../server/router.ts";

test("server model configuration validates limits and ignores gateway settings in test mode", () => {
  const root = "/workspace";
  const defaults = parseServerConfig({}, "development", root);
  assert.equal(defaults.databasePath, "/workspace/.data/workspace.sqlite");
  assert.equal(defaults.model.id, "google/gemini-2.5-flash-lite");
  assert.equal(defaults.model.mode, "fixture");
  const gatewayEnv = { LAB_MODEL_MODE: "gateway", AI_API: "fake-alias" };
  assert.equal(parseServerConfig(gatewayEnv, "development", root).model.gatewayApiKey, "fake-alias");
  assert.equal(parseServerConfig({ ...gatewayEnv, AI_GATEWAY_API_KEY: "fake-primary" }, "development", root).model.gatewayApiKey, "fake-primary");
  assert.equal(parseServerConfig(gatewayEnv, "test", root).model.mode, "fixture");
  assert.equal(parseServerConfig(gatewayEnv, "test", root).model.gatewayApiKey, undefined);
  assert.throws(() => parseServerConfig({ LAB_MODEL_MODE: "gateway" }, "development", root), /requires AI_GATEWAY_API_KEY/);
  assert.throws(() => parseServerConfig({ LAB_MODEL_TIMEOUT_MS: "invalid" }, "development", root), /LAB_MODEL_TIMEOUT_MS/);
});

test("test mode never uses the regular database path or ambient gateway limits", () => {
  const env = { LAB_DB_PATH: "/personal/workspace.sqlite", LAB_MODEL_TIMEOUT_MS: "invalid" };
  assert.equal(parseServerConfig(env, "test", "/workspace").databasePath, ":memory:");
  assert.equal(parseServerConfig({
    ...env, LAB_TEST_DB_PATH: "/tmp/isolated/workspace.sqlite",
  }, "test", "/workspace").databasePath, "/tmp/isolated/workspace.sqlite");
});

test("repeated creation attempts preserve the original record and leave one row per ID after reopen", async () => {
  await fc.assert(fc.asyncProperty(
    fc.uniqueArray(fc.uuid(), { minLength: 1, maxLength: 5 }),
    fc.array(fc.nat({ max: 9 }), { minLength: 1, maxLength: 20 }),
    async (ids, picks) => {
      const directory = mkdtempSync(join(tmpdir(), "lab-workspace-"));
      const path = join(directory, "workspace.sqlite");
      try {
        const records = new Map();
        const initial = await openConversationRepository(path);
        try {
          for (const [index, pick] of picks.entries()) {
            const id = ids[pick % ids.length];
            const attempt = { id, title: `Conversation ${index}`, createdAt: new Date(index).toISOString() };
            if (!records.has(id)) records.set(id, attempt);
            assert.deepEqual(await initial.repository.create(attempt), records.get(id));
          }
        } finally {
          await initial.close();
        }
        const reopened = await openConversationRepository(path);
        try {
          assert.deepEqual(await reopened.repository.list(), [...records.values()].reverse());
          for (const [id, record] of records) assert.deepEqual(await reopened.repository.find(id), record);
        } finally {
          await reopened.close();
        }
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    },
  ));
});

test("router exposes typed missing and conflicting conversation errors", async () => {
  const { repository, close } = await openConversationRepository(":memory:");
  try {
    const caller = appRouter.createCaller({ conversations: repository, ownerId: "test-owner" });
    const id = randomUUID();
    const result = <T>(operation: () => Promise<T>) =>
      Effect.tryPromise({ try: operation, catch: (error) => {
        if (error instanceof TRPCError) return error.code;
        throw error;
      } }).pipe(Effect.result, Effect.runPromise);

    const missing = await result(() => caller.conversations.get({ id }));
    assert.ok(Result.isFailure(missing));
    assert.equal(missing.failure, "NOT_FOUND");
    const conversation = await caller.conversations.create({ id, title: "  Lease design  " });
    assert.equal(conversation.title, "Lease design");
    assert.deepEqual(await caller.conversations.create({ id, title: "Lease design" }), conversation);
    const conflict = await result(() => caller.conversations.create({ id, title: "Different title" }));
    assert.ok(Result.isFailure(conflict));
    assert.equal(conflict.failure, "CONFLICT");
    assert.deepEqual(await caller.conversations.list(), [conversation]);
  } finally {
    await close();
  }
});
