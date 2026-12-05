import { dirname, resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { z } from "zod";

const configSchema = z.object({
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

export function parseServerConfig(env: NodeJS.ProcessEnv, mode: string, root: string) {
  const testEnvironment = {
    LAB_DB_PATH: env.LAB_TEST_DB_PATH ?? ":memory:",
    LAB_BLOB_ROOT: env.LAB_TEST_BLOB_ROOT,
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

  const databasePath = values.LAB_DB_PATH === ":memory:" ? ":memory:" : resolve(root, values.LAB_DB_PATH);
  return {
    databasePath,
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

export function loadServerConfig(mode: string, root: string) {
  const env = { ...process.env };
  if (mode !== "test") {
    loadDotenv({
      path: [`.env.${mode}.local`, `.env.${mode}`, ".env.local", ".env"].map((path) => resolve(root, path)),
      processEnv: env,
      quiet: true,
    });
  }
  return parseServerConfig(env, mode, root);
}
