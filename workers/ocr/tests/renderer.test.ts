import { test } from "node:test";
import assert from "node:assert/strict";
import { routeRender } from "../src/gateway.ts";
import { renderPage } from "../src/poppler.ts";
import { maxPdfBytes } from "../src/protocol.ts";

const secret = "synthetic-test-bearer-secret-0123456789";
const jpeg = Uint8Array.of(0xff, 0xd8, 0xff, 0xd9);
const pdfHeader = new TextEncoder().encode("%PDF-1.4");

function request(page = "2", token = secret, body: BodyInit = pdfHeader) {
  const init = { method: "POST", body, duplex: "half", headers: {
    Authorization: `Bearer ${token}`, "Content-Type": "application/pdf",
  } };
  return new Request(`https://worker.example/v1/render?page=${page}`, init);
}

test("validates before accessing the container and strips the bearer token", async () => {
  let calls = 0;
  const forward = async (input: Request) => {
    calls += 1;
    assert.equal(new URL(input.url).searchParams.get("page"), "2");
    assert.equal(input.headers.get("authorization"), null);
    assert.deepEqual(new Uint8Array(await input.arrayBuffer()), pdfHeader);
    return new Response(jpeg, { headers: { "Content-Type": "image/jpeg" } });
  };
  assert.equal((await routeRender(request("2", "incorrect"), secret, forward)).status, 401);
  assert.equal((await routeRender(request("251"), secret, forward)).status, 400);
  assert.equal((await routeRender(request("2", secret, "wrong file"), secret, forward)).status, 422);
  const oversize = new ReadableStream({ start(controller) {
    controller.enqueue(new Uint8Array(maxPdfBytes + 1));
    controller.close();
  } });
  assert.equal((await routeRender(request("2", secret, oversize), secret, forward)).status, 413);
  assert.equal(calls, 0);
  const result = await routeRender(request(), secret, forward);
  assert.equal(result.headers.get("cache-control"), "no-store");
  assert.deepEqual(new Uint8Array(await result.arrayBuffer()), jpeg);
  assert.equal(calls, 1);
  assert.equal((await routeRender(request(), secret, async () => new Response("webpage"))).status, 502);
});

function syntheticPdf() {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Contents 5 0 R >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Contents 6 0 R >>",
    ...["1 0 0 rg 5 5 90 90 re f", "0 0 1 rg 5 5 90 90 re f"].map((content) =>
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`),
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  return Buffer.from(pdf + `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) =>
    `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`);
}

test("Poppler renders physical pages concurrently", async () => {
  const pdf = syntheticPdf();
  const pages = await Promise.all([renderPage(pdf, 1), renderPage(pdf, 2)]);
  assert.ok(pages.every((image) => image[0] === 0xff && image[1] === 0xd8));
  assert.notDeepEqual(pages[0], pages[1]);
  await assert.rejects(renderPage(pdf, 3));
});
