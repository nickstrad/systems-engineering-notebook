import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import { pageRange } from "../scripts/ocr-pdf.ts";
import { transcribePages } from "../server/rag/ocr-engine.ts";

test("OCR page selection is explicit and cannot go past the document", () => {
  assert.deepEqual(pageRange("2-4", 5), [2, 3, 4]);
  assert.deepEqual(pageRange("3", 5), [3]);
  assert.deepEqual(pageRange("all", 3), [1, 2, 3]);
  for (const range of ["0", "4-2", "2-6", "1;ls", "1,3"]) assert.throws(() => pageRange(range, 5));
});

test("OCR dispatches bounded concurrent requests, keeps page order and isolates failures", async () => {
  let active = 0;
  let peak = 0;
  const order: number[] = [];
  const attempts = await transcribePages([1, 2, 3, 4], 2, async (page) => {
    active++;
    peak = Math.max(peak, active);
    await setTimeout(page === 1 ? 35 : 1);
    active--;
    order.push(page);
    if (page === 3) throw new Error("Fixture failure");
    return { page, text: `Page ${page}` };
  });
  assert.equal(peak, 2);
  assert.deepEqual(attempts.map(({ page }) => page), [1, 2, 3, 4]);
  assert.notEqual(order[0], 1);
  assert.deepEqual(attempts.filter((attempt) => "error" in attempt).map(({ page }) => page), [3]);
  assert.equal(attempts.filter((attempt) => "result" in attempt).length, 3);
});
