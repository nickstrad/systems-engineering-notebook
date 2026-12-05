import { expect, type Page } from "@playwright/test";

export const testOwner = {
  email: "workspace-owner@example.invalid",
  password: "fixture-only-workspace-password",
};

export async function signInOwner(page: Page) {
  await page.getByLabel("Owner email").fill(testOwner.email);
  await page.getByLabel("Password", { exact: true }).fill(testOwner.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
}
