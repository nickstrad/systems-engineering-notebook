import { Buffer } from "node:buffer";
import { TRPCError } from "@trpc/server";
import { Effect, Result } from "effect";
import type { ConversationRepository } from "./conversations.ts";
import type { DiscussionRepository, Turn } from "./discussions.ts";
import type { RagLibrary } from "./rag/library.ts";
import type { ModelCatalog } from "./model-catalog.ts";
import { boundedPrompt, type AnswerModel } from "./model.ts";
import { maxReadingBytes, rankPassages, readingPassages, type ReadingBlobs } from "./readings.ts";

export function createDiscussionService(
  conversations: ConversationRepository,
  repository: DiscussionRepository,
  blobs: ReadingBlobs,
  answerModel: AnswerModel,
  limits: { timeoutMs: number; maxInputChars: number },
  catalog?: ModelCatalog,
  rag?: RagLibrary,
) {
  const notFound = () => new TRPCError({ code: "NOT_FOUND" });
  async function requireConversation(id: string) {
    if (!await conversations.find(id)) throw notFound();
  }
  async function sourceFor(conversationId: string, sourceId: string) {
    const source = await repository.findSource(conversationId, sourceId);
    if (!source) throw notFound();
    return source;
  }
  function deadline() {
    // The provider times out first. The extra interval covers local read and SQLite work.
    return Date.now() + limits.timeoutMs + (rag?.enabled ? 25_000 : 5_000);
  }
  async function answer(turn: Turn) {
    const result = await Effect.runPromise(Effect.gen(function* () {
      const passages = turn.sourceId
        ? yield* Effect.tryPromise({
          try: () => blobs.read(turn.sourceId!),
          catch: () => "reading-unavailable" as const,
        }).pipe(Effect.map((text) => rankPassages(readingPassages(turn.sourceId!, text), turn.question)))
        : [];
      const history = (yield* Effect.promise(() => repository.priorTurns(turn))).flatMap((prior) => prior.answer
        ? [{ question: prior.question, answer: prior.answer.text }] : []);
      const library = turn.useLibrary && rag ? yield* Effect.result(rag.retrieve(turn.question)) : undefined;
      const libraryPassages = library && Result.isSuccess(library) ? library.success : [];
      const prompt = boundedPrompt(turn.question, [...passages, ...libraryPassages], history, limits.maxInputChars);
      if (!prompt || (turn.sourceId && !prompt.passages.some(({ id }) => id.startsWith(`${turn.sourceId}:`)))) return yield* Effect.fail("context-limit" as const);
      const reply = yield* answerModel(prompt, turn.attempt, turn.modelId);
      return library && Result.isFailure(library) ? { ...reply, libraryUnavailable: true as const } : reply;
    }).pipe(Effect.result));
    await repository.finishTurn(turn, Result.isFailure(result) ? result.failure : result.success);
    return repository.findTurn(turn.conversationId, turn.id);
  }
  async function selectedModel(conversationId: string) {
    return catalog ? catalog.require(await repository.conversationModel(conversationId) ?? catalog.defaultId) : null;
  }

  function configuredCatalog() {
    if (!catalog) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    return catalog;
  }

  return {
    async models(conversationId: string) {
      await requireConversation(conversationId);
      return { ...await configuredCatalog().list(), selectedId: await repository.conversationModel(conversationId) };
    },
    async selectModel(conversationId: string, id: string | null) {
      await requireConversation(conversationId);
      if (id !== null) await configuredCatalog().require(id);
      await repository.setConversationModel(conversationId, id);
      return { selectedId: id };
    },
    async thread(conversationId: string) {
      await requireConversation(conversationId);
      return {
        turns: await repository.listTurns(conversationId),
        sources: await repository.listSources(conversationId),
        takeaways: await repository.listTakeaways(conversationId),
        libraryEnabled: rag?.enabled ?? false,
      };
    },
    async addReading(input: { conversationId: string; id: string; title: string; text: string; filename?: string }) {
      await requireConversation(input.conversationId);
      const bytes = Buffer.from(input.text, "utf8");
      if (bytes.length > maxReadingBytes || bytes.toString("utf8") !== input.text || input.text.includes("\0")) {
        throw new TRPCError({ code: "BAD_REQUEST" });
      }
      const source = { id: input.id, title: input.title, filename: input.filename ?? null };
      if (!await blobs.put(source.id, input.text)) throw new TRPCError({ code: "CONFLICT" });
      const recorded = await repository.createSource(input.conversationId, source);
      if (recorded?.title !== source.title || recorded.filename !== source.filename) {
        throw new TRPCError({ code: "CONFLICT" });
      }
      return recorded;
    },
    async read(conversationId: string, sourceId: string, passageId?: string) {
      const source = await sourceFor(conversationId, sourceId);
      const text = await blobs.read(source.id);
      if (passageId === undefined) return { source, text, passage: null };
      const passage = readingPassages(source.id, text).find(({ id }) => id === passageId);
      if (!passage) throw notFound();
      return { source, text: passage.text, passage: { start: passage.start, end: passage.end } };
    },
    async ask(input: Pick<Turn, "conversationId" | "id" | "question" | "sourceId"> & { expectedModelId?: string; useLibrary?: boolean }) {
      await requireConversation(input.conversationId);
      if (input.sourceId) await sourceFor(input.conversationId, input.sourceId);
      const previous = await repository.findTurn(input.conversationId, input.id);
      if (previous) {
        if (previous.question === input.question && previous.sourceId === input.sourceId && previous.useLibrary === (input.useLibrary ?? true)) return previous;
        throw new TRPCError({ code: "CONFLICT" });
      }
      const modelId = await selectedModel(input.conversationId);
      if (catalog && input.expectedModelId !== modelId) {
        throw new TRPCError({ code: "CONFLICT", message: "The conversation model changed. Review the current model and send again." });
      }
      const turn = await repository.startTurn({ ...input, modelId }, deadline());
      if (turn) return answer(turn);
      const existing = await repository.findTurn(input.conversationId, input.id);
      if (existing?.question === input.question && existing.sourceId === input.sourceId && existing.useLibrary === (input.useLibrary ?? true)) return existing;
      throw new TRPCError({ code: "CONFLICT" });
    },
    async retry(conversationId: string, id: string, attempt: number) {
      const existing = await repository.findTurn(conversationId, id);
      if (!existing) throw notFound();
      if (existing.attempt !== attempt || existing.status === "answered") return existing;
      const modelId = catalog ? await catalog.require(existing.modelId ?? catalog.defaultId) : null;
      const claimed = await repository.retryTurn(conversationId, id, attempt, deadline(), modelId);
      if (claimed) return answer(claimed);
      return repository.findTurn(conversationId, id);
    },
    async saveTakeaway(conversationId: string, id: string, text: string) {
      await requireConversation(conversationId);
      const takeaway = await repository.createTakeaway(conversationId, id, text);
      if (takeaway?.text !== text) throw new TRPCError({ code: "CONFLICT" });
      return takeaway;
    },
  };
}

export type DiscussionService = ReturnType<typeof createDiscussionService>;
