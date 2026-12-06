import { randomUUID } from "node:crypto";
import { postgresSql, tableSyntax, type DatabaseConnection } from "./database.ts";
import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { getMigrations } from "better-auth/db/migration";
import { z } from "zod";

const loopbackHosts = ["127.0.0.1", "127.0.0.1:*", "localhost", "localhost:*"];

export function readAuthSecret(env: Record<string, string | undefined>, mode: string) {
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

export function readOwnerCredentials(env: Record<string, string | undefined>, mode: string) {
  const prefix = mode === "test" ? "LAB_TEST_OWNER_" : "LAB_OWNER_";
  const result = credentials.safeParse({ email: env[`${prefix}EMAIL`], password: env[`${prefix}PASSWORD`] });
  if (!result.success) throw new Error(`Provide ${prefix}EMAIL and a 12–128 character ${prefix}PASSWORD.`);
  return result.data;
}

export async function createWorkspaceAuth(connection: DatabaseConnection, secret: string, testMode: boolean, publicOrigin?: string) {
  const { sql } = connection;
  await sql.exec(`
    CREATE TABLE IF NOT EXISTS workspace_owner (
      singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
      user_id TEXT NOT NULL UNIQUE
    )${tableSyntax(sql).strict};
  `);
  const owner = sql.statement("SELECT user_id FROM workspace_owner WHERE singleton = 1");
  const isOwner = async (userId: string) => (await owner.get())?.user_id === userId;
  const auth = betterAuth({
    database: connection.native,
    secret,
    basePath: "/api/auth",
    baseURL: publicOrigin ?? { allowedHosts: loopbackHosts, protocol: "http" },
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    telemetry: { enabled: false },
    advanced: {
      cookiePrefix: testMode ? "engineering-lab-test" : "engineering-lab",
      trustedProxyHeaders: false,
      useSecureCookies: Boolean(publicOrigin),
    },
    databaseHooks: {
      session: {
        create: {
          async before(session) {
            if (!await isOwner(session.userId)) throw new APIError("FORBIDDEN", { message: "Owner account required." });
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
      return session && await isOwner(session.user.id) ? session.user.id : null;
    },
  };
}

export async function provisionOwner(connection: DatabaseConnection, input: z.infer<typeof credentials>) {
  const { email, password } = credentials.parse(input);
  const id = randomUUID();
  const now = new Date().toISOString();
  const hashedPassword = await hashPassword(password);
  const exists = 'SELECT 1 FROM workspace_owner UNION ALL SELECT 1 FROM "user" LIMIT 1';
  const insertUser = `
    INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
    VALUES (?, 'Workspace owner', ?, ${connection.dialect === "sqlite" ? "0" : "false"}, ?, ?)
  `;
  const insertAccount = `
    INSERT INTO account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
    VALUES (?, ?, 'credential', ?, ?, ?, ?)
  `;
  const pinOwner = "INSERT INTO workspace_owner (singleton, user_id) VALUES (1, ?)";
  const alreadyProvisioned = () => new Error("This database already has an owner or an existing auth account.");
  if (connection.dialect === "postgres") {
    const client = await connection.native.connect();
    const sql = postgresSql(client);
    try {
      await sql.exec("BEGIN; LOCK TABLE workspace_owner IN EXCLUSIVE MODE;");
      if (await sql.statement(exists).get()) throw alreadyProvisioned();
      await sql.statement(insertUser).run(id, email, now, now);
      await sql.statement(insertAccount).run(randomUUID(), id, id, hashedPassword, now, now);
      await sql.statement(pinOwner).run(id);
      await sql.exec("COMMIT");
    } catch (error) {
      await sql.exec("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    return;
  }
  const database = connection.native;
  database.exec("BEGIN IMMEDIATE");
  try {
    if (database.prepare(exists).get()) throw alreadyProvisioned();
    database.prepare(insertUser).run(id, email, now, now);
    database.prepare(insertAccount).run(randomUUID(), id, id, hashedPassword, now, now);
    database.prepare(pinOwner).run(id);
    database.exec("COMMIT");
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

export async function ensureTestOwner(connection: DatabaseConnection, input: z.infer<typeof credentials>) {
  const saved = await connection.sql.statement(`
    SELECT "user".email, account.password FROM workspace_owner
    JOIN "user" ON "user".id = workspace_owner.user_id
    JOIN account ON account."userId" = "user".id AND account."providerId" = 'credential'
    WHERE workspace_owner.singleton = 1
  `).get();
  if (!saved) return provisionOwner(connection, input);
  if (saved.email !== input.email || typeof saved.password !== "string" ||
      !await verifyPassword({ hash: saved.password, password: input.password })) {
    throw new Error("The test database already has a different owner credential.");
  }
}
