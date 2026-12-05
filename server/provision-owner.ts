import { loadServerEnvironment, parseServerConfig } from "./config.ts";
import { postgresConnection, sqliteConnection } from "./database.ts";
import { createWorkspaceAuth, provisionOwner, readAuthSecret, readOwnerCredentials } from "./owner-auth.ts";

const root = process.cwd();
const mode = "development";
try {
  const env = loadServerEnvironment(mode, root);
  const secret = readAuthSecret(env, mode);
  const owner = readOwnerCredentials(env, mode);
  const { databasePath, postgresUrl } = parseServerConfig(env, mode, root);
  if (!postgresUrl && databasePath === ":memory:") throw new Error("Use a persistent SQLite path to provision the owner.");
  const connection = postgresUrl ? postgresConnection(postgresUrl) : sqliteConnection(databasePath);
  try {
    await createWorkspaceAuth(connection, secret, false);
    await provisionOwner(connection, owner);
  } finally {
    await connection.close();
  }
  process.stdout.write("Workspace owner provisioned. Remove the bootstrap password from your environment.\n");
} catch (error) {
  const message = error instanceof Error ? error.message : "Owner provisioning failed.";
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}
