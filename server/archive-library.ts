import { z } from "zod";
import type { SqlDatabase } from "./database.ts";

const reading = z.looseObject({
  id: z.string(),
  title: z.string(),
  kind: z.string(),
  status: z.enum(["reading", "candidate", "potential", "completed", "deferred", "archived"]),
  source: z.string().optional(),
  author: z.string().optional(),
  edition: z.string().optional(),
  summary: z.string().optional(),
  reason: z.string().optional(),
  score: z.number().optional(),
  completedOn: z.string().optional(),
  confirmedOn: z.string().optional(),
});

export const archiveSnapshot = z.object({
  sourceRevision: z.string().regex(/^[0-9a-f]{40}$/),
  catalogs: z.object({
    books: z.array(reading),
    blogs: z.array(reading),
    papers: z.array(reading),
    archive: z.array(reading),
  }),
  queues: z.object({ long: z.array(z.string()), short: z.array(z.string()) }),
  documents: z.array(z.object({ path: z.string(), content: z.string() })),
}).superRefine(({ catalogs, queues }, context) => {
  const records = Object.values(catalogs).flat();
  const byId = new Map(records.map((record) => [record.id, record]));
  if (byId.size !== records.length) {
    context.addIssue({ code: "custom", message: "Reading IDs must be unique across the archive catalogs." });
  }
  for (const [queue, ids] of Object.entries(queues)) {
    if (new Set(ids).size !== ids.length || ids.some((id) => !byId.has(id))) {
      context.addIssue({ code: "custom", path: ["queues", queue], message: "Queue IDs must reference unique archived catalog records." });
    }
  }
});

export type ArchiveSnapshot = z.infer<typeof archiveSnapshot>;

export async function createArchiveLibrary(db: SqlDatabase) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS notebook_archive (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      payload TEXT NOT NULL
    )
  `);
  const read = db.statement("SELECT payload FROM notebook_archive WHERE id = 1");
  const insert = db.statement(`
    INSERT INTO notebook_archive (id, payload) VALUES (1, ?)
    ON CONFLICT (id) DO NOTHING
  `);

  return {
    async read(): Promise<ArchiveSnapshot | null> {
      const row = await read.get();
      return row ? archiveSnapshot.parse(JSON.parse(String(row.payload))) : null;
    },
    async seed(snapshot: ArchiveSnapshot) {
      const payload = JSON.stringify(archiveSnapshot.parse(snapshot));
      const result = await insert.run(payload);
      if ((await read.get())?.payload !== payload) {
        throw new Error("A different archive snapshot already exists in this database.");
      }
      return result.changes === 1;
    },
  };
}

export type ArchiveLibrary = Awaited<ReturnType<typeof createArchiveLibrary>>;
