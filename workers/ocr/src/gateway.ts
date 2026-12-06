import { createHash, timingSafeEqual } from "node:crypto";
import { readPdf, renderPath, response } from "./protocol.ts";

function validToken(header: string | null, secret: string | undefined) {
  if (!secret || secret.length < 32 || !header?.startsWith("Bearer ") || header.length > 1024) return false;
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(header.slice(7)), hash(secret));
}

export async function routeRender(request: Request, secret: string | undefined, forward: (request: Request) => Promise<Response>) {
  if (new URL(request.url).pathname !== renderPath) return response(404);
  if (request.method !== "POST") return response(405);
  if (!validToken(request.headers.get("authorization"), secret)) return response(401);
  const parsed = await readPdf(request).catch(() => response(400));
  if (parsed instanceof Response) return parsed;
  try {
    const rendered = await forward(new Request(new URL(`${renderPath}?page=${parsed.page}`, "http://container"), {
      method: "POST", headers: { "Content-Type": "application/pdf" }, body: parsed.bytes,
    }));
    if (rendered.status !== 200 || rendered.headers.get("content-type") !== "image/jpeg" || !rendered.body) {
      void rendered.body?.cancel().catch(() => {});
      return response(rendered.status === 429 || rendered.status === 503 || rendered.status === 422 ? rendered.status : 502);
    }
    return new Response(rendered.body, { headers: {
      "Content-Type": "image/jpeg", "Cache-Control": "no-store",
    } });
  } catch {
    return response(503);
  }
}
