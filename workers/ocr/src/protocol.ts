export const maxPdfBytes = 2 * 1024 * 1024;
export const maxJpegBytes = 6 * 1024 * 1024;
export const port = 8080;
export const renderPath = "/v1/render";

export function response(status: number) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

export async function readPdf(request: Request) {
  const url = new URL(request.url);
  if (url.pathname !== renderPath) return response(404);
  if (request.method !== "POST") return response(405);
  const pageValue = url.searchParams.get("page");
  const page = Number(pageValue);
  if (!pageValue || !/^[1-9]\d{0,2}$/.test(pageValue) || page > 250 ||
      url.searchParams.getAll("page").length !== 1) return response(400);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/pdf") return response(415);
  if (Number(request.headers.get("content-length")) > maxPdfBytes) return response(413);
  if (!request.body) return response(400);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxPdfBytes) {
        void reader.cancel().catch(() => {});
        return response(413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  if (new TextDecoder().decode(bytes.subarray(0, 5)) !== "%PDF-") return response(422);
  return { page, bytes };
}
