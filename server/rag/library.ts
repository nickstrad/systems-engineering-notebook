import { TRPCError } from "@trpc/server";
import { Effect } from "effect";
import type { SqlDatabase } from "../database.ts";
import type { ByteBlobs, Passage } from "../readings.ts";
import { chunkerVersion, digest, paragraphChunker, type Chunk, type Chunker, type ReadingBlock } from "./chunk.ts";
import { readSource, ScannedPdf, type SourceInput } from "./input.ts";
import type { Embedder, VectorIndex, VectorRow } from "./index.ts";

type Source = { id: string; title: string; url: string | null; filename: string | null; chunkCount: number };
type PassageDetail = Chunk & { source: Source; distance: number };
const maxChunks = 180;
const chatLimit = 4;

function decodeSource(row: Record<string, unknown>): Source {
  return {
    id: String(row.id), title: String(row.title), url: row.url as string | null,
    filename: row.filename as string | null, chunkCount: Number(row.chunk_count),
  };
}

function validateVectors(vectors: number[][], count: number, dimensions: number) {
  if (vectors.length !== count || vectors.some((vector) => vector.length !== dimensions ||
      vector.some((value) => !Number.isFinite(Math.fround(value))) || !vector.some((value) => Math.fround(value) !== 0))) {
    throw new Error("The embedding provider returned an invalid vector.");
  }
  return vectors;
}

