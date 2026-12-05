import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";
import { conversationId, conversationTitle, type ConversationRepository } from "./conversations.ts";

const trpc = initTRPC.context<{ conversations: ConversationRepository }>().create();

export const appRouter = trpc.router({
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
