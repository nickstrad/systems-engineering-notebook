import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { loadServerEnvironment, parseServerConfig } from "./config.ts";
import { postgresConnection, sqliteConnection } from "./database.ts";
import { createWorkspaceAuth, provisionOwner, readAuthSecret, readOwnerCredentials } from "./owner-auth.ts";

const root = process.cwd();
const production = process.argv.includes("--production");
const mode = "development";

function productionDatabase(connectionString: string | undefined) {
  let url: URL | undefined;
  try {
    if (connectionString) url = new URL(connectionString);
  } catch {
    // Avoid printing the connection string or its credentials on parse errors.
  }
  if (!url || !["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname.endsWith(".neon.tech") ||
      !url.username || !url.password || url.pathname.length <= 1 ||
      !["require", "verify-ca", "verify-full"].includes(url.searchParams.get("sslmode") ?? "")) {
    throw new Error("Paste the full production Neon Postgres connection URL from Neon, including sslmode=require.");
  }
  return url.href;
}

async function promptForProductionOwner() {
  if (!process.stdin.isTTY || !process.stderr.isTTY) {
    throw new Error("Run make owner-prod from an interactive terminal.");
  }
  let hidden = false;
  const output = new Writable({
    write(chunk, encoding, callback) {
      if (hidden) callback();
      else process.stderr.write(chunk, encoding, callback);
    },
  });
  const terminal = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  const cancelled = new AbortController();
  terminal.once("close", () => cancelled.abort());
  const options = { signal: cancelled.signal };
  async function askSecret(prompt: string) {
    hidden = true;
    process.stderr.write(prompt);
    try {
      return await terminal.question("", options);
    } finally {
      hidden = false;
      process.stderr.write("\n");
    }
  }
  try {
    const LAB_POSTGRES_URL = productionDatabase(await askSecret("Production Neon connection URL: "));
    const LAB_OWNER_EMAIL = await terminal.question("Owner sign-in email: ", options);
    const LAB_OWNER_PASSWORD = await askSecret("Owner sign-in password (12–128 characters): ");
    return { LAB_POSTGRES_URL, LAB_OWNER_EMAIL, LAB_OWNER_PASSWORD };
  } catch (error) {
    if (cancelled.signal.aborted) throw new Error("Owner provisioning cancelled.");
    throw error;
  } finally {
    terminal.close();
  }
}

function openOwnerDatabase(env: Record<string, string | undefined>) {
  if (production) return postgresConnection(productionDatabase(env.LAB_POSTGRES_URL));
  const { databasePath, postgresUrl } = parseServerConfig(env, mode, root);
  if (postgresUrl) return postgresConnection(postgresUrl);
  if (databasePath === ":memory:") throw new Error("Use a persistent SQLite path to provision the owner.");
  return sqliteConnection(databasePath);
}

try {
  const env = production ? await promptForProductionOwner() : loadServerEnvironment(mode, root);
  // Production uses this transient secret only to initialize the auth schema. The
  // existing Vercel secret signs sessions, and the owner's password is hashed independently.
  const secret = production ? randomBytes(32).toString("hex") : readAuthSecret(env, mode);
  const owner = readOwnerCredentials(env, mode);
  const connection = openOwnerDatabase(env);
  try {
    await createWorkspaceAuth(connection, secret, false);
    await provisionOwner(connection, owner);
  } finally {
    await connection.close();
  }
  process.stdout.write(production
    ? "Production owner provisioned in Neon. Use the email and password you entered to sign in.\n"
    : "Workspace owner provisioned. Remove the bootstrap password from your environment.\n");
} catch (error) {
  const message = error instanceof Error ? error.message : "Owner provisioning failed.";
  const safeMessage = production ? message.replace(/postgres(?:ql)?:\/\/\S+/gi, "[connection URL hidden]") : message;
  process.stderr.write(`${safeMessage}\n`);
  process.exitCode = 1;
}
