import { createGateway } from "@ai-sdk/gateway";
import { embedMany } from "ai";
import { z } from "zod";
import type { SqlDatabase } from "../database.ts";

export type Backend = "pgvector" | "turbopuffer" | "fixture";
export type VectorRow = { id: string; vector: number[] };
export type VectorHit = { id: string; distance: number };
export interface VectorIndex {
  name: Backend;
  key: string;
  upsert(rows: VectorRow[]): Promise<void>;
  search(vector: number[], limit: number): Promise<VectorHit[]>;
}
export interface Embedder {
  space: string;
  dimensions: number;
  embed(texts: string[]): Promise<number[][]>;
}

export function gatewayEmbedder(apiKey: string, id: string, dimensions: number): Embedder {
  const model = createGateway({ apiKey }).embeddingModel(id);
  return {
    space: `${id}:${dimensions}`, dimensions,
    async embed(values) {
      return (await embedMany({ model, values, maxRetries: 0, abortSignal: AbortSignal.timeout(15_000) })).embeddings;
    },
  };
}

export function pgvectorIndex(db: SqlDatabase, space: string): VectorIndex {
  let initialized: Promise<void> | undefined;
  function initialize() {
    initialized ??= (async () => {
      // Existing extensions can be used by database roles without DDL privileges on extensions.
      if (!await db.statement("SELECT 1 FROM pg_extension WHERE extname = 'vector'").get()) {
        await db.exec("CREATE EXTENSION IF NOT EXISTS vector");
      }
      await db.exec(`CREATE TABLE IF NOT EXISTS rag_vectors (
        space TEXT NOT NULL, id TEXT NOT NULL, embedding vector NOT NULL, PRIMARY KEY (space, id)
      )`);
    })().catch((error) => {
      initialized = undefined;
      throw error;
    });
    return initialized;
  }
  return {
    name: "pgvector", key: `pgvector:${space}`,
    async upsert(rows) {
      await initialize();
      await db.statement(`INSERT INTO rag_vectors (space, id, embedding)
        SELECT ?, row.id, CAST(row.vector AS vector)
        FROM jsonb_to_recordset(CAST(? AS jsonb)) AS row(id text, vector text)
        ON CONFLICT (space, id) DO NOTHING`).run(space,
        JSON.stringify(rows.map(({ id, vector }) => ({ id, vector: JSON.stringify(vector) }))));
    },
    async search(vector, limit) {
      await initialize();
      const rows = await db.statement(`SELECT id, embedding <=> CAST(? AS vector) AS distance
        FROM rag_vectors WHERE space = ? ORDER BY distance, id LIMIT ?`).all(JSON.stringify(vector), space, limit);
      return rows.map((row) => ({ id: String(row.id), distance: Number(row.distance) }));
    },
  };
}

const responseSchema = z.object({ rows: z.array(z.object({
  id: z.string().regex(/^[a-f0-9]{64}$/), $dist: z.number(),
})).optional() });

export function turbopufferIndex(
  region: string, namespace: string, apiKey: string, transport: typeof fetch = fetch,
): VectorIndex {
  const base = `https://${region}.turbopuffer.com/v2/namespaces/${namespace}`;
  const post = (path: string, body: unknown) => transport(base + path, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(5_000),
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return {
    name: "turbopuffer", key: `turbopuffer:${region}:${namespace}`,
    async upsert(upsert_rows) {
      const result = await post("", { upsert_rows, distance_metric: "cosine_distance" });
      if (!result.ok) throw new Error(`turbopuffer write failed (${result.status})`);
    },
    async search(vector, limit) {
      const result = await post("/query", { rank_by: ["vector", "ANN", vector], top_k: limit });
      if (!result.ok) throw new Error(`turbopuffer query failed (${result.status})`);
      return (responseSchema.parse(await result.json()).rows ?? [])
        .map(({ id, $dist }) => ({ id, distance: $dist }));
    },
  };
}

export function cosineDistance(a: number[], b: number[]) {
  let dot = 0, left = 0, right = 0;
  for (const [index, value] of a.entries()) {
    dot += value * b[index];
    left += value * value;
    right += b[index] * b[index];
  }
  return 1 - dot / Math.sqrt(left * right);
}

export function fixtureRag(): { embedder: Embedder; index: VectorIndex } {
  const rows = new Map<string, number[]>();
  return {
    embedder: {
      space: "fixture-v1", dimensions: 96,
      async embed(texts) {
        return texts.map((text) => {
          const vector = Array<number>(96).fill(0);
          for (const word of text.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []) {
            const offset = [...word].reduce((value, letter) => (value * 31 + letter.charCodeAt(0)) % 95, 0);
            vector[offset] += 1;
          }
          vector[95] = 0.01;
          return vector;
        });
      },
    },
    index: {
      name: "fixture", key: "fixture-v1",
      async upsert(updates) { for (const { id, vector } of updates) rows.set(id, vector); },
      async search(vector, limit) {
        return [...rows].map(([id, row]) => ({ id, distance: cosineDistance(vector, row) }))
          .sort((a, b) => a.distance - b.distance || a.id.localeCompare(b.id)).slice(0, limit);
      },
    },
  };
}
