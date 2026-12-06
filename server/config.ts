import { dirname, resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { z } from "zod";

export function workspaceTestMode() {
  return process.env.NODE_ENV === "development" && process.env.VERCEL !== "1" && process.env.LAB_TEST_MODE === "1";
}

const httpsOrigin = z.url({ protocol: /^https$/ }).refine((value) => {
  try {
    const url = new URL(value);
    return url.pathname === "/" && !url.username && !url.password && !url.search && !url.hash;
  } catch {
    return false;
  }
});

const configSchema = z.object({
  LAB_RAG_BACKEND: z.enum(["off", "pgvector", "turbopuffer", "fixture"]).optional(),
  LAB_OCR_MODE: z.enum(["off", "gateway", "remote"]).optional(),
  LAB_EMBEDDING_MODEL: z.string().trim().min(1).default("openai/text-embedding-3-small"),
  LAB_EMBEDDING_DIMENSIONS: z.coerce.number().int().min(1).max(2048).default(1536),
  TURBOPUFFER_API_KEY: z.string().trim().optional(),
  LAB_TURBOPUFFER_REGION: z.string().regex(/^[a-z0-9-]+$/).default("gcp-us-central1"),
  LAB_TURBOPUFFER_NAMESPACE: z.string().regex(/^[A-Za-z0-9_.-]{1,80}$/).optional(),
  LAB_PUBLIC_ORIGIN: httpsOrigin.optional(),
  LAB_OCR_RENDERER_ORIGIN: httpsOrigin.optional(),
  LAB_OCR_RENDERER_SECRET: z.string().min(32).max(256).optional(),
  LAB_DATABASE: z.enum(["sqlite", "postgres"]).default("sqlite"),
  LAB_POSTGRES_URL: z.string().min(1).optional(),
  LAB_BLOBS: z.enum(["filesystem", "s3"]).default("filesystem"),
  LAB_S3_ENDPOINT: z.url({ protocol: /^https?$/ }).optional(),
  LAB_S3_BUCKET: z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/).optional(),
  LAB_S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  LAB_S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
  LAB_BLOB_ROOT: z.string().trim().min(1).optional(),
  LAB_DB_PATH: z.string().trim().min(1).default(".data/workspace.sqlite"),
  LAB_MODEL_MODE: z.enum(["fixture", "gateway"]).default("fixture"),
  LAB_MODEL_ID: z.string().trim().min(1).default("google/gemini-2.5-flash-lite"),
  LAB_MODEL_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(30_000),
  LAB_MODEL_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(1).max(16_384).default(2048),
  LAB_MODEL_MAX_INPUT_CHARS: z.coerce.number().int().min(1).max(250_000).default(32_000),
  AI_GATEWAY_API_KEY: z.string().trim().optional(),
  AI_API: z.string().trim().optional(),
});

