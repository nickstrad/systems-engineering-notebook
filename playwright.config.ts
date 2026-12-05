import { defineConfig } from "@playwright/test";

const url = "http://127.0.0.1:4713";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL: url },
  webServer: {
    command: "npm run dev -- --mode test --port 4713 --strictPort",
    url,
    reuseExistingServer: false,
  },
});
