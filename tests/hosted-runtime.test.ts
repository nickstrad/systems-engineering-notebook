import assert from "node:assert/strict";
import { test } from "node:test";
import { parseServerConfig } from "../server/config.ts";
import { createRemotePageRenderer } from "../server/rag/remote-ocr.ts";
import { workspaceOrigin } from "../server/workspace-http.ts";

test("the hosted origin is exact and ignores forwarded host headers", (t) => {
  const previous = process.env.LAB_PUBLIC_ORIGIN;
  process.env.LAB_PUBLIC_ORIGIN = "https://workspace.example";
  t.after(() => {
    if (previous === undefined) delete process.env.LAB_PUBLIC_ORIGIN;
    else process.env.LAB_PUBLIC_ORIGIN = previous;
  });
  const request = (host: string, origin: string) => new Request("http://127.0.0.1/api/auth/get-session", {
    headers: { Host: host, Origin: origin, "X-Forwarded-Host": "workspace.example" },
  });
  assert.equal(workspaceOrigin(request("workspace.example", "https://workspace.example")), "https://workspace.example");
  assert.equal(workspaceOrigin(request("foreign.example", "https://workspace.example")), null);
  assert.equal(workspaceOrigin(request("workspace.example", "https://foreign.example")), null);
  assert.throws(() => parseServerConfig({ LAB_PUBLIC_ORIGIN: "https://workspace.example/path" }, "production", "."));
});

test("remote OCR sends only PDF bytes to the configured renderer and rejects invalid images", async () => {
  const pdf = Buffer.from("%PDF-1.4");
  const secret = "unit-test-secret";
  const render = createRemotePageRenderer("https://worker.example", secret, async (url, request) => {
    assert.equal(String(url), "https://worker.example/v1/render?page=9");
    assert.equal(request?.redirect, "error");
    assert.equal(new Headers(request?.headers).get("authorization"), `Bearer ${secret}`);
    assert.deepEqual(Buffer.from(request?.body as Uint8Array), pdf);
    return new Response(Uint8Array.of(0xff, 0xd8, 0xff, 0xd9), { headers: { "Content-Type": "image/jpeg" } });
  });
  assert.deepEqual(await render(pdf, 9), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
  const invalid = createRemotePageRenderer("https://worker.example", secret, async () =>
    new Response("not an image", { headers: { "Content-Type": "image/jpeg" } }));
  await assert.rejects(invalid(pdf, 9), /invalid JPEG/);
});


test("remote OCR reads the same secret name as the Cloudflare renderer", () => {
  const secret = "fixture-only-renderer-secret-0123456789";
  const env = {
    LAB_OCR_MODE: "remote",
    LAB_OCR_RENDERER_ORIGIN: "https://worker.example",
    AI_GATEWAY_API_KEY: "fixture-key",
  };
  assert.throws(() => parseServerConfig(env, "production", "."), /OCR_RENDER_SECRET/);
  const config = parseServerConfig({ ...env, OCR_RENDER_SECRET: secret }, "production", ".");
  assert.equal(config.ocr.rendererSecret, secret);
});
