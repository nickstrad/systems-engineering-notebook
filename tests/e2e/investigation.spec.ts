import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { signInOwner } from "./support/owner";

test("an investigation preserves revisions, a pinned brief, evidence reviews and synthesis across reload", async ({ page, browser }) => {
  const itemTitle = `Fencing investigation ${"x".repeat(96)}`;
  await page.goto("/#/local/workspace");
  await signInOwner(page);
  await page.getByLabel("Title").fill("Stale writes discussion");
  await page.getByRole("button", { name: "Create conversation" }).click();
  await page.getByRole("link", { name: "Create engineering item" }).click();
  await expect(page.getByRole("heading", { name: "Review engineering item" })).toBeVisible();
  await page.getByLabel("Item title").fill(itemTitle);
  await page.getByLabel("Objective").fill("Determine whether old tokens can write.");
  await page.getByLabel("Scope", { exact: true }).fill("One destination and one resource.");
  await page.getByLabel("Initial design").fill("Compare the token with the last accepted token.");
  await page.getByRole("button", { name: "Save engineering item" }).click();
  await expect(page.getByRole("heading", { name: "Accepted design · v1" })).toBeVisible();

  await page.getByLabel("Proposed design").fill("Persist the highest accepted token before acknowledging a write.");
  await page.getByRole("button", { name: "Save proposal" }).click();
  await expect(page.getByRole("heading", { name: "Proposal 1 · based on v1" })).toBeVisible();
  await page.getByLabel("Proposed design").fill("Record audit logs separately.");
  await page.getByRole("button", { name: "Save proposal" }).click();
  const first = page.locator("article").filter({ has: page.getByRole("heading", { name: "Proposal 1 · based on v1" }) });
  await expect(page.getByRole("heading", { name: "Proposal 2 · based on v1" })).toBeVisible();
  await expect(page.getByLabel("Proposed design")).toHaveValue("");
  const staleDraft = "Fresh draft started from the old design.";
  await page.getByLabel("Proposed design").fill(staleDraft);
  await expect(page.getByLabel("Proposed design")).toHaveValue(staleDraft);
  const other = await browser.newContext();
  try {
    const editor = await other.newPage();
    await editor.goto(page.url());
    await signInOwner(editor);
    await editor.locator("article").filter({ has: editor.getByRole("heading", { name: "Proposal 1 · based on v1" }) })
      .getByRole("button", { name: "Accept revision" }).click();
    await expect(editor.getByRole("heading", { name: "Accepted design · v2" })).toBeVisible();
    // Refocus the original view so React Query reads the changed item while the form stays mounted.
    await page.evaluate(() => {
      let visibility = "hidden";
      const descriptor = Object.getOwnPropertyDescriptor(document, "visibilityState");
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
      window.dispatchEvent(new Event("visibilitychange"));
      visibility = "visible";
      window.dispatchEvent(new Event("visibilitychange"));
      if (descriptor) Object.defineProperty(document, "visibilityState", descriptor);
      else Reflect.deleteProperty(document, "visibilityState");
    });
    await expect(first.getByText("accepted", { exact: true })).toBeVisible();
  } finally {
    await other.close();
  }
  await expect(page.getByRole("heading", { name: "Accepted design · v2" })).toBeVisible();
  await expect(page.getByLabel("Proposed design")).toHaveValue(staleDraft);
  await expect(page.getByLabel("Base design")).toHaveValue("1");
  await expect(page.getByRole("button", { name: "Save proposal" })).toBeDisabled();
  await page.getByRole("button", { name: "Use current version for this draft" }).click();
  await expect(page.getByLabel("Base design")).toHaveValue("2");
  await expect(page.getByLabel("Proposed design")).toHaveValue(staleDraft);
  const second = page.locator("article").filter({ has: page.getByRole("heading", { name: "Proposal 2 · based on v1" }) });
  await expect(second.getByText("Stale base · current design is v2")).toBeVisible();
  await expect(second.getByRole("button", { name: "Accept revision" })).toBeDisabled();
  await second.getByRole("button", { name: "Reject proposal" }).click();
  await expect(second.getByText("rejected", { exact: true })).toBeVisible();
  await page.getByText("Accepted design history").click();
  await expect(page.getByText("Compare the token with the last accepted token.")).toBeVisible();

  const mainNavigation = page.getByRole("navigation", { name: "Main navigation" });
  await mainNavigation.getByRole("link", { name: "Lab", exact: true }).click();
  const labItem = page.locator("section").filter({ has: page.getByRole("heading", { name: itemTitle, exact: true }) });
  await expect(labItem.getByText("No saved brief", { exact: false })).toBeVisible();
  await labItem.getByRole("link", { name: "Plan experiment" }).click();
  await page.getByLabel("Hypothesis").fill("Fencing prevents old tokens from writing.");
  await page.getByLabel("Workload and fault model").fill("Hold one worker's request in transit.");
  await page.getByLabel("Baseline and variant").fill("Without and with destination fencing.");
  await page.getByLabel("Independent oracle").fill("Read and compare the destination log.");
  await page.getByLabel("Acceptance criteria").fill("No stale writes were accepted.");
  await page.getByLabel("Replay instructions").fill("Replay with seed 71.");
  await page.getByRole("button", { name: "Save experiment brief" }).click();
  const exportReady = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export brief v1" }).click();
  const exported = await exportReady;
  const file = await exported.path();
  expect(file).toBeTruthy();
  const { content, sha256 } = JSON.parse(await readFile(file!, "utf8"));
  expect(content.brief).toMatchObject({ version: 1, designVersion: 2, replay: "Replay with seed 71." });
  expect(content.design).toEqual({ version: 2, text: "Persist the highest accepted token before acknowledging a write." });
  expect(sha256).toBe(createHash("sha256").update(JSON.stringify(content)).digest("hex"));

  await page.getByRole("link", { name: "Project and evidence" }).click();
  await page.getByLabel("Repository URL").fill("https://example.invalid/fencing");
  await page.getByLabel("Commit SHA").fill("a".repeat(40));
  await page.getByRole("button", { name: "Link project revision" }).click();
  await page.getByRole("button", { name: "Attach illustrative sample" }).click();
  await expect(page.getByText("Illustrative run · fictional evidence")).toBeVisible();
  await page.getByText("Import a run manifest", { exact: true }).click();
  const manifest = {
    schemaVersion: 1, id: "run-observed-71", investigationId: content.investigationId, briefVersion: 1,
    designVersion: 2, project: { repository: "https://example.invalid/fencing", commit: "a".repeat(40) },
    provenance: "reported", summary: "The log records one rejected stale write.", scope: "One destination with seed 71.",
  };
  await page.getByLabel("Or upload a JSON manifest").setInputFiles({
    name: "run.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(manifest)),
  });
  await page.getByRole("button", { name: "Import manifest" }).click();
  const imported = page.locator("article").filter({ has: page.getByRole("heading", { name: "run-observed-71", exact: true }) });
  await expect(imported.getByText("Reported run · manually supplied evidence")).toBeVisible();
  await imported.getByText("Review gate for this run").click();
  await imported.getByLabel("Gate verdict").selectOption("pass");
  await imported.getByLabel("Review notes").fill("Pass for the single-destination workload at seed 71.");
  await imported.getByRole("button", { name: "Save gate review" }).click();
  await expect(page.getByText("Current gate verdict · pass · reported evidence")).toBeVisible();
  await page.getByLabel("Commit SHA").fill("b".repeat(40));
  await page.getByRole("button", { name: "Link project revision" }).click();
  await expect(page.getByText("Stale gate review · reported evidence · brief, design or project revision changed")).toBeVisible();

  await page.getByRole("link", { name: "Synthesis", exact: true }).click();
  const synthesis = "Destination enforcement and token allocation are separate responsibilities.";
  await page.getByLabel("Synthesis notes").fill(synthesis);
  await page.getByRole("button", { name: "Save synthesis draft" }).click();
  await page.getByRole("button", { name: "Mark synthesis reviewed" }).click();
  await expect(page.getByText("Synthesis reviewed")).toBeVisible();
  await page.getByRole("button", { name: "Pause item" }).click();
  await expect(page.getByText("Item paused")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Item paused")).toBeVisible();
  await expect(page.getByText("Synthesis reviewed")).toBeVisible();
  const savedSynthesis = page.locator(".panel").filter({ has: page.getByRole("heading", { name: "Synthesis v1" }) });
  await expect(savedSynthesis.getByText(synthesis, { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await mainNavigation.getByRole("link", { name: "Engineering Items", exact: true }).click();
  const savedItem = page.locator("section").filter({ has: page.getByRole("heading", { name: itemTitle, exact: true }) });
  await expect(savedItem.getByText("Paused", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await savedItem.getByRole("link", { name: "Open engineering item" }).click();
  await expect(page.getByRole("heading", { name: "Accepted design · v2" })).toBeVisible();
  await mainNavigation.getByRole("link", { name: "Lab", exact: true }).click();
  await expect(labItem.getByText("Brief v1 · Project linked · 1 reported run · 1 illustrative run")).toBeVisible();
  for (const width of [390, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await labItem.getByRole("link", { name: "Project and evidence" }).click();
  await expect(page.getByText("Stale gate review · reported evidence · brief, design or project revision changed")).toBeVisible();
  await page.getByRole("button", { name: "Resume item" }).click();
  await expect(page.getByText("Item active")).toBeVisible();
});
