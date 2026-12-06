import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { parseServerConfig } from "./config.ts";

export const modelId = z.string().max(180).regex(/^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i);
type Mode = ReturnType<typeof parseServerConfig>["model"]["mode"];
const gatewayEndpoint = "https://ai-gateway.vercel.sh/v1/models";
const maxAgeMs = 5 * 60 * 1000;

const catalogEntry = z.object({
  id: modelId,
  name: z.string().trim().min(1).max(160),
  type: z.literal("language"),
  description: z.string().nullish(),
  tags: z.array(z.string()),
  supported_specifications: z.array(z.string()).optional(),
  modalities: z.object({ input: z.array(z.string()), output: z.array(z.string()) }),
  context_window: z.number().int().positive().nullish(),
  pricing: z.object({ input: z.string().nullish(), output: z.string().nullish() }).nullish(),
});

export type ChatModel = {
  id: string;
  name: string;
  description: string | null;
  reasoning: boolean;
  contextTokens: number | null;
  inputPerMillion: number | null;
  outputPerMillion: number | null;
};

function perMillion(value: string | null | undefined) {
  if (!value?.trim()) return null;
  const amount = Number(value) * 1_000_000;
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
}

export function readGatewayModels(input: unknown): ChatModel[] {
  const { data } = z.object({ data: z.array(z.unknown()) }).parse(input);
  const byId = new Map<string, ChatModel>();
  for (const row of data) {
    const parsed = catalogEntry.safeParse(row);
    if (!parsed.success) continue;
    const entry = parsed.data;
    if (!entry.tags.includes("tool-use") || entry.id.endsWith("-batch") ||
        (entry.supported_specifications && !entry.supported_specifications.includes("v4")) ||
        !entry.modalities.input.includes("text") || !entry.modalities.output.includes("text")) continue;
    byId.set(entry.id, {
      id: entry.id,
      name: entry.name,
      description: entry.description?.slice(0, 650) || null,
      reasoning: entry.tags.includes("reasoning"),
      contextTokens: entry.context_window ?? null,
      inputPerMillion: perMillion(entry.pricing?.input),
      outputPerMillion: perMillion(entry.pricing?.output),
    });
  }
  if (!byId.size) throw new Error("Gateway returned no tool-capable text models.");
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

const fixtureModels: ChatModel[] = [
  { id: "fixture/canned", name: "Canned responses", description: null, reasoning: false, contextTokens: null, inputPerMillion: 0, outputPerMillion: 0 },
  { id: "fixture/reasoning", name: "Canned reasoning example", description: "Use this to exercise the model switch offline.", reasoning: true, contextTokens: null, inputPerMillion: 0, outputPerMillion: 0 },
];

export function createModelCatalog(config: { mode: Mode; id: string }, request = fetch, now = Date.now) {
  const defaultId = config.mode === "fixture" ? fixtureModels[0].id : config.id;
  let snapshot: { models: ChatModel[]; expiresAt: number } | undefined;
  let pending: Promise<ChatModel[]> | undefined;
  let retryAfter = 0;

  async function load() {
    const response = await request(gatewayEndpoint, { signal: AbortSignal.timeout(3500) });
    if (!response.ok) throw new Error("Gateway model catalog is unavailable.");
    return readGatewayModels(await response.json());
  }

  async function list() {
    const settings = { mode: config.mode, defaultId };
    if (config.mode === "fixture") return { ...settings, status: "fixture" as const, models: fixtureModels };
    if (snapshot && snapshot.expiresAt > now()) return { ...settings, status: "live" as const, models: snapshot.models };
    if (retryAfter <= now()) {
      pending ??= load().then((models) => {
        snapshot = { models, expiresAt: now() + maxAgeMs };
        return models;
      }).catch(() => {
        retryAfter = now() + 30_000;
        throw new Error("Gateway model catalog is unavailable.");
      }).finally(() => { pending = undefined; });
      try {
        return { ...settings, status: "live" as const, models: await pending };
      } catch {
        // A previous successful catalog can still identify a known model.
      }
    }
    return { ...settings, status: snapshot ? "cached" as const : "unavailable" as const, models: snapshot?.models ?? [] };
  }

  return {
    list,
    defaultId,
    async require(id: string) {
      const catalog = await list();
      if (catalog.status === "unavailable") throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "The Gateway model catalog is temporarily unavailable." });
      if (!catalog.models.some((entry) => entry.id === id)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This model is no longer available for chat with web search. Choose another model." });
      }
      return id;
    },
  };
}

export type ModelCatalog = ReturnType<typeof createModelCatalog>;
