import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect } from "effect";
import fc from "fast-check";
import { parseServerConfig } from "../server/config.ts";
import { sqliteConnection } from "../server/database.ts";
import { localByteBlobs } from "../server/readings.ts";
import { paragraphChunker, textBlocks, tokenCount } from "../server/rag/chunk.ts";
import { isPublicAddress, publicArticleUrl, readSource } from "../server/rag/input.ts";
import { fixtureRag, turbopufferIndex } from "../server/rag/index.ts";
import { createRagLibrary } from "../server/rag/library.ts";

test("paragraph chunking is stable, scoped to physical pages, and token bounded", () => {
  fc.assert(fc.property(fc.array(fc.string({ minLength: 1, maxLength: 320 }), { minLength: 1, maxLength: 14 }), (paragraphs) => {
    const input = paragraphs.flatMap((text, index) => textBlocks(text, index + 1));
    const chunks = paragraphChunker("sample", input);
    assert.deepEqual(chunks, paragraphChunker("sample", input));
    assert.equal(new Set(chunks.map(({ id }) => id)).size, chunks.length);
    for (const chunk of chunks) {
      assert.ok(chunk.page && paragraphs[chunk.page - 1].includes(chunk.text));
      assert.ok(tokenCount(chunk.text) <= 400);
    }
  }), { numRuns: 30 });
  const chunks = paragraphChunker("sample", textBlocks("# Fencing\n\n" + "𐐷日本語 fences. ".repeat(700), 3));
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every(({ text, heading, page }) => tokenCount(text) <= 400 && heading === "Fencing" && page === 3 && Buffer.from(text).toString() === text));
});

test("rejects local or non-HTTPS article targets and non-public DNS results", () => {
  for (const url of ["https://127.0.0.1/", "https://[::1]/", "https://localhost/", "http://example.com", "https://person:pass@example.com", "https://example.com:444"]) {
    assert.throws(() => publicArticleUrl(url));
  }
  assert.equal(publicArticleUrl("https://example.com/read#somewhere").href, "https://example.com/read");
  for (const address of ["127.0.0.1", "169.254.169.254", "192.168.1.2", "100.64.0.1", "0.0.0.0", "::1", "::ffff:10.0.0.1", "fc00::1", "fe80::1", "2002::1"]) {
    assert.equal(isPublicAddress(address), false);
  }
  assert.equal(isPublicAddress("1.1.1.1"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
});

test("article extraction keeps the source URL and useful text", async () => {
  const text = "Fencing tokens prevent an older leaseholder from overwriting a newer decision. ".repeat(12);
  const bytes = Buffer.from(`<!doctype html><html><body><nav>Menus</nav><article><h2>Fencing</h2><p>${text}</p></article></body></html>`);
  const source = await readSource({ kind: "url", title: "A public article", url: "https://example.com/read" }, async (url) =>
    ({ bytes, type: "text/html", url }));
  assert.equal(source.url, "https://example.com/read");
  assert.match(source.blocks.map(({ text }) => text).join(" "), /Fencing tokens/);
  assert.ok(source.blocks.every(({ text }) => !text.includes("Menus")));
});

function fakePdf(pages: string[], fontSize = 12) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${4 + index * 2} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (const [index, text] of pages.entries()) {
    const stream = text ? `BT /F1 ${fontSize} Tf 50 150 Td (${text}) Tj ET` : "";
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  }
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  return Buffer.from(pdf + `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${offsets.map((offset) =>
    `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`).toString("base64");
}

test("PDF extraction handles text pages and reports OCR for an image-only equivalent", async () => {
  const input = { kind: "file" as const, title: "Sample PDF", filename: "sample.pdf" };
  const pdf = await readSource({ ...input, data: fakePdf(["Fencing on page one", "", "Backpressure on page three"]) });
  assert.deepEqual(pdf.blocks.map(({ text, page }) => [text, page]), [
    ["Fencing on page one", 1], ["Backpressure on page three", 3],
  ]);
  await assert.rejects(readSource({ ...input, data: fakePdf([""]) }), /OCR/);
  await assert.rejects(readSource({ ...input, data: fakePdf(["a".repeat(300_001), "b".repeat(300_001)], 0.0001) }), /too much text/);
});

test("indexes only after acknowledging a complete write and reuses saved vectors on retry or backend switch", async (t) => {
  const db = sqliteConnection(":memory:");
  t.after(() => db.close());
  const { embedder, index } = fixtureRag();
  const blobs = localByteBlobs(undefined);
  let embedCalls = 0;
  const embed = { ...embedder, embed: (texts: string[]) => { embedCalls++; return embedder.embed(texts); } };
  let fail = true;
  const library = await createRagLibrary(db.sql, blobs, embed, {
    ...index, async upsert(rows) {
      await index.upsert(rows);
      if (fail) throw new Error("Dropped write acknowledgment");
    },
  });
  const text = "Fencing tokens protect the shared resource";
  const input = { kind: "text", title: "Fencing tokens", text } as const;
  const first = await library.add(input);
  assert.equal(first.status, "index-failed");
  assert.equal(embedCalls, 1);
  assert.deepEqual(await Effect.runPromise(library.retrieve(text)), []);
  fail = false;
  const second = await library.reindex(first.source.id);
  assert.equal(second.status, "ready");
  assert.equal(embedCalls, 1);
  assert.equal((await library.add(input)).status, "ready");
  assert.equal((await library.list()).sources.length, 1);
  const [hit] = await Effect.runPromise(library.retrieve(text));
  assert.ok(hit);
  assert.equal((await library.passage(hit.id.slice("library:".length))).text, text);

  const other = await createRagLibrary(db.sql, blobs, embed, { ...index, name: "turbopuffer", key: "other" });
  assert.deepEqual(await Effect.runPromise(other.retrieve(text)), []);
  assert.equal((await other.reindex(first.source.id)).status, "ready");
  assert.equal(embedCalls, 2);
});

test("uses only opaque IDs and vectors in turbopuffer requests", async () => {
  const history: { url: string; request?: RequestInit }[] = [];
  const id = "1".repeat(64);
  const index = turbopufferIndex("gcp-us-central1", "test", "fixture", async (url, request) => {
    history.push({ url: String(url), request });
    return Response.json({ rows: [{ id, $dist: 0.15 }] });
  });
  const vector = [0.2, 0.9];
  await index.upsert([{ id, vector }]);
  assert.deepEqual(await index.search(vector, 4), [{ id, distance: 0.15 }]);
  assert.ok(history[0].url.endsWith("/v2/namespaces/test"));
  assert.ok(history[1].url.endsWith("/v2/namespaces/test/query"));
  assert.deepEqual(JSON.parse(String(history[0].request?.body)), { upsert_rows: [{ id, vector }], distance_metric: "cosine_distance" });
  assert.deepEqual(JSON.parse(String(history[1].request?.body)), { rank_by: ["vector", "ANN", vector], top_k: 4 });
  assert.equal(history[1].request?.redirect, "error");
});

test("configured live retrieval requires keys and test mode isolates them", () => {
  assert.throws(() => parseServerConfig({ LAB_RAG_BACKEND: "turbopuffer", AI_API: "fixture" }, "development", "."), /TURBOPUFFER_API_KEY/);
  assert.throws(() => parseServerConfig({ LAB_RAG_BACKEND: "pgvector", AI_API: "fixture" }, "development", "."), /LAB_DATABASE=postgres/);
  assert.equal(parseServerConfig({ LAB_RAG_BACKEND: "turbopuffer", AI_API: "fixture" }, "test", ".").rag.backend, "off");
});
