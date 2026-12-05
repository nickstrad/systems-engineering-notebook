import { expect, test } from "@playwright/test";

test("a learner creates and resumes a conversation across browser contexts", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Open local workspace" }).click();
  await expect(page.getByText("No conversations yet.")).toBeVisible();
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
