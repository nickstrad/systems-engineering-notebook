import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { openConversationRepository } from "../server/conversations.ts";
import { createWorkspaceAuth, ensureTestOwner, provisionOwner, readAuthSecret, readOwnerCredentials } from "../server/owner-auth.ts";

test("bootstrap atomically creates one owner and cannot replace that owner's password", async () => {
  const { connection, database, close } = await openConversationRepository(":memory:");
  try {
    const { auth, ownerFrom } = await createWorkspaceAuth(connection, randomBytes(32).toString("hex"), true);
    const first = { email: "owner@example.invalid", password: "first-test-owner-password" };
    const contenders = await Promise.allSettled([
      provisionOwner(connection, first),
      provisionOwner(connection, { email: "second@example.invalid", password: "second-test-owner-password" }),
    ]);
    assert.equal(contenders.filter(({ status }) => status === "fulfilled").length, 1);
    const winning = contenders[0].status === "fulfilled" ? first
      : { email: "second@example.invalid", password: "second-test-owner-password" };
    await assert.rejects(provisionOwner(connection, { ...winning, password: "new-test-owner-password" }), /already has an owner/);
    const credential = database.prepare("SELECT email, password FROM user JOIN account ON account.userId = user.id").get();
    assert.equal(credential?.email, winning.email);
    assert.ok(await verifyPassword({ hash: String(credential?.password), password: winning.password }));
    const headers = new Headers({ host: "127.0.0.1:4713" });
    assert.equal(await ownerFrom(headers), null);
    const signedIn = await auth.api.signInEmail({ headers, body: winning, asResponse: true });
    assert.equal(signedIn.status, 200);
    const cookie = signedIn.headers.get("set-cookie")!.split(";", 1)[0];
    headers.set("cookie", cookie);
    assert.equal(await ownerFrom(headers), (await signedIn.json()).user.id);
  } finally {
    await close();
  }
});

test("a non-owner credential cannot receive a session even if present in the auth tables", async () => {
  const { connection, database, close } = await openConversationRepository(":memory:");
  try {
    const { auth } = await createWorkspaceAuth(connection, randomBytes(32).toString("hex"), true);
    await provisionOwner(connection, { email: "owner@example.invalid", password: "fixture-test-owner-password" });
    const another = { email: "other@example.invalid", password: "fixture-test-other-password" };
    const id = randomUUID();
    const timestamp = new Date().toISOString();
    database.prepare("INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, 'Other', ?, 0, ?, ?)")
      .run(id, another.email, timestamp, timestamp);
    database.prepare(`
      INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
      VALUES (?, ?, 'credential', ?, ?, ?, ?)
    `).run(randomUUID(), id, id, await hashPassword(another.password), timestamp, timestamp);
    const response = await auth.api.signInEmail({
      headers: new Headers({ host: "127.0.0.1:4713" }), body: another, asResponse: true,
    });
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("set-cookie"), null);
  } finally {
    await close();
  }
});

test("test auth ignores ordinary owner credentials and secret", () => {
  const ambient = { LAB_AUTH_SECRET: "a".repeat(32), LAB_OWNER_EMAIL: "personal@example.invalid",
    LAB_OWNER_PASSWORD: "ambient-placeholder-password" };
  assert.throws(() => readAuthSecret(ambient, "test"), /LAB_TEST_AUTH_SECRET/);
  assert.throws(() => readOwnerCredentials(ambient, "test"), /LAB_TEST_OWNER_EMAIL/);
});

test("test bootstrap accepts the same fixture owner after reopening a disposable database", async () => {
  const directory = await mkdtemp(join(tmpdir(), "lab-auth-test-"));
  const path = join(directory, "workspace.sqlite");
  const owner = { email: "test-owner@example.invalid", password: "fixture-test-owner-password" };
  const secret = randomBytes(32).toString("hex");
  try {
    const initial = await openConversationRepository(path);
    let ownerId: unknown;
    try {
      await createWorkspaceAuth(initial.connection, secret, true);
      await ensureTestOwner(initial.connection, owner);
      ownerId = initial.database.prepare("SELECT user_id FROM workspace_owner").get()?.user_id;
    } finally {
      await initial.close();
    }
    const reopened = await openConversationRepository(path);
    try {
      await createWorkspaceAuth(reopened.connection, secret, true);
      await ensureTestOwner(reopened.connection, owner);
      assert.equal(reopened.database.prepare("SELECT user_id FROM workspace_owner").get()?.user_id, ownerId);
      await assert.rejects(ensureTestOwner(reopened.connection, { ...owner, password: "mismatched-fixture-password" }),
        /different owner credential/);
    } finally {
      await reopened.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
