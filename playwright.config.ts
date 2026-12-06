import { randomBytes } from "node:crypto";
import { defineConfig } from "@playwright/test";
import { testOwner } from "./tests/e2e/support/owner";

const url = "http://127.0.0.1:4713";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL: url },
  webServer: {
    command: "npm run dev -- --port 4713",
    url,
    env: {
      LAB_TEST_MODE: "1",
      LAB_TEST_RAG: "fixture",
      LAB_TEST_DATABASE: "sqlite",
      LAB_TEST_BLOBS: "filesystem",
      LAB_TEST_AUTH_SECRET: randomBytes(32).toString("hex"),
      LAB_TEST_OWNER_EMAIL: testOwner.email,
      LAB_TEST_OWNER_PASSWORD: testOwner.password,
    },
    reuseExistingServer: false,
  },
});
