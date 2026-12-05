import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const directory = mkdtempSync(join(tmpdir(), "lab-e2e-"));
try {
  const result = spawnSync("playwright", ["test", ...process.argv.slice(2)], {
    env: { ...process.env, LAB_TEST_DB_PATH: join(directory, "workspace.sqlite") },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(directory, { recursive: true, force: true });
}
