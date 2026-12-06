import { createServer } from "node:http";
import { Readable } from "node:stream";
import { renderPage } from "./poppler.ts";
import { port, readPdf, response } from "./protocol.ts";

const maxConcurrent = 3;
let active = 0;

async function handle(request: Request) {
  if (request.method === "GET" && new URL(request.url).pathname === "/health") return response(204);
  if (active >= maxConcurrent) return response(429);
  active++;
  try {
    const parsed = await readPdf(request);
    if (parsed instanceof Response) return parsed;
    const image = await renderPage(parsed.bytes, parsed.page);
    return new Response(image, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" } });
  } catch {
    return response(422);
  } finally {
    active--;
  }
}

createServer(async (request, output) => {
  try {
    const method = request.method ?? "GET";
    const headers = new Headers();
    for (const header of ["content-type", "content-length"]) {
      const value = request.headers[header];
      if (typeof value === "string") headers.set(header, value);
    }
    const payload = method === "GET" || method === "HEAD" ? undefined : Readable.toWeb(request);
    const init = { method, headers, body: payload, duplex: "half" as const };
    const result = await handle(new Request(new URL(request.url ?? "/", "http://container"), init as RequestInit));
    output.writeHead(result.status, Object.fromEntries(result.headers));
    output.end(result.body ? Buffer.from(await result.arrayBuffer()) : undefined);
  } catch {
    if (!output.headersSent) output.writeHead(400, { "Cache-Control": "no-store" });
    output.end();
  }
}).listen(port, "0.0.0.0");
