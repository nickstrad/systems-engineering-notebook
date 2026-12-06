import assert from "node:assert/strict";
import test from "node:test";
import { archiveSnapshot, createArchiveLibrary } from "../server/archive-library.ts";
import { sqliteConnection } from "../server/database.ts";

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
