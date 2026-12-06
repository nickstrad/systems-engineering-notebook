import assert from "node:assert/strict";
import test from "node:test";
import { archiveSnapshot, createArchiveLibrary } from "../server/archive-library.ts";
import { sqliteConnection } from "../server/database.ts";
import { readArchiveSnapshot } from "../server/archive-snapshot.ts";
import { archiveSources } from "../server/rag/archive-import.ts";
import { fixtureRag } from "../server/rag/index.ts";
import { createRagLibrary } from "../server/rag/library.ts";

const snapshot = archiveSnapshot.parse({
  sourceRevision: "a".repeat(40),
  catalogs: {
    books: [{ id: "b1", title: "First book", kind: "book", status: "completed", completedOn: "2026-12-01", ratings: [4, 3] }],
    blogs: [{ id: "s1", title: "First short read", kind: "blog", status: "candidate" }],
    papers: [{ id: "p1", title: "Second short read", kind: "paper", status: "candidate" }],
    archive: [],
  },
  queues: { long: [], short: ["p1", "s1"] },
  documents: [{ path: "archive/notes/example.md", content: "# Note\n" }],
});

test("the complete archived notebook enters the shared RAG Library and replays without duplicates", async () => {
  const connection = sqliteConnection(":memory:");
  const existingArchive = readArchiveSnapshot(process.cwd());
  const inputs = archiveSources(existingArchive);
  const { embedder, index } = fixtureRag();
  try {
    const library = await createRagLibrary(connection.sql, {
      put: async () => true,
      read: async () => { throw new Error("The import should not read original blobs."); },
    }, embedder, index);
    const count = Object.values(existingArchive.catalogs).flat().length + existingArchive.documents.length + 1;
    assert.equal(inputs.length, count);
    for (const input of inputs) assert.equal((await library.add(input)).status, "ready");
    const before = (await library.list()).sources;
    assert.equal(before.length, count);
    assert.ok(before.every(({ indexed }) => indexed));
    for (const input of inputs) assert.equal((await library.add(input)).status, "ready");
    assert.deepEqual((await library.list()).sources, before);
  } finally {
    await connection.close();
  }
});

test("archive seed preserves metadata and queue order across exact replays", async () => {
  const connection = sqliteConnection(":memory:");
  try {
    const library = await createArchiveLibrary(connection.sql);
    assert.equal(await library.read(), null);
    assert.equal(await library.seed(snapshot), true);
    assert.equal(await library.seed(snapshot), false);
    await assert.rejects(library.seed({ ...snapshot, queues: { long: [], short: ["s1", "p1"] } }), /already exists/);
    assert.deepEqual(await library.read(), snapshot);
  } finally {
    await connection.close();
  }
});
