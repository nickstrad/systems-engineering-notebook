import { expect, test } from "@playwright/test";
import { signInOwner, testOwner } from "./support/owner";

const id = "47bcfc52-0f43-4722-96e0-ed3650467741";

test("workspace endpoints require an owner and the mounted signup endpoint is closed", async ({ request }) => {
  const readRoutes = [
    "/api/trpc/conversations.list",
    `/api/trpc/discussion.read?input=${encodeURIComponent(JSON.stringify({ conversationId: id, sourceId: id }))}`,
    `/api/trpc/investigations.get?input=${encodeURIComponent(JSON.stringify({ conversationId: id }))}`,
  ];
  for (const url of readRoutes) {
    const denied = await request.get(url);
    expect(denied.status()).toBe(401);
    expect(denied.headers()["cache-control"]).toBe("no-store");
  }
  const ask = await request.post("/api/trpc/discussion.ask", {
    data: { conversationId: id, id, question: "This must never reach the provider.", sourceId: null },
  });
  expect(ask.status()).toBe(401);

  const signup = await request.post("/api/auth/sign-up/email", {
    data: { name: "Uninvited user", email: "uninvited@example.invalid", password: "fixture-only-uninvited-password" },
  });
  expect(signup.status()).toBe(400);
  expect(await signup.json()).toMatchObject({ code: "EMAIL_PASSWORD_SIGN_UP_DISABLED" });
  expect(signup.headers()["cache-control"]).toBe("no-store");
  const foreignOrigin = await request.get("/api/auth/get-session", {
    headers: { Origin: "https://example.invalid" },
  });
  expect(foreignOrigin.status()).toBe(403);
  expect(foreignOrigin.headers()["cache-control"]).toBe("no-store");
});

test("phone sign-in returns to the original private route and sign-out removes access across back navigation", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#/local/workspace");
  await expect(page.getByRole("heading", { name: "Sign in to the local workspace" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByLabel("Owner email").fill(testOwner.email);
  await page.getByLabel("Password", { exact: true }).fill("fixture-only-wrong-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText("Check the owner email and password and try again.");

  await signInOwner(page);
  await page.getByLabel("Title").fill("Phone-only private conversation");
  await page.getByRole("button", { name: "Create conversation" }).click();
  const privateHeading = page.getByRole("heading", { name: "Phone-only private conversation" });
  await expect(privateHeading).toBeVisible();
  const thread = page.url();
  await page.reload();
  await expect(privateHeading).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const token = (await page.context().cookies()).find(({ name }) => name.endsWith(".session_token"));
  expect(token?.httpOnly).toBe(true);
  expect(token?.sameSite).toBe("Lax");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sign in to the local workspace" })).toBeVisible();
  await expect(privateHeading).toHaveCount(0);
  const revoked = await request.get("/api/trpc/conversations.list", { headers: { Cookie: `${token!.name}=${token!.value}` } });
  expect(revoked.status()).toBe(401);
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Sign in to the local workspace" })).toBeVisible();
  await expect(privateHeading).toHaveCount(0);

  await page.goto(thread);
  await expect(page.getByRole("heading", { name: "Sign in to the local workspace" })).toBeVisible();
  await signInOwner(page);
  await expect(page).toHaveURL(thread);
  await expect(privateHeading).toBeVisible();
});
