import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { createArchiveLibrary } from "./archive-library.ts";
import { readArchiveSnapshot } from "./archive-snapshot.ts";
import { withWorkspaceInitialization, postgresConnection } from "./database.ts";
import { parseServerConfig } from "./config.ts";
import { archiveSources } from "./rag/archive-import.ts";
import { openConfiguredRag } from "./rag/configured.ts";
import { maxSourceBytes, sourceInput, type SourceInput } from "./rag/input.ts";
import type { RagLibrary } from "./rag/library.ts";
import { s3ReadingBlobs } from "./s3-readings.ts";

const help = `Usage: npm run rag -- <command> [options]
  seed-archive [--dry-run]       Import the notebook snapshot and index its content.
  add --title TITLE --file PATH   Import a PDF, Markdown, or text file.
  add --title TITLE --url URL     Import a public HTTPS article.
  reindex                        Retry saved readings missing from the configured index.
  status                         Count saved and indexed readings.

Pass the same PostgreSQL, object storage, Gateway, and RAG environment as the app.
Use --production for hosted settings. The CLI does not load local dotenv files itself.`;

type ImportResult = Awaited<ReturnType<RagLibrary["add"]>>;

async function applyAll<T>(entries: T[], action: (entry: T) => Promise<ImportResult>) {
  let next = 0;
  let ready = 0;
  const failures: { position: number; status: string }[] = [];
  // Bound simultaneous provider requests and finish all entries even if an individual import fails.
  async function worker() {
    while (next < entries.length) {
      const position = next++;
      try {
        const result = await action(entries[position]);
        if (result.status === "ready") ready++;
        else failures.push({ position: position + 1, status: result.status });
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
        failures.push({ position: position + 1, status: code === "BAD_REQUEST" ? "invalid source" : "storage or import error" });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, entries.length) }, worker));
  console.log(`${ready}/${entries.length} readings ready.`);
  if (failures.length) {
    for (const failure of failures.sort((a, b) => a.position - b.position)) {
      console.error(`Reading ${failure.position}: ${failure.status}`);
    }
    process.exitCode = 1;
  }
}

async function readUpload(file: string, title: string): Promise<SourceInput> {
  const bytes = await readFile(file);
  if (bytes.length > maxSourceBytes) throw new Error("Choose a file under 2 MiB.");
  return sourceInput.parse({ kind: "file", title, filename: basename(file), data: bytes.toString("base64") });
}

async function main() {
  const { values, positionals: [command, ...extra] } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean" }, production: { type: "boolean" }, "dry-run": { type: "boolean" },
      file: { type: "string" }, url: { type: "string" }, title: { type: "string" },
    },
  });
  if (!command || values.help) {
    console.log(help);
    return;
  }
  if (extra.length || !["seed-archive", "add", "reindex", "status"].includes(command)) {
    throw new Error("Unknown RAG command. Run npm run rag -- --help.");
  }
  if (values["dry-run"] && command !== "seed-archive") throw new Error("--dry-run is for seed-archive.");
  if (command !== "add" && (values.file || values.url || values.title)) {
    throw new Error("--title, --file and --url are for add.");
  }
  if (command === "add" && (!values.title || Boolean(values.file) === Boolean(values.url))) {
    throw new Error("Provide --title and exactly one of --file or --url.");
  }
  const root = process.cwd();
  const snapshot = command === "seed-archive" ? readArchiveSnapshot(root) : undefined;
  const sources = snapshot ? archiveSources(snapshot) : [];
  if (values["dry-run"]) {
    const count = Object.values(snapshot!.catalogs).flat().length;
    console.log(`${sources.length} searchable readings planned: ${count} catalog records, ${snapshot!.documents.length} notebook documents, and one queue document.`);
    return;
  }
  const input = command === "add" && values.title
    ? values.file ? await readUpload(values.file, values.title)
      : sourceInput.parse({ kind: "url", title: values.title, url: values.url })
    : undefined;
  const mode = values.production ? "production" : "development";
  const env = parseServerConfig(process.env, mode, root);
  if (!env.postgresUrl || !env.s3 || !["pgvector", "turbopuffer"].includes(env.rag.backend)) {
    throw new Error("RAG CLI requires PostgreSQL, S3-compatible storage and an enabled vector backend.");
  }
  if (values.production && (!env.publicOrigin || env.rag.backend !== "turbopuffer")) {
    throw new Error("Hosted seeding requires LAB_PUBLIC_ORIGIN and the configured turbopuffer index.");
  }
  if (!values.production && env.publicOrigin) {
    throw new Error("Use --production with the hosted application settings.");
  }
  const db = postgresConnection(env.postgresUrl);
  const storage = s3ReadingBlobs(env.s3);
  try {
    const { rag, archive } = await withWorkspaceInitialization(db, async () => ({
      rag: await openConfiguredRag(db.sql, storage.bytes, env.rag),
      archive: snapshot ? await createArchiveLibrary(db.sql) : undefined,
    }));
    if (snapshot && archive) {
      await archive.seed(snapshot);
      await applyAll(sources, (source) => rag.add(source));
    } else if (input) {
      const result = await rag.add(input);
      console.log(`${result.source.id}: ${result.status}`);
      if (result.status !== "ready") process.exitCode = 1;
    } else {
      const { primary, sources: saved } = await rag.list();
      const pending = saved.filter(({ indexed }) => !indexed);
      if (command === "reindex") await applyAll(pending, ({ id }) => rag.reindex(id));
      else console.log(`${primary}: ${saved.length - pending.length}/${saved.length} Library readings indexed.`);
    }
  } finally {
    storage.close();
    await db.close();
  }
}

try {
  await main();
} catch (error) {
  // Dependencies can include connection details in an error. Keep CLI and build logs free of credentials.
  const message = error instanceof Error ? error.message : "RAG operation failed.";
  const safe = Object.entries(process.env).filter(([key, value]) =>
    /(?:URL|SECRET|KEY|TOKEN|PASSWORD)/.test(key) && value && value.length > 5)
    .reduce((text, [, value]) => text.replaceAll(value!, "[hidden]"), message);
  console.error(safe.replace(/postgres(?:ql)?:\/\/\S+/gi, "[connection URL hidden]"));
  process.exitCode = 1;
}