export function parseServerConfig(env: Record<string, string | undefined>, mode: string, root: string) {
  const testEnvironment = {
    LAB_RAG_BACKEND: env.LAB_TEST_RAG === "fixture" ? "fixture" : "off",
    LAB_DB_PATH: env.LAB_TEST_DB_PATH ?? ":memory:",
    LAB_BLOB_ROOT: env.LAB_TEST_BLOB_ROOT,
    LAB_DATABASE: env.LAB_TEST_DATABASE,
    LAB_POSTGRES_URL: env.LAB_TEST_POSTGRES_URL,
    LAB_BLOBS: env.LAB_TEST_BLOBS,
    LAB_S3_ENDPOINT: env.LAB_TEST_S3_ENDPOINT,
    LAB_S3_BUCKET: env.LAB_TEST_S3_BUCKET,
    LAB_S3_ACCESS_KEY_ID: env.LAB_TEST_S3_ACCESS_KEY_ID,
    LAB_S3_SECRET_ACCESS_KEY: env.LAB_TEST_S3_SECRET_ACCESS_KEY,
  };
  const result = configSchema.safeParse(mode === "test" ? testEnvironment : env);
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join("."));
    throw new Error(`Invalid workspace configuration: ${fields.join(", ")}`);
  }

  const values = result.data;
  const gatewayApiKey = values.LAB_MODEL_MODE === "gateway"
    ? values.AI_GATEWAY_API_KEY || values.AI_API
    : undefined;
  if (values.LAB_MODEL_MODE === "gateway" && !gatewayApiKey) {
    throw new Error("Gateway mode requires AI_GATEWAY_API_KEY or AI_API");
  }

  const postgresUrl = values.LAB_POSTGRES_URL;
  if (values.LAB_DATABASE === "postgres" && (!postgresUrl || !/^postgres(?:ql)?:\/\//.test(postgresUrl))) {
    throw new Error("PostgreSQL mode requires LAB_POSTGRES_URL.");
  }
  const { LAB_S3_ENDPOINT: endpoint, LAB_S3_BUCKET: bucket,
    LAB_S3_ACCESS_KEY_ID: accessKeyId, LAB_S3_SECRET_ACCESS_KEY: secretAccessKey } = values;
  if (values.LAB_BLOBS === "s3" && (!endpoint || !bucket || !accessKeyId || !secretAccessKey)) {
    throw new Error("S3 mode requires LAB_S3_ENDPOINT, LAB_S3_BUCKET, LAB_S3_ACCESS_KEY_ID and LAB_S3_SECRET_ACCESS_KEY.");
  }
  const embeddingApiKey = values.AI_GATEWAY_API_KEY || values.AI_API;
  const production = mode === "production";
  const suggestedBackend = production
    ? embeddingApiKey && values.TURBOPUFFER_API_KEY && values.LAB_TURBOPUFFER_NAMESPACE ? "turbopuffer" : "off"
    : values.LAB_DATABASE === "postgres" && gatewayApiKey ? "pgvector" : "off";
  const backend = values.LAB_RAG_BACKEND ?? suggestedBackend;
  if ((backend === "pgvector" || backend === "turbopuffer") && !embeddingApiKey) {
    throw new Error("Library embeddings require AI_GATEWAY_API_KEY or AI_API.");
  }
  if (backend === "pgvector" && values.LAB_DATABASE !== "postgres") {
    throw new Error("pgvector requires LAB_DATABASE=postgres.");
  }
  if (backend === "turbopuffer" && (!values.TURBOPUFFER_API_KEY || !values.LAB_TURBOPUFFER_NAMESPACE)) {
    throw new Error("turbopuffer requires TURBOPUFFER_API_KEY and LAB_TURBOPUFFER_NAMESPACE.");
  }
  if (backend === "fixture" && mode !== "test") throw new Error("Fixture RAG is available in test mode only.");
  const ocrMode = values.LAB_OCR_MODE ?? (mode === "development" && gatewayApiKey ? "gateway" : "off");
  if (ocrMode !== "off" && !embeddingApiKey) {
    throw new Error("Gateway OCR requires AI_GATEWAY_API_KEY or AI_API.");
  }
  if (ocrMode === "remote" && (!values.LAB_OCR_RENDERER_ORIGIN || !values.LAB_OCR_RENDERER_SECRET)) {
    throw new Error("Remote OCR requires LAB_OCR_RENDERER_ORIGIN and LAB_OCR_RENDERER_SECRET.");
  }
  if (values.LAB_PUBLIC_ORIGIN && ocrMode === "gateway") {
    throw new Error("Hosted workspaces must use remote OCR or disable OCR.");
  }
  const databasePath = values.LAB_DB_PATH === ":memory:" ? ":memory:" : resolve(root, values.LAB_DB_PATH);
  return {
    publicOrigin: values.LAB_PUBLIC_ORIGIN ? new URL(values.LAB_PUBLIC_ORIGIN).origin : undefined,
    databasePath,
    ocr: {
      mode: backend === "fixture" ? "fixture" as const : ocrMode, apiKey: embeddingApiKey,
      rendererOrigin: values.LAB_OCR_RENDERER_ORIGIN, rendererSecret: values.LAB_OCR_RENDERER_SECRET,
    },
    rag: {
      backend, embeddingApiKey, embeddingModel: values.LAB_EMBEDDING_MODEL, dimensions: values.LAB_EMBEDDING_DIMENSIONS,
      turbopuffer: {
        region: values.LAB_TURBOPUFFER_REGION, namespace: values.LAB_TURBOPUFFER_NAMESPACE,
        apiKey: values.TURBOPUFFER_API_KEY,
      },
    },
    postgresUrl: values.LAB_DATABASE === "postgres" ? postgresUrl : undefined,
    s3: values.LAB_BLOBS === "s3" && endpoint && bucket && accessKeyId && secretAccessKey
      ? { endpoint, bucket, accessKeyId, secretAccessKey } : undefined,
    blobRoot: values.LAB_BLOB_ROOT ? resolve(root, values.LAB_BLOB_ROOT)
      : databasePath === ":memory:" ? undefined : resolve(dirname(databasePath), "readings"),
    model: {
      mode: values.LAB_MODEL_MODE,
      id: values.LAB_MODEL_ID,
      timeoutMs: values.LAB_MODEL_TIMEOUT_MS,
      maxOutputTokens: values.LAB_MODEL_MAX_OUTPUT_TOKENS,
      maxInputChars: values.LAB_MODEL_MAX_INPUT_CHARS,
      gatewayApiKey,
    },
  };
}

export function loadServerEnvironment(mode: string, root: string) {
  const env = { ...process.env };
  if (mode !== "test") {
    loadDotenv({
      path: [`.env.${mode}.local`, `.env.${mode}`, ".env.local", ".env"].map((path) => resolve(root, path)),
      processEnv: env,
      quiet: true,
    });
  }
  return env;
}
