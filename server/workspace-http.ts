import { workspaceTestMode } from "./config.ts";
import { maxSourceRequest } from "./rag/input.ts";

const loopback = /^(127\.0\.0\.1|localhost)(:\d+)?$/i;
const noStore = { "Cache-Control": "no-store" };

export function workspaceResponse(status: number) {
  return new Response(null, { status, headers: noStore });
}

export function workspaceOrigin(request: Request) {
  const host = request.headers.get("host");
  const config = workspaceTestMode() ? undefined : process.env.LAB_PUBLIC_ORIGIN;
  const input = config || (process.env.VERCEL !== "1" && host && loopback.test(host) ? `http://${host}` : null);
  if (!input) return null;
  let allowed: URL;
  try { allowed = new URL(input); } catch { return null; }
  if ((config && allowed.protocol !== "https:") || host?.toLowerCase() !== allowed.host) return null;
  const origin = request.headers.get("origin");
  return !origin || origin === allowed.origin ? allowed.origin : null;
}

export async function boundedWorkspaceRequest(request: Request) {
  if (!request.body) return request;
  if (Number(request.headers.get("content-length")) > maxSourceRequest) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > maxSourceRequest) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return new Request(request.url, {
    method: request.method,
    headers: request.headers,
    signal: request.signal,
    body: Buffer.concat(chunks, length),
  });
}
