const maxPageImageBytes = 6 * 1024 * 1024;

export function createRemotePageRenderer(origin: string, secret: string, transport: typeof fetch = fetch) {
  return async (bytes: Buffer, page: number) => {
    const url = new URL("/v1/render", origin);
    url.searchParams.set("page", String(page));
    const result = await transport(url, {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(45_000),
      headers: { "Content-Type": "application/pdf", Authorization: `Bearer ${secret}` },
      body: new Uint8Array(bytes),
    });
    if (!result.ok || result.headers.get("content-type") !== "image/jpeg" ||
        Number(result.headers.get("content-length")) > maxPageImageBytes || !result.body) {
      void result.body?.cancel().catch(() => {});
      throw new Error("OCR renderer did not return a page image.");
    }
    const reader = result.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        length += value.length;
        if (length > maxPageImageBytes) {
          void reader.cancel().catch(() => {});
          throw new Error("OCR renderer image exceeded the size limit.");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const image = Buffer.concat(chunks, length);
    if (image[0] !== 0xff || image[1] !== 0xd8) throw new Error("OCR renderer returned an invalid JPEG.");
    return image;
  };
}
