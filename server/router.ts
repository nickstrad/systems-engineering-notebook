import { initTRPC, TRPCError } from "@trpc/server";
import { z } from "zod";
import { conversationId, conversationTitle, type ConversationRepository } from "./conversations.ts";

import type { RagLibrary } from "./rag/library.ts";
import { ocrApproval, ocrId, ocrSelection, type OcrLibrary } from "./rag/ocr-library.ts";
import { isScannedPdf, sourceInput } from "./rag/input.ts";
import type { ArchiveLibrary } from "./archive-library.ts";
import type { DiscussionService } from "./discussion-service.ts";
import { investigationCommand, itemInput } from "./investigation.ts";
import type { InvestigationStore } from "./investigation-store.ts";
import { modelId } from "./model-catalog.ts";
import { maxReadingBytes } from "./readings.ts";

const trpc = initTRPC.context<{ conversations: ConversationRepository; ownerId: string | null; discussion?: DiscussionService; investigations?: InvestigationStore; archiveLibrary?: ArchiveLibrary; rag?: RagLibrary; ocr?: OcrLibrary }>().create();
const conversationInput = z.object({ conversationId });
const readingId = z.uuid();
const owner = trpc.procedure.use(({ ctx, next }) => {
  if (!ctx.ownerId) throw new TRPCError({ code: "UNAUTHORIZED" });
  return next({ ctx: { ownerId: ctx.ownerId } });
});
const discussion = owner.use(({ ctx, next }) => {
  if (!ctx.discussion) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return next({ ctx: { discussion: ctx.discussion } });
});

const investigations = owner.use(({ ctx, next }) => {
  if (!ctx.investigations) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return next({ ctx: { investigations: ctx.investigations } });
});
const rag = owner.use(({ ctx, next }) => {
  if (!ctx.rag) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return next({ ctx: { rag: ctx.rag } });
});
const ocr = rag.use(({ ctx, next }) => {
  if (!ctx.ocr) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
  return next({ ctx: { ocr: ctx.ocr } });
});
const digestId = z.string().regex(/^[a-f0-9]{64}$/);
const revision = z.number().int().positive();

export const appRouter = trpc.router({
  rag: trpc.router({
    list: rag.query(({ ctx }) => ctx.rag.list()),
    add: ocr.input(sourceInput).mutation(async ({ ctx, input }) => {
      try {
        return await ctx.rag.add(input);
      } catch (error) {
        if (!isScannedPdf(error)) throw error;
        const job = await ctx.ocr.stage(input, error);
        return job.sourceId ? ctx.rag.reindex(job.sourceId) : { status: "needs-ocr" as const, job };
      }
    }),
    reindex: rag.input(digestId).mutation(({ ctx, input }) => ctx.rag.reindex(input)),
    ocr: trpc.router({
      list: ocr.query(({ ctx }) => ctx.ocr.list()),
      select: ocr.input(ocrSelection).mutation(({ ctx, input }) => ctx.ocr.select(input)),
      batch: ocr.input(ocrId).mutation(({ ctx, input }) => ctx.ocr.batch(input)),
      approve: ocr.input(ocrApproval).mutation(({ ctx, input }) => ctx.ocr.approve(input)),
      resumeApproval: ocr.input(ocrId).mutation(({ ctx, input }) => ctx.ocr.resumeApproval(input)),
    }),
    passage: rag.input(digestId).query(({ ctx, input }) => ctx.rag.passage(input)),
  }),
  library: trpc.router({
    archive: owner.query(({ ctx }) => {
      if (!ctx.archiveLibrary) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      return ctx.archiveLibrary.read();
    }),
  }),
  investigations: trpc.router({
    list: investigations.query(({ ctx }) => ctx.investigations.list()),
    get: investigations.input(conversationInput).query(({ ctx, input }) => ctx.investigations.get(input.conversationId)),
    create: investigations.input(conversationInput.extend({ item: itemInput })).mutation(({ ctx, input }) =>
      ctx.investigations.create(input.conversationId, input.item)),
    transition: investigations.input(conversationInput.extend({ revision, command: investigationCommand })).mutation(({ ctx, input }) =>
      ctx.investigations.apply(input.conversationId, input.revision, input.command)),
    exportBrief: investigations.input(conversationInput.extend({ version: revision })).query(({ ctx, input }) =>
      ctx.investigations.exportBrief(input.conversationId, input.version)),
  }),
  discussion: trpc.router({
    models: discussion.input(conversationInput).query(({ ctx, input }) => ctx.discussion.models(input.conversationId)),
    selectModel: discussion.input(conversationInput.extend({ modelId: modelId.nullable() }))
      .mutation(({ ctx, input }) => ctx.discussion.selectModel(input.conversationId, input.modelId)),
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
      useLibrary: z.boolean().optional(),
      expectedModelId: modelId,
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
    list: owner.query(({ ctx }) => ctx.conversations.list()),
    get: owner.input(z.object({ id: conversationId })).query(async ({ ctx, input }) => {
      const conversation = await ctx.conversations.find(input.id);
      if (!conversation) throw new TRPCError({ code: "NOT_FOUND" });
      return conversation;
    }),
    create: owner
      .input(z.object({ id: conversationId, title: conversationTitle }))
      .mutation(async ({ ctx, input }) => {
        const conversation = await ctx.conversations.create({ ...input, createdAt: new Date().toISOString() });
        if (conversation.title !== input.title) throw new TRPCError({ code: "CONFLICT" });
        return conversation;
      }),
  }),
});

export type AppRouter = typeof appRouter;
