import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { isIP } from "node:net";
import { Readability } from "@mozilla/readability";
import ipaddr from "ipaddr.js";
import { parseHTML } from "linkedom";
import { getDocumentProxy } from "unpdf";
import { z } from "zod";
import { textBlocks, type ReadingBlock } from "./chunk.ts";

export const maxSourceBytes = 2 * 1024 * 1024;
export const maxSourceRequest = Math.ceil(maxSourceBytes / 3) * 4 + 8192;
const maxExtractedChars = 600_000;
const base = { title: z.string().trim().min(1).max(200) };
export const sourceInput = z.discriminatedUnion("kind", [
  z.object({ ...base, kind: z.literal("text"), text: z.string().trim().min(1).max(100_000) }),
  z.object({ ...base, kind: z.literal("file"), filename: z.string().min(1).max(255),
    data: z.base64().min(1).max(Math.ceil(maxSourceBytes / 3) * 4) }),
  z.object({ ...base, kind: z.literal("url"), url: z.url({ protocol: /^https$/ }).max(2048) }),
]);
export type SourceInput = z.infer<typeof sourceInput>;

export function publicArticleUrl(value: string, base?: URL) {
  const url = new URL(value, base);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !host.includes(".") || isIP(host) || host.endsWith(".")) {
    throw new Error("Enter a public HTTPS article URL.");
  }
  url.hash = "";
  return url;
}

export function isPublicAddress(address: string) {
  const ip = ipaddr.parse(address);
  return ip.range() === "unicast" && (ip.kind() === "ipv4" || (ip.toByteArray()[0] & 0xe0) === 0x20);
}

async function fetchArticle(value: string) {
  let url = publicArticleUrl(value);
  const signal = AbortSignal.timeout(10_000);
  for (let hop = 0; hop <= 4; hop++) {
    signal.throwIfAborted();
    const addresses = await lookup(url.hostname, { all: true });
    if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
      throw new Error("The article must resolve to a public address.");
    }
    const [target] = addresses;
    // Connect to the address already checked above. Keep HTTPS verification on the original hostname.
    const response = await new Promise<import("node:http").IncomingMessage>((resolve, reject) => {
      request(url, {
        signal, agent: false, family: target.family,
        lookup: (_host, _options, callback) => callback(null, target.address, target.family),
        headers: { Accept: "text/html, text/plain, application/pdf", "Accept-Encoding": "identity" },
      }, resolve).once("error", reject).end();
    });
    const status = response.statusCode ?? 0;
    if ([301, 302, 303, 307, 308].includes(status) && response.headers.location) {
      response.destroy();
      url = publicArticleUrl(response.headers.location, url);
      continue;
    }
    const type = response.headers["content-type"]?.split(";")[0].trim().toLowerCase();
    if (status !== 200 || !type || !["text/html", "text/plain", "application/pdf"].includes(type) ||
        Number(response.headers["content-length"]) > maxSourceBytes ||
        (response.headers["content-encoding"] && response.headers["content-encoding"] !== "identity")) {
      response.destroy();
      throw new Error("Couldn’t download a supported article under 2 MiB. Paste the text or upload a file.");
    }
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of response) {
      total += chunk.length;
      if (total > maxSourceBytes) throw new Error("The article is larger than 2 MiB.");
      chunks.push(chunk);
    }
    return { bytes: Buffer.concat(chunks), type, url: url.href };
  }
  throw new Error("The article redirected too many times.");
}

export class ScannedPdf extends Error {
  readonly code = "LAB_SCAN_NEEDS_OCR";
  readonly bytes: Buffer;
  readonly url: string | null;
  readonly pages: number;

  constructor(bytes: Buffer, url: string | null, pages: number) {
    super("This PDF has no selectable text and needs OCR.");
    this.bytes = bytes;
    this.url = url;
    this.pages = pages;
  }
}

export function isScannedPdf(error: unknown): error is ScannedPdf {
  return typeof error === "object" && error !== null && "code" in error &&
    error.code === "LAB_SCAN_NEEDS_OCR" && "bytes" in error && Buffer.isBuffer(error.bytes);
}

export async function readSource(input: SourceInput, download = fetchArticle) {
  const original = input.kind === "url" ? await download(input.url)
    : input.kind === "text" ? { bytes: Buffer.from(input.text), type: "text/plain", url: null }
    : { bytes: Buffer.from(input.data, "base64"), type: /\.pdf$/i.test(input.filename) ? "application/pdf" : "text/plain", url: null };
  const { bytes, type, url } = original;
  if (!bytes.length || bytes.length > maxSourceBytes) throw new Error("Choose a file under 2 MiB.");
  if (input.kind === "file" && !/\.(pdf|txt|md|markdown)$/i.test(input.filename)) {
    throw new Error("Choose a PDF, plain text, or Markdown file.");
  }
  if (type === "application/pdf") {
    if (bytes.subarray(0, 5).toString() !== "%PDF-") throw new Error("The file does not have a valid PDF header.");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    try {
      if (pdf.numPages > 250) throw new Error("Split PDFs longer than 250 pages before importing.");
      const blocks: ReadingBlock[] = [];
      let characters = 0;
      for (let number = 1; number <= pdf.numPages; number++) {
        const page = await pdf.getPage(number);
        const reader = page.streamTextContent().getReader();
        const fragments: string[] = [];
        try {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            for (const item of value.items) {
              if (!("str" in item)) continue;
              const fragment = item.str + (item.hasEOL ? "\n" : "");
              characters += fragment.length;
              if (characters > maxExtractedChars) throw new Error("The PDF has too much text for one import.");
              if (fragment) fragments.push(fragment);
            }
          }
          for (const block of textBlocks(fragments.join(""), number)) blocks.push(block);
        } finally {
          reader.releaseLock();
          page.cleanup();
        }
      }
      if (!blocks.length) throw new ScannedPdf(bytes, url, pdf.numPages);
      return { bytes, type, url, blocks };
    } finally {
      await pdf.loadingTask.destroy();
    }
  }
  let text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (type === "text/html") {
    const { document } = parseHTML(text);
    const article = new Readability(document).parse();
    if (!article?.textContent) throw new Error("No article text was found. Paste its text instead.");
    const extracted = parseHTML(article.content ?? "").document;
    const paragraphs = Array.from(extracted.querySelectorAll("h1,h2,h3,h4,h5,h6,p,pre,li"))
      .filter((element) => !element.querySelector("p,pre,li"))
      .map((element) => /^H[1-6]$/.test(element.tagName) ? `## ${element.textContent}` : element.textContent);
    text = paragraphs.length ? paragraphs.join("\n\n") : article.textContent;
  }
  if (text.includes("\0") || text.length > maxExtractedChars || !text.trim()) {
    throw new Error("Choose a smaller UTF-8 document with readable text.");
  }
  return { bytes, type, url, blocks: textBlocks(text) };
}
