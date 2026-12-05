import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { workspaceServer } from "./server/vite-workspace.ts";

export default defineConfig({
  envDir: false,
  server: { host: "127.0.0.1", fs: { deny: [".env", ".env.*", ".git/**", "*.crt", "*.pem", "**/.data/**", "**/*.sqlite*", "**/*.db*", "**/*.lab-reading"] } },
  preview: { host: "127.0.0.1" },
  plugins: [react(), tailwindcss(), workspaceServer()],
});
