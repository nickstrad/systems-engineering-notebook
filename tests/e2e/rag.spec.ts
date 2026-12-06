import { expect, test } from "@playwright/test";
import { fakePdf } from "../support/pdf";
import { signInOwner } from "./support/owner";

test("an imported transcript is cited across conversations and can be skipped", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/local/library");
  const privateLibrary = await page.request.get("/api/trpc/rag.list");
  expect(privateLibrary.status()).toBe(401);
  await signInOwner(page);
  await page.getByText("Add a searchable reading", { exact: true }).click();
  await page.getByLabel("Import from").selectOption("text");
  await page.getByLabel("Source title").fill("Zircon journal");
  const excerpt = "Zircon journal uses unique sequenced record identifiers during replay.";
  await page.getByLabel("Reading text").fill(excerpt);
  await page.getByRole("button", { name: "Save and index" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Zircon journal" })).toContainText("Searchable");
  expect(await page.locator("body").evaluate((body) => body.scrollWidth)).toBeLessThanOrEqual(390);
  await page.goto("/#/local/workspace");
  await page.getByLabel("Title").fill("Check the library");
  await page.getByRole("button", { name: "Create conversation" }).click();
  await page.getByLabel("Question", { exact: true }).fill(excerpt);
  await page.getByRole("button", { name: "Ask question" }).click();
  await page.getByRole("link", { name: "Library passage 1" }).click();
  await expect(page.locator("blockquote")).toHaveText(excerpt);
  await page.getByRole("link", { name: "Close reading" }).click();
  await page.getByText("Web search and context", { exact: true }).click();
  await page.getByLabel("Skip Library for this message").check();
  await page.getByLabel("Question", { exact: true }).fill(excerpt);
  await page.getByRole("button", { name: "Ask question" }).click();
  await expect(page.getByText(/Illustrative source-free response/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Library passage 1" })).toHaveCount(1);
});

test("a scanned PDF offers explicit OCR, accepts corrections, and cites the physical page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/local/library");
  await signInOwner(page);
  await page.getByText("Add a searchable reading", { exact: true }).click();
  await page.getByLabel("Source title").fill("Page-numbered scan");
  await page.getByLabel("Reading file").setInputFiles({
    name: "sample-scan.pdf", mimeType: "application/pdf", buffer: Buffer.from(fakePdf(["", "", ""]), "base64"),
  });
  await page.getByRole("button", { name: "Save and index" }).click();
  const job = page.getByRole("region", { name: "Transcription for Page-numbered scan" });
  await expect(job).toBeVisible();
  await expect(job.getByText(/of .* pages transcribed/)).toHaveCount(0);
  await job.getByRole("button", { name: "Transcribe pages 1–2 preview" }).click();
  await expect(job.getByText("2 of 2 pages transcribed")).toBeVisible();
  await page.reload();
  await expect(job.getByText("2 of 2 pages transcribed")).toBeVisible();
  await job.getByLabel("First page").fill("2");
  await job.getByLabel("Last page").fill("2");
  await job.getByRole("button", { name: "Transcribe selected pages" }).click();
  await expect(job.getByText("1 of 1 pages transcribed")).toBeVisible();
  await job.getByText("Review transcript", { exact: true }).click();
  const excerpt = "Semaphore velvet constrains outstanding transactions during replica teardown.";
  await job.getByLabel("PDF page 2").fill(excerpt);
  await job.getByRole("button", { name: "Approve and save transcript" }).click();
  await expect(job).toHaveCount(0);
  await page.reload();
  await page.getByText("Add a searchable reading", { exact: true }).click();
  await page.getByLabel("Source title").fill("Page-numbered scan");
  await page.getByLabel("Reading file").setInputFiles({
    name: "sample-scan.pdf", mimeType: "application/pdf", buffer: Buffer.from(fakePdf(["", "", ""]), "base64"),
  });
  await page.getByRole("button", { name: "Save and index" }).click();
  await expect(page.getByText("Page-numbered scan is ready to search.", { exact: true })).toBeVisible();
  await expect(job).toHaveCount(0);
  await page.goto("/#/local/workspace");
  await page.getByLabel("Title").fill("Ask about the scan");
  await page.getByRole("button", { name: "Create conversation" }).click();
  await page.getByLabel("Question", { exact: true }).fill(excerpt);
  await page.getByRole("button", { name: "Ask question" }).click();
  await page.getByRole("link", { name: "Library passage 1" }).click();
  await expect(page.locator("blockquote")).toHaveText(excerpt);
  await expect(page.getByText("Page 2", { exact: true })).toBeVisible();
});
