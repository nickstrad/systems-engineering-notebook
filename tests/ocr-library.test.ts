import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect } from "effect";
import { sqliteConnection } from "../server/database.ts";
import { localByteBlobs } from "../server/readings.ts";
import { fixtureRag } from "../server/rag/index.ts";
import { ScannedPdf } from "../server/rag/input.ts";
import { createRagLibrary } from "../server/rag/library.ts";
import { createOcrLibrary } from "../server/rag/ocr-library.ts";
import { fakePdf } from "./support/pdf.ts";

test("a confirmed scan range is leased, checkpoints successful pages, and retries only failures before approval", async (t) => {
  const db = sqliteConnection(":memory:");
  t.after(() => db.close());
  const blobs = localByteBlobs(undefined);
  const { embedder, index } = fixtureRag();
  const rag = await createRagLibrary(db.sql, blobs, embedder, index);
  const submissions: number[][] = [];
  let release: () => void = () => {};
  let checkpointed: () => void = () => {};
  const callCanFinish = new Promise<void>((resolve) => { release = resolve; });
  const firstStored = new Promise<void>((resolve) => { checkpointed = resolve; });
  const ocr = await createOcrLibrary(db.sql, blobs, rag, async (_bytes, pages, checkpoint) => {
    submissions.push(pages);
    if (submissions.length === 1) {
      await checkpoint({ page: 2, result: { page: 2, text: "Physical page two about fencing" } });
      checkpointed();
      await callCanFinish;
      await checkpoint({ page: 3, error: new Error("fixture failure") });
    } else {
      await checkpoint({ page: 3, result: { page: 3, text: "Physical page three about backpressure" } });
    }
  });
  const input = { kind: "file", title: "Scan", filename: "scan.pdf", data: fakePdf(["", "", ""]) } as const;
  const scan = new ScannedPdf(Buffer.from(input.data, "base64"), null, 3);
  const job = await ocr.stage(input, scan);
  assert.equal((await ocr.stage(input, scan)).id, job.id);
  assert.equal((await ocr.batch(job.id)).attempted, 0);
  assert.deepEqual(submissions, []);
  await assert.rejects(ocr.select({ id: job.id, first: 2, last: 4 }));
  await ocr.select({ id: job.id, first: 2, last: 3 });
  const batch = ocr.batch(job.id);
  await firstStored;
  try {
    const concurrent = await ocr.batch(job.id);
    assert.equal(concurrent.attempted, 0);
    assert.deepEqual(concurrent.job.progress.map(({ page, status }) => [page, status]), [[2, "ready"], [3, "running"]]);
    await assert.rejects(ocr.select({ id: job.id, first: 1, last: 1 }), /current batch/);
    assert.deepEqual((await rag.list()).sources, []);
  } finally {
    release();
  }
  assert.equal((await batch).failed, 1);
  assert.equal((await ocr.batch(job.id)).failed, 0);
  assert.deepEqual(submissions, [[2, 3], [3]]);
  const pages = [{ page: 2, text: "Fencing tokens reject stale clients." }, { page: 3, text: "Backpressure controls admission." }];
  await assert.rejects(ocr.approve({ id: job.id, pages: [...pages].reverse() }), /page order/);
  const saved = await ocr.approve({ id: job.id, pages });
  assert.equal(saved.status, "ready");
  assert.equal((await ocr.resumeApproval(job.id)).source.id, saved.source.id);
  assert.equal((await ocr.list()).jobs.length, 0);
  const [hit] = await Effect.runPromise(rag.retrieve(pages[0].text));
  assert.match(hit.text, /Page 2/);
  const passage = await rag.passage(hit.id.slice("library:".length));
  assert.equal(passage.page, 2);
  assert.equal(passage.text, pages[0].text);
  assert.deepEqual(await blobs.read(`rag-${(await db.sql.statement("SELECT digest FROM rag_ocr_jobs WHERE id = ?").get(job.id))?.digest}`), scan.bytes);
});
