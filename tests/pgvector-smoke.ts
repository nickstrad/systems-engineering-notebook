import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { postgresConnection } from "../server/database.ts";
import { pgvectorIndex } from "../server/rag/index.ts";

const password = randomBytes(20).toString("hex");
const docker = (args: string[], env: NodeJS.ProcessEnv = process.env) =>
  execFileSync("docker", args, { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8", env }).trim();

// Only this fresh container ID is used for startup probes and cleanup.
const image = process.env.LAB_TEST_PGVECTOR_IMAGE ?? "pgvector/pgvector:pg18";
const id = docker(["run", "--rm", "--detach", "--publish", "127.0.0.1::5432",
  "--env", "POSTGRES_PASSWORD", image], { ...process.env, POSTGRES_PASSWORD: password });
assert.match(id, /^[a-f0-9]{64}$/);
try {
  const address = docker(["port", id, "5432"]);
  assert.match(address, /^127\.0\.0\.1:\d+$/);
  for (let attempts = 0; attempts < 40; attempts++) {
    try {
      docker(["exec", id, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"]);
      break;
    } catch {
      if (attempts === 39) throw new Error("Disposable PostgreSQL did not become ready.");
      await setTimeout(500);
    }
  }
  const connection = postgresConnection(`postgres://postgres:${password}@${address}/postgres`);
  try {
    const index = pgvectorIndex(connection.sql, "fixture-space");
    await index.upsert([{ id: "x", vector: [1, 0, 0] }, { id: "y", vector: [0, 1, 0] }]);
    await index.upsert([{ id: "x", vector: [0, 1, 0] }]);
    assert.deepEqual(await index.search([1, 0, 0], 2), [{ id: "x", distance: 0 }, { id: "y", distance: 1 }]);
    const other = pgvectorIndex(connection.sql, "another-space");
    await other.upsert([{ id: "z", vector: [0, 1] }]);
    assert.deepEqual(await other.search([0, 1], 1), [{ id: "z", distance: 0 }]);
    process.stdout.write("Disposable pgvector smoke passed.\n");
  } finally {
    await connection.close();
  }
} finally {
  docker(["stop", id]);
}
