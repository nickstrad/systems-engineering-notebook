import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { getMigrations } from "better-auth/db/migration";
import { z } from "zod";

const loopbackHosts = ["127.0.0.1", "127.0.0.1:*", "localhost", "localhost:*"];

export function readAuthSecret(env: NodeJS.ProcessEnv, mode: string) {
  const secret = mode === "test" ? env.LAB_TEST_AUTH_SECRET : env.LAB_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(`${mode === "test" ? "LAB_TEST_AUTH_SECRET" : "LAB_AUTH_SECRET"} must contain at least 32 characters.`);
  }
  return secret;
}

const credentials = z.object({
  email: z.string().trim().pipe(z.email()).transform((email) => email.toLowerCase()),
  password: z.string().min(12).max(128),
});

export function readOwnerCredentials(env: NodeJS.ProcessEnv, mode: string) {
  const prefix = mode === "test" ? "LAB_TEST_OWNER_" : "LAB_OWNER_";
  const result = credentials.safeParse({ email: env[`${prefix}EMAIL`], password: env[`${prefix}PASSWORD`] });
  if (!result.success) throw new Error(`Provide ${prefix}EMAIL and a 12–128 character ${prefix}PASSWORD.`);
  return result.data;
}

export async function createWorkspaceAuth(database: DatabaseSync, secret: string, testMode: boolean) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS workspace_owner (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
      user_id TEXT NOT NULL UNIQUE
    ) STRICT;
  `);
  const owner = database.prepare("SELECT user_id FROM workspace_owner WHERE singleton = 1");
  const isOwner = (userId: string) => owner.get()?.user_id === userId;
  const auth = betterAuth({
    database,
    secret,
    basePath: "/api/auth",
    baseURL: { allowedHosts: loopbackHosts, protocol: "http" },
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    telemetry: { enabled: false },
    advanced: {
      cookiePrefix: testMode ? "engineering-lab-test" : "engineering-lab",
      trustedProxyHeaders: false,
      useSecureCookies: false,
    },
    databaseHooks: {
      session: {
        create: {
          async before(session) {
            if (!isOwner(session.userId)) throw new APIError("FORBIDDEN", { message: "Owner account required." });
          },
        },
      },
    },
  });
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();

  return {
    auth,
    async ownerFrom(headers: Headers) {
      const session = await auth.api.getSession({ headers, query: { disableCookieCache: true, disableRefresh: true } });
      return session && isOwner(session.user.id) ? session.user.id : null;
    },
  };
}

export async function provisionOwner(database: DatabaseSync, input: z.infer<typeof credentials>) {
  const { email, password } = credentials.parse(input);
  const id = randomUUID();
  const now = new Date().toISOString();
  const hashedPassword = await hashPassword(password);
  database.exec("BEGIN IMMEDIATE");
  try {
    if (database.prepare("SELECT 1 FROM workspace_owner UNION ALL SELECT 1 FROM user LIMIT 1").get()) {
      throw new Error("This database already has an owner or an existing auth account.");
    }
    database.prepare(`
      INSERT INTO user (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, 'Workspace owner', ?, 0, ?, ?)
    `).run(id, email, now, now);
    database.prepare(`
      INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt)
      VALUES (?, ?, 'credential', ?, ?, ?, ?)
    `).run(randomUUID(), id, id, hashedPassword, now, now);
    database.prepare("INSERT INTO workspace_owner (singleton, user_id) VALUES (1, ?)").run(id);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export async function ensureTestOwner(database: DatabaseSync, input: z.infer<typeof credentials>) {
  const saved = database.prepare(`
    SELECT user.email, account.password FROM workspace_owner
    JOIN user ON user.id = workspace_owner.user_id
    JOIN account ON account.userId = user.id AND account.providerId = 'credential'
    WHERE workspace_owner.singleton = 1
  `).get();
  if (!saved) return provisionOwner(database, input);
  if (saved.email !== input.email || typeof saved.password !== "string" ||
      !await verifyPassword({ hash: saved.password, password: input.password })) {
    throw new Error("The test database already has a different owner credential.");
  }
}