export async function createRagLibrary(
  db: SqlDatabase, blobs: ByteBlobs, embedder: Embedder | undefined,
  index: VectorIndex | undefined, chunker: Chunker = paragraphChunker,
  loadSource: typeof readSource = readSource,
) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS rag_sources (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, url TEXT, filename TEXT,
      digest TEXT NOT NULL, chunk_count INTEGER NOT NULL, chunks TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS rag_embeddings (
      source_id TEXT REFERENCES rag_sources(id), space TEXT, vectors TEXT NOT NULL, PRIMARY KEY (source_id, space)
    );
    CREATE TABLE IF NOT EXISTS rag_indexed (
      backend TEXT, source_id TEXT REFERENCES rag_sources(id), PRIMARY KEY (backend, source_id)
    );
    CREATE TABLE IF NOT EXISTS rag_passages (
      id TEXT PRIMARY KEY, source_id TEXT NOT NULL REFERENCES rag_sources(id), position INTEGER NOT NULL
    );
  `);
  const sourceById = db.statement("SELECT * FROM rag_sources WHERE id = ?");
  const getMark = db.statement("SELECT 1 FROM rag_indexed WHERE backend = ? AND source_id = ?");
  const mark = db.statement("INSERT INTO rag_indexed VALUES (?, ?) ON CONFLICT DO NOTHING");
  const storedVectors = db.statement("SELECT vectors FROM rag_embeddings WHERE source_id = ? AND space = ?");
  const passageRow = db.statement(`SELECT s.*, p.position FROM rag_passages p JOIN rag_sources s ON s.id = p.source_id WHERE p.id = ?`);
  const passaged = (row: Record<string, unknown>) => (JSON.parse(String(row.chunks)) as Chunk[])[Number(row.position)];
  const inflight = new Map<string, ReturnType<typeof indexSource>>();

  async function recordExtracted({ title, url, filename, blocks, bytes, type, transcript }: {
    title: string; url: string | null; filename: string | null; blocks: ReadingBlock[];
    bytes: Buffer; type: string; transcript?: string;
  }, beforeSave?: () => Promise<void>) {
    const checksum = digest(bytes);
    const key = [chunkerVersion, checksum, title, url, filename];
    if (transcript !== undefined) key.push(transcript);
    const id = digest(JSON.stringify(key));
    const chunks = chunker(id, blocks);
    if (!chunks.length || chunks.length > maxChunks) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "This reading is empty or too long. Try importing a chapter at a time." });
    }
    if (beforeSave) await beforeSave();
    if (!await blobs.put(`rag-${checksum}`, bytes, type)) throw new Error("Couldn’t save source bytes.");
    await db.statement("INSERT INTO rag_sources VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
      .run(id, title, url, filename, checksum, chunks.length, JSON.stringify(chunks));
    return id;
  }

  async function indexSource(id: string) {
    const row = await sourceById.get(id);
    if (!row) throw new TRPCError({ code: "NOT_FOUND" });
    const source = decodeSource(row);
    if (!embedder || !index) return { source, status: "saved" as const };
    if (await getMark.get(index.key, id)) return { source, status: "ready" as const };
    const chunks = JSON.parse(String(row.chunks)) as Chunk[];
    let saved = await storedVectors.get(id, embedder.space);
    if (!saved) {
      try {
        const vectors = validateVectors(await embedder.embed(chunks.map((chunk) =>
          [source.title, chunk.heading, chunk.text].filter(Boolean).join("\n"))), chunks.length, embedder.dimensions);
        await db.statement("INSERT INTO rag_embeddings VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
          .run(id, embedder.space, JSON.stringify(vectors));
        saved = await storedVectors.get(id, embedder.space);
      } catch {
        return { source, status: "embedding-failed" as const };
      }
    }
    const vectors = JSON.parse(String(saved?.vectors)) as number[][];
    const rows: VectorRow[] = chunks.map((chunk, position) => ({ id: chunk.id, vector: vectors[position] }));
    const addPassage = db.statement("INSERT INTO rag_passages VALUES (?, ?, ?) ON CONFLICT DO NOTHING");
    for (const [position, chunk] of chunks.entries()) await addPassage.run(chunk.id, id, position);

    try {
      await index.upsert(rows);
      await mark.run(index.key, id);
      return { source, status: "ready" as const };
    } catch {
      return { source, status: "index-failed" as const };
    }
  }

  function reindex(id: string) {
    const pending = inflight.get(id);
    if (pending) return pending;
    const next = indexSource(id).finally(() => inflight.delete(id));
    inflight.set(id, next);
    return next;
  }

  async function queryVector(question: string) {
    if (!embedder) throw new Error("Embeddings are unavailable.");
    return validateVectors(await embedder.embed([question]), 1, embedder.dimensions)[0];
  }

  async function lookup(backend: VectorIndex, vector: number[], limit: number) {
    const hits = await backend.search(vector, limit * 3);
    const passages = await Promise.all(hits.map(async ({ id, distance }): Promise<PassageDetail | undefined> => {
      const row = await passageRow.get(id);
      if (!row || !await getMark.get(backend.key, String(row.id))) return;
      return { ...passaged(row), source: decodeSource(row), distance };
    }));
    return passages.filter((value) => value !== undefined).slice(0, limit);
  }

  async function indexed(index: VectorIndex) {
    return Boolean(await db.statement("SELECT 1 FROM rag_indexed WHERE backend = ? LIMIT 1").get(index.key));
  }

  return {
    enabled: Boolean(index),
    async list() {
      const rows = await db.statement("SELECT id, title, url, filename, chunk_count FROM rag_sources ORDER BY title, id").all();
      const sources = await Promise.all(rows.map(async (row) => ({
        ...decodeSource(row),
        indexed: Boolean(index && await getMark.get(index.key, String(row.id))),
      })));
      return { primary: index?.name ?? null, sources };
    },
    async add(input: SourceInput) {
      const extracted = await loadSource(input).catch((error) => {
        if (error instanceof ScannedPdf) throw error;
        const message = error instanceof Error ? error.message : "Couldn’t open the source.";
        throw new TRPCError({ code: "BAD_REQUEST", message });
      });
      const filename = input.kind === "file" ? input.filename : null;
      return reindex(await recordExtracted({ ...extracted, title: input.title, filename }));
    },
    async addTranscript(original: { bytes: Buffer; title: string; url: string | null; filename: string | null },
      blocks: ReadingBlock[], fingerprint: string, beforeSave: () => Promise<void>) {
      return reindex(await recordExtracted({
        ...original, blocks, type: "application/pdf", transcript: fingerprint,
      }, beforeSave));
    },
    reindex,
    async passage(id: string) {
      const row = await passageRow.get(id);
      if (!row) throw new TRPCError({ code: "NOT_FOUND" });
      return { ...passaged(row), source: decodeSource(row) };
    },
    retrieve(question: string) {
      return Effect.tryPromise(async (): Promise<Passage[]> => {
        if (!index || !await indexed(index)) return [];
        const passages = await lookup(index, await queryVector(question), chatLimit * 2);
        const perSource = new Map<string, number>();
        return passages.filter(({ source, distance }) => {
          const count = perSource.get(source.id) ?? 0;
          if (distance > 0.65 || count >= 2) return false;
          perSource.set(source.id, count + 1);
          return true;
        }).slice(0, chatLimit).map((chunk) => ({
          id: `library:${chunk.id}`, start: 0, end: chunk.text.length,
          text: [chunk.source.title, chunk.page && `Page ${chunk.page}`, chunk.heading, chunk.text].filter(Boolean).join("\n"),
        }));
      });
    },
  };
}
export type RagLibrary = Awaited<ReturnType<typeof createRagLibrary>>;
