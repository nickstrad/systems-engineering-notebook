import { createArchiveLibrary } from "./archive-library.ts";
import { readArchiveSnapshot } from "./archive-snapshot.ts";
import { loadServerEnvironment, parseServerConfig } from "./config.ts";
import { postgresConnection, sqliteConnection } from "./database.ts";

const root = process.cwd();
const snapshot = readArchiveSnapshot(root);
const vars = loadServerEnvironment("development", root);
const config = parseServerConfig({ ...vars, LAB_MODEL_MODE: "fixture" }, "development", root);
if (!config.postgresUrl && config.databasePath === ":memory:") throw new Error("Use a persistent database for the archive.");

const connection = config.postgresUrl ? postgresConnection(config.postgresUrl) : sqliteConnection(config.databasePath);
try {
  const library = await createArchiveLibrary(connection.sql);
  const inserted = await library.seed(snapshot);
  const saved = await library.read();
  if (!saved) throw new Error("Archive readback failed.");
  const count = Object.values(saved.catalogs).flat().length;
  const queueCount = saved.queues.long.length + saved.queues.short.length;
  console.log(`${inserted ? "Imported" : "Verified existing"} archive in ${connection.dialect}: ${count} reading records, ${queueCount} queue entries, ${saved.documents.length} documents.`);
} finally {
  await connection.close();
}
