import { expect, test } from "@playwright/test";
import { signInOwner } from "./support/owner";

test("a learner creates and resumes a conversation across browser contexts", async ({ page, browser }) => {
  await page.goto("/");
  await signInOwner(page);
  await expect(page.getByRole("heading", { name: "Conversations", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Saved conversations" })).toBeVisible();
  await page.getByLabel("Title").fill("Failure detection notes");
  await page.getByRole("button", { name: "Create conversation" }).click();
  await expect(page.getByRole("heading", { name: "Failure detection notes" })).toBeVisible();
  await expect(page.getByText("No messages yet.")).toBeVisible();
  const threadUrl = page.url();

  await page.reload();
  await expect(page.getByRole("heading", { name: "Failure detection notes" })).toBeVisible();
  const independentContext = await browser.newContext();
  try {
    const otherPage = await independentContext.newPage();
    await otherPage.goto(threadUrl);
    await signInOwner(otherPage);
    await expect(otherPage.getByRole("heading", { name: "Failure detection notes" })).toBeVisible();
    await otherPage.getByRole("link", { name: "All conversations" }).click();
    await otherPage.getByRole("link", { name: "Failure detection notes" }).click();
    await expect(otherPage).toHaveURL(threadUrl);
  } finally {
    await independentContext.close();
  }

  await page.goto("/#/local/workspace/47bcfc52-0f43-4722-96e0-ed3650467741");
  await expect(page.getByRole("heading", { name: "Conversation unavailable" })).toBeVisible();
  await page.getByRole("link", { name: "All conversations" }).click();
  await expect(page.getByRole("link", { name: "Failure detection notes" })).toBeVisible();
});

test("the API denies cross-origin requests", async ({ request }) => {
  const response = await request.get("/api/trpc/conversations.list", {
    headers: { Origin: "http://example.invalid" },
  });
  expect(response.status()).toBe(403);
});

test("the demo design still supports saving and accepting a revision", async ({ page }) => {
  await page.goto("/");
  await signInOwner(page);
  await page.getByRole("link", { name: "Demo workspace" }).click();
  await page.getByRole("link", { name: "Open design" }).click();
  await page.getByRole("link", { name: "Review engineering item" }).click();
  await page.getByRole("button", { name: "Save engineering item" }).click();
  await page.getByRole("link", { name: "Review a revision" }).click();
  await page.getByRole("button", { name: "Save proposal" }).click();
  await page.getByRole("button", { name: "Accept saved revision" }).click();
  await expect(page.getByText("Revision accepted.")).toBeVisible();
  await page.getByRole("link", { name: "Back to design and history" }).click();
  await expect(page.getByRole("heading", { name: "Accepted design · v2" })).toBeVisible();
});

test("a reading grounds a retried answer, opens a citation and persists with a takeaway", async ({ page }) => {
  await page.goto("/#/local/workspace");
  await signInOwner(page);
  await page.getByLabel("Title").fill("Reading and fencing");
  await page.getByRole("button", { name: "Create conversation" }).click();
  await expect(page.getByRole("heading", { name: "Reading and fencing" })).toBeVisible();

  await page.getByText("Add a reading", { exact: true }).click();
  await page.getByLabel("Reading title").fill("Lease notes");
  await page.getByLabel("Paste reading text").fill("Leases expire. Fencing protects a destination that compares monotonically increasing tokens.");
  await page.getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByRole("link", { name: "Lease notes" })).toBeVisible();

  await page.getByLabel("Reading title").fill("Throughput notes");
  await page.getByLabel("Or upload a text or Markdown file").setInputFiles({
    name: "throughput.md",
    mimeType: "text/markdown",
    buffer: Buffer.from("# Throughput\nDestination capacity limits accepted writes."),
  });
  await page.getByRole("button", { name: "Save reading" }).click();
  await expect(page.getByRole("link", { name: "Throughput notes" })).toBeVisible();

  const question = "Fixture retry: estimate throughput for a destination.";
  await page.getByLabel("Question", { exact: true }).fill(question);
  await page.getByLabel("Reading for this question").selectOption({ label: "Throughput notes" });
  await page.getByRole("button", { name: "Ask question" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Your question was saved.");
  await page.reload();
  await expect(page.getByText(question, { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Retry answer" }).click();
  await expect(page.getByRole("heading", { name: "Estimate write throughput" })).toBeVisible();
  await expect(page.getByText("1,000 writes/s", { exact: true }).first()).toBeVisible();
  await page.getByRole("slider", { name: "Workers" }).focus();
  await page.keyboard.press("End");
  await expect(page.getByText("4,000 writes/s", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Passage 1" }).click();
  await expect(page.getByRole("heading", { name: "Cited passage" })).toBeVisible();
  await expect(page.locator("blockquote")).toContainText("Destination capacity limits accepted writes.");
  const citationUrl = page.url();
  await page.reload();
  await expect(page.locator("blockquote")).toContainText("Destination capacity limits accepted writes.");
  await expect(page).toHaveURL(citationUrl);
  await page.getByRole("link", { name: "Open full reading" }).click();
  await expect(page.getByText("throughput.md", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Close reading" }).click();

  await page.getByLabel("Question", { exact: true }).fill("What is a useful next check?");
  await page.getByLabel("Reading for this question").selectOption("");
  await page.getByRole("button", { name: "Ask question" }).click();
  await expect(page.getByText(/Illustrative source-free response/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Passage 1" })).toHaveCount(1);

  const takeaway = "Measure destination capacity before adding workers.";
  await page.getByLabel("Takeaway", { exact: true }).fill(takeaway);
  await page.getByRole("button", { name: "Save takeaway" }).click();
  await expect(page.getByText(takeaway, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(takeaway, { exact: true })).toBeVisible();
  await expect(page.getByRole("group", { name: "Assistant reply", exact: true })).toHaveCount(2);
  await expect(page.getByText(question, { exact: true })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Lease notes" })).toBeVisible();
});

test("the phone chatbox saves the model choice and sends with Enter", async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto("/#/local/workspace");
  await signInOwner(page);
  await page.getByLabel("Title").fill("Model selection");
  await page.getByRole("button", { name: "Create conversation" }).click();
  const composer = page.locator(".chat-composer");
  await composer.getByText("Canned responses", { exact: false }).first().click();
  await expect(composer.getByLabel("Conversation model")).toBeHidden();
  await composer.getByRole("button", { name: /Canned reasoning example/ }).click();
  await composer.getByText("Advanced", { exact: true }).click();
  await expect(composer.getByText("Reasoning supported")).toBeVisible();
  await page.reload();
  await expect(composer.locator("summary").first()).toContainText("Canned reasoning example");
  const question = composer.getByRole("textbox", { name: "Question" });
  await question.fill("How does compaction work?");
  await question.press("Enter");
  await expect(page.getByText(/Illustrative source-free response/)).toBeVisible();
  await expect(page.locator(".discussion-turn .chat-model-id")).toHaveText("Canned reasoning example");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(393);
});
