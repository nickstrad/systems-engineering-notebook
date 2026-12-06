import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { archiveSnapshot, createArchiveLibrary } from "./archive-library.ts";
import { loadServerEnvironment, parseServerConfig } from "./config.ts";
import { postgresConnection, sqliteConnection } from "./database.ts";

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

function documentPaths(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return documentPaths(path);
    return entry.isFile() && /\.(md|json)$/.test(entry.name) ? [path] : [];
  });
}

const paths = [
  "archive/AGENTS.md", "archive/README.md", "archive/potential.md", "archive/reading/README.md",
  ...["design", "engineering", "notes", "projects", "templates"].flatMap((dir) => documentPaths(`archive/${dir}`)),
].sort();
const snapshot = archiveSnapshot.parse({
  // The upstream notebook revision preserved under archive/.
  sourceRevision: "8898bdcb5d97844d3e2450c441f0c5332d75fe2b",
  catalogs: {
    books: readJson("archive/reading/books.json"),
    blogs: readJson("archive/reading/blogs.json"),
    papers: readJson("archive/reading/papers.json"),
    archive: readJson("archive/reading/archive.json"),
  },
  queues: readJson("archive/reading/queues.json"),
  documents: paths.map((path) => ({
    path,
    content: readFileSync(path, "utf8"),
  })),
});
const root = process.cwd();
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
