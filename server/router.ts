import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";
import { conversationId, conversationTitle, type ConversationRepository } from "./conversations.ts";

import type { DiscussionService } from "./discussion-service.ts";
import { maxReadingBytes } from "./readings.ts";

const trpc = initTRPC.context<{ conversations: ConversationRepository; discussion?: DiscussionService }>().create();
const conversationInput = z.object({ conversationId });
const readingId = z.uuid();
const discussion = trpc.procedure.use(({ ctx, next }) => {
  if (!ctx.discussion) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return next({ ctx: { discussion: ctx.discussion } });
});

export const appRouter = trpc.router({
  discussion: trpc.router({
    thread: discussion.input(conversationInput).query(({ ctx, input }) => ctx.discussion.thread(input.conversationId)),
    addReading: discussion.input(conversationInput.extend({
      id: readingId,
      title: conversationTitle,
      text: z.string().min(1).max(maxReadingBytes).refine((value) => value.trim().length > 0),
      filename: z.string().max(160).regex(/^[^/\\\p{Cc}]+\.(?:txt|md|markdown)$/iu).optional(),
    })).mutation(({ ctx, input }) => ctx.discussion.addReading(input)),
    read: discussion.input(conversationInput.extend({
      sourceId: readingId,
      passageId: z.string().min(1).max(80).optional(),
    })).query(({ ctx, input }) => ctx.discussion.read(input.conversationId, input.sourceId, input.passageId)),
    ask: discussion.input(conversationInput.extend({
      id: z.uuid(),
      question: z.string().trim().min(1).max(2_000),
      sourceId: readingId.nullable(),
    })).mutation(({ ctx, input }) => ctx.discussion.ask(input)),
    retry: discussion.input(conversationInput.extend({
      id: z.uuid(),
      attempt: z.number().int().positive(),
    })).mutation(({ ctx, input }) => ctx.discussion.retry(input.conversationId, input.id, input.attempt)),
    saveTakeaway: discussion.input(conversationInput.extend({
      id: z.uuid(),
      text: z.string().trim().min(1).max(4_000),
    })).mutation(({ ctx, input }) => ctx.discussion.saveTakeaway(input.conversationId, input.id, input.text)),
  }),
  conversations: trpc.router({
    list: trpc.procedure.query(({ ctx }) => ctx.conversations.list()),
    get: trpc.procedure.input(z.object({ id: conversationId })).query(({ ctx, input }) => {
      const conversation = ctx.conversations.find(input.id);
      if (!conversation) throw new TRPCError({ code: "NOT_FOUND" });
      return conversation;
    }),
    create: trpc.procedure
      .input(z.object({ id: conversationId, title: conversationTitle }))
      .mutation(({ ctx, input }) => {
        const conversation = ctx.conversations.create({ ...input, createdAt: new Date().toISOString() });
        if (conversation.title !== input.title) throw new TRPCError({ code: "CONFLICT" });
        return conversation;
      }),
  }),
});

export type AppRouter = typeof appRouter;
