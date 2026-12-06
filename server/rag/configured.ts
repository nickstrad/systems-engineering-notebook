import type { parseServerConfig } from "../config.ts";
import type { SqlDatabase } from "../database.ts";
import type { ByteBlobs } from "../readings.ts";
import { digest } from "./chunk.ts";
import { fixtureRag, gatewayEmbedder, pgvectorIndex, turbopufferIndex } from "./index.ts";
import { createRagLibrary } from "./library.ts";

type Settings = ReturnType<typeof parseServerConfig>["rag"];

export function openConfiguredRag(db: SqlDatabase, blobs: ByteBlobs, settings: Settings) {
  const { backend, embeddingApiKey, embeddingModel, dimensions, turbopuffer } = settings;
  if (backend === "fixture") {
    const { embedder, index } = fixtureRag();
    return createRagLibrary(db, blobs, embedder, index);
  }
  const embedder = backend !== "off" && embeddingApiKey
    ? gatewayEmbedder(embeddingApiKey, embeddingModel, dimensions) : undefined;
  const index = backend === "pgvector" && embedder ? pgvectorIndex(db, embedder.space)
    : backend === "turbopuffer" && embedder && turbopuffer.apiKey && turbopuffer.namespace
      ? turbopufferIndex(turbopuffer.region, `${turbopuffer.namespace}-${digest(embedder.space).slice(0, 12)}`, turbopuffer.apiKey)
      : undefined;
  return createRagLibrary(db, blobs, embedder, index);
}
