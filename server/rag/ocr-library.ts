import { randomUUID } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import type { SqlDatabase } from "../database.ts";
import type { ByteBlobs } from "../readings.ts";
import { digest, textBlocks } from "./chunk.ts";
import type { ScannedPdf, SourceInput } from "./input.ts";
import type { RagLibrary } from "./library.ts";
import { defaultOcrModel, gatewayTranscriber, ocrPageResult, renderPdfPage, transcribePages, type PageAttempt } from "./ocr-engine.ts";

const maxRange = 20;
const maxPageChars = 12_000;
const batchSize = 3;
const leaseMs = 150_000;

export const ocrId = z.string().regex(/^[a-f0-9]{64}$/);
export const ocrSelection = z.object({ id: ocrId, first: z.number().int().positive(), last: z.number().int().positive() });
export const ocrApproval = z.object({ id: ocrId, pages: z.array(z.object({
  page: z.number().int().positive(), text: z.string().trim().min(1).max(maxPageChars),
})).min(1).max(maxRange) });

type OcrRunner = (bytes: Buffer, pages: number[], checkpoint: (attempt: PageAttempt) => Promise<void>) => Promise<unknown>;
type Progress = { page: number; text: string | null; status: "pending" | "running" | "failed" | "ready" };

export function createGatewayOcrRunner(key: string, remote?: (bytes: Buffer, page: number) => Promise<Uint8Array>): OcrRunner {
  const transcribe = gatewayTranscriber(key, defaultOcrModel);
  const runPages = (pages: number[], render: (page: number) => Promise<Uint8Array>, checkpoint: (attempt: PageAttempt) => Promise<void>) =>
    transcribePages(pages, batchSize, async (page) => {
      const image = await render(page);
      return ocrPageResult.parse({ page, ...await transcribe(image, page) });
    }, checkpoint);
  return async (bytes, pages, checkpoint) => {
    if (remote) return runPages(pages, (page) => remote(bytes, page), checkpoint);
    const directory = await mkdtemp(join(tmpdir(), "lab-ocr-"));
    try {
      const filename = join(directory, "source.pdf");
      await writeFile(filename, bytes, { flag: "wx", mode: 0o600 });
      return await runPages(pages, (page) => renderPdfPage(filename, page, 2400), checkpoint);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  };
}

export const fixtureOcrRunner: OcrRunner = (_bytes, pages, checkpoint) => transcribePages(pages, batchSize, async (page) => ({
  page, text: `Fixture transcription for physical page ${page}.`,
}), checkpoint);

export async function createOcrLibrary(db: SqlDatabase, blobs: ByteBlobs, rag: RagLibrary, runOcr?: OcrRunner, remote = false) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS rag_ocr_jobs (
      id TEXT PRIMARY KEY, digest TEXT NOT NULL, title TEXT NOT NULL, url TEXT, filename TEXT,
      page_count INTEGER NOT NULL, first_page INTEGER, last_page INTEGER, approval TEXT, source_id TEXT,
      batch_lease TEXT, batch_deadline BIGINT
    );
    CREATE TABLE IF NOT EXISTS rag_ocr_pages (
      job_id TEXT NOT NULL REFERENCES rag_ocr_jobs(id), page INTEGER NOT NULL,
      status TEXT NOT NULL, lease TEXT, deadline BIGINT, text TEXT, PRIMARY KEY (job_id, page)
    );
  `);
  const getJob = db.statement("SELECT * FROM rag_ocr_jobs WHERE id = ?");
  const getPages = db.statement("SELECT page, text, status, deadline FROM rag_ocr_pages WHERE job_id = ? AND page BETWEEN ? AND ? ORDER BY page");
  const claim = db.statement(`
    INSERT INTO rag_ocr_pages (job_id, page, status, lease, deadline) VALUES (?, ?, 'running', ?, ?)
    ON CONFLICT (job_id, page) DO UPDATE SET status = 'running', lease = excluded.lease, deadline = excluded.deadline
    WHERE rag_ocr_pages.status = 'failed' OR (rag_ocr_pages.status = 'running' AND rag_ocr_pages.deadline <= ?)
  `);
  const finish = db.statement(`
    UPDATE rag_ocr_pages SET status = ?, text = ?, lease = NULL, deadline = NULL
    WHERE job_id = ? AND page = ? AND lease = ?
  `);

  async function requireJob(id: string) {
    const row = await getJob.get(id);
    if (!row) throw new TRPCError({ code: "NOT_FOUND" });
    return row;
  }

  async function describe(row: Record<string, unknown>) {
    const id = String(row.id);
    const first = row.first_page as number | null;
    const last = row.last_page as number | null;
    const progress: Progress[] = [];
    if (first !== null && last !== null) {
      const existing = new Map((await getPages.all(id, first, last)).map((page) => [Number(page.page), page]));
      for (let page = first; page <= last; page++) {
        const record = existing.get(page);
        const expired = record?.status === "running" && Number(record.deadline) <= Date.now();
        progress.push({
          page, text: record?.text as string | null ?? null,
          status: expired ? "failed" : record?.status as Progress["status"] ?? "pending",
        });
      }
    }
    return {
      id, title: String(row.title), pageCount: Number(row.page_count), first, last, progress,
      sourceId: row.source_id as string | null, approvalPending: Boolean(row.approval) && !row.source_id,
    };
  }

  type Job = Awaited<ReturnType<typeof describe>>;
  function ensureEnabled() {
    if (!runOcr) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "AI transcription isn’t configured on this server." });
    return runOcr;
  }

  async function stage(input: SourceInput, pdf: ScannedPdf) {
    const checksum = digest(pdf.bytes);
    const filename = input.kind === "file" ? input.filename : null;
    const id = digest(JSON.stringify([checksum, input.title, pdf.url, filename]));
    if (!await blobs.put(`rag-${checksum}`, pdf.bytes, "application/pdf")) throw new Error("Couldn’t save scanned PDF.");
    await db.statement(`INSERT INTO rag_ocr_jobs (id, digest, title, url, filename, page_count)
      VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`).run(id, checksum, input.title, pdf.url, filename, pdf.pages);
    return describe(await requireJob(id));
  }

  async function select({ id, first, last }: z.infer<typeof ocrSelection>) {
    ensureEnabled();
    const row = await requireJob(id);
    if (last > Number(row.page_count) || last < first || last - first + 1 > maxRange) {
      throw new TRPCError({ code: "BAD_REQUEST", message: `Choose up to ${maxRange} physical pages in this PDF.` });
    }
    const updated = await db.statement(`UPDATE rag_ocr_jobs SET first_page = ?, last_page = ?
      WHERE id = ? AND approval IS NULL AND (batch_lease IS NULL OR batch_deadline <= ?)`).run(first, last, id, Date.now());
    if (updated.changes !== 1) throw new TRPCError({ code: "CONFLICT", message: "Finish the current batch before changing the range. Approved transcriptions are fixed." });
    return describe(await requireJob(id));
  }

  async function batch(id: string): Promise<{ job: Job; attempted: number; failed: number }> {
    const run = ensureEnabled();
    const row = await requireJob(id);
    const job = await describe(row);
    if (row.approval || job.first === null) return { job, attempted: 0, failed: 0 };
    const pending = job.progress.filter(({ status }) => status === "pending" || status === "failed").slice(0, batchSize);
    if (!pending.length) return { job, attempted: 0, failed: 0 };
    const bytes = await blobs.read(`rag-${row.digest}`);
    const lease = randomUUID();
    const now = Date.now();
    const acquired = await db.statement(`UPDATE rag_ocr_jobs SET batch_lease = ?, batch_deadline = ?
      WHERE id = ? AND approval IS NULL AND first_page = ? AND last_page = ?
      AND (batch_lease IS NULL OR batch_deadline <= ?)`).run(lease, now + leaseMs, id, job.first, job.last, now);
    if (acquired.changes !== 1) return { job: await describe(await requireJob(id)), attempted: 0, failed: 0 };

    const chosen: number[] = [];
    let failed = 0;
    try {
      for (const { page } of pending) {
        if ((await claim.run(id, page, lease, now + leaseMs, now)).changes === 1) chosen.push(page);
      }
      if (chosen.length) await run(bytes, chosen, async (attempt) => {
        if (!chosen.includes(attempt.page)) return;
        const text = "result" in attempt ? attempt.result.text.trim() : "";
        const usable = Boolean(text && text.length <= maxPageChars);
        await finish.run(usable ? "ready" : "failed", usable ? text : null, id, attempt.page, lease);
        if (!usable) failed += 1;
      });
    } catch {
      // Remaining leased pages are marked retryable below. Completed checkpoints are retained.
    } finally {
      for (const page of chosen) failed += (await finish.run("failed", null, id, page, lease)).changes;
      await db.statement(`UPDATE rag_ocr_jobs SET batch_lease = NULL, batch_deadline = NULL
        WHERE id = ? AND batch_lease = ?`).run(id, lease);
    }
    return { job: await describe(await requireJob(id)), attempted: chosen.length, failed };
  }

  async function approve({ id, pages }: z.infer<typeof ocrApproval>) {
    const row = await requireJob(id);
    const job = await describe(row);
    if (job.progress.length !== pages.length ||
        !job.progress.every(({ status, page }, position) => status === "ready" && pages[position].page === page)) {
      throw new TRPCError({ code: "CONFLICT", message: "Wait for all selected pages and review them in page order." });
    }
    const blocks = pages.flatMap(({ text, page }) => /^\[blank page\]$/i.test(text) ? [] : textBlocks(text, page));
    if (!blocks.length) throw new TRPCError({ code: "BAD_REQUEST", message: "Add readable text before saving a transcript." });
    const approval = JSON.stringify(pages);
    const result = await rag.addTranscript({
      title: job.title, bytes: await blobs.read(`rag-${row.digest}`),
      url: row.url as string | null, filename: row.filename as string | null,
    }, blocks, digest(approval), async () => {
      const saved = await db.statement(`UPDATE rag_ocr_jobs SET approval = ?
        WHERE id = ? AND approval IS NULL AND first_page = ? AND last_page = ?`)
        .run(approval, id, job.first, job.last);
      if (saved.changes !== 1 && (await requireJob(id)).approval !== approval) {
        throw new TRPCError({ code: "CONFLICT", message: "The selected pages or approved transcript changed." });
      }
    });
    await db.statement("UPDATE rag_ocr_jobs SET source_id = ? WHERE id = ?").run(result.source.id, id);
    return result;
  }

  return {
    stage, select, batch, approve,
    async list() {
      const rows = await db.statement("SELECT * FROM rag_ocr_jobs WHERE source_id IS NULL ORDER BY title, id").all();
      return { enabled: Boolean(runOcr), remote, maxRange, jobs: await Promise.all(rows.map(describe)) };
    },
    async resumeApproval(id: string) {
      const row = await requireJob(id);
      if (typeof row.approval !== "string") throw new TRPCError({ code: "CONFLICT", message: "Review the transcript first." });
      return approve(ocrApproval.parse({ id, pages: JSON.parse(row.approval) }));
    },
  };
}

export type OcrLibrary = Awaited<ReturnType<typeof createOcrLibrary>>;
