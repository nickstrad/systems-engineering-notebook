import { Buffer } from "node:buffer";
import { TRPCError } from "@trpc/server";
import { Effect, Result } from "effect";
import type { ConversationRepository } from "./conversations.ts";
import type { DiscussionRepository, Turn } from "./discussions.ts";
import { boundedPrompt, type AnswerModel } from "./model.ts";
import { maxReadingBytes, rankPassages, readingPassages, type ReadingBlobs } from "./readings.ts";

export function createDiscussionService(
  conversations: ConversationRepository,
  repository: DiscussionRepository,
  blobs: ReadingBlobs,
  answerModel: AnswerModel,
  limits: { timeoutMs: number; maxInputChars: number },
) {
  const notFound = () => new TRPCError({ code: "NOT_FOUND" });
  function requireConversation(id: string) {
    if (!conversations.find(id)) throw notFound();
  }
  function sourceFor(conversationId: string, sourceId: string) {
    const source = repository.findSource(conversationId, sourceId);
    if (!source) throw notFound();
    return source;
  }
  function deadline() {
    // The provider times out first. The extra interval covers local read and SQLite work.
    return Date.now() + limits.timeoutMs + 5_000;
  }
  async function answer(turn: Turn) {
    const result = await Effect.runPromise(Effect.gen(function* () {
      const passages = turn.sourceId
        ? yield* Effect.tryPromise({
          try: () => blobs.read(turn.sourceId!),
          catch: () => "reading-unavailable" as const,
        }).pipe(Effect.map((text) => rankPassages(readingPassages(turn.sourceId!, text), turn.question)))
        : [];
      const history = repository.priorTurns(turn).flatMap((prior) => prior.answer
        ? [{ question: prior.question, answer: prior.answer.text }] : []);
      const prompt = boundedPrompt(turn.question, passages, history, limits.maxInputChars);
      if (!prompt || (turn.sourceId && !prompt.passages.length)) return yield* Effect.fail("context-limit" as const);
      return yield* answerModel(prompt, turn.attempt);
    }).pipe(Effect.result));
    repository.finishTurn(turn, Result.isFailure(result) ? result.failure : result.success);
    return repository.findTurn(turn.conversationId, turn.id);
  }
  return {
    thread(conversationId: string) {
      requireConversation(conversationId);
      return {
        sources: repository.listSources(conversationId),
        turns: repository.listTurns(conversationId),
        takeaways: repository.listTakeaways(conversationId),
      };
    },
    async addReading(input: { conversationId: string; id: string; title: string; text: string; filename?: string }) {
      requireConversation(input.conversationId);
      if (Buffer.byteLength(input.text, "utf8") > maxReadingBytes || input.text.includes("\0")) {
        throw new TRPCError({ code: "BAD_REQUEST" });
      }
      const source = { id: input.id, title: input.title, filename: input.filename ?? null };
      if (!await blobs.put(source.id, input.text)) throw new TRPCError({ code: "CONFLICT" });
      const recorded = repository.createSource(input.conversationId, source);
      if (recorded?.title !== source.title || recorded.filename !== source.filename) {
        throw new TRPCError({ code: "CONFLICT" });
      }
      return recorded;
    },
    async read(conversationId: string, sourceId: string, passageId?: string) {
      const source = sourceFor(conversationId, sourceId);
      const text = await blobs.read(source.id);
      if (passageId === undefined) return { source, text, passage: null };
      const passage = readingPassages(source.id, text).find(({ id }) => id === passageId);
      if (!passage) throw notFound();
      return { source, text: passage.text, passage: { start: passage.start, end: passage.end } };
    },
    async ask(input: Pick<Turn, "conversationId" | "id" | "question" | "sourceId">) {
      requireConversation(input.conversationId);
      if (input.sourceId) sourceFor(input.conversationId, input.sourceId);
      const turn = repository.startTurn(input, deadline());
      if (turn) return answer(turn);
      const existing = repository.findTurn(input.conversationId, input.id);
      if (existing?.question === input.question && existing.sourceId === input.sourceId) return existing;
      throw new TRPCError({ code: "CONFLICT" });
    },
    async retry(conversationId: string, id: string, attempt: number) {
      const claimed = repository.retryTurn(conversationId, id, attempt, deadline());
      if (claimed) return answer(claimed);
      const existing = repository.findTurn(conversationId, id);
      if (!existing) throw notFound();
      return existing;
    },
    saveTakeaway(conversationId: string, id: string, text: string) {
      requireConversation(conversationId);
      const takeaway = repository.createTakeaway(conversationId, id, text);
      if (takeaway?.text !== text) throw new TRPCError({ code: "CONFLICT" });
      return takeaway;
    },
  };
}

export type DiscussionService = ReturnType<typeof createDiscussionService>;
