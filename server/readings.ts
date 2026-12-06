import { Buffer } from "node:buffer";
import { randomUUID } from "node:crypto";
import { link, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const maxReadingBytes = 64 * 1024;

export interface ReadingBlobs {
  put(id: string, text: string): Promise<boolean>;
  read(id: string): Promise<string>;
}

export interface ByteBlobs {
  put(id: string, bytes: Buffer, contentType: string): Promise<boolean>;
  read(id: string): Promise<Buffer>;
}

export function textReadingBlobs(blobs: ByteBlobs): ReadingBlobs {
  return {
    put: (id, text) => blobs.put(id, Buffer.from(text, "utf8"), "text/plain; charset=utf-8"),
    read: async (id) => (await blobs.read(id)).toString("utf8"),
  };
}

export function localByteBlobs(root: string | undefined): ByteBlobs {
  if (!root) {
    const memory = new Map<string, Buffer>();
    return {
      async put(id, bytes) {
        const existing = memory.get(id);
        if (existing !== undefined) return existing.equals(bytes);
        memory.set(id, Buffer.from(bytes));
        return true;
      },
      async read(id) {
        const text = memory.get(id);
        if (text === undefined) throw new Error("Reading blob is missing");
        return text;
      },
    };
  }
  const path = (id: string) => join(root, `${id}.lab-reading`);
  return {
    async put(id, bytes) {
      await mkdir(root, { recursive: true, mode: 0o700 });
      const temporary = path(randomUUID());
      try {
        await writeFile(temporary, bytes, { flag: "wx", mode: 0o600 });
        try {
          // A hard link publishes the complete file without replacing an existing blob.
          await link(temporary, path(id));
          return true;
        } catch (error) {
          if (!(error instanceof Error) || !("code" in error) || error.code !== "EEXIST") throw error;
          return (await readFile(path(id))).equals(bytes);
        }
      } finally {
        await rm(temporary, { force: true });
      }
    },
    read: (id) => readFile(path(id)),
  };
}

export function localReadingBlobs(root: string | undefined): ReadingBlobs {
  return textReadingBlobs(localByteBlobs(root));
}

export type Passage = { id: string; start: number; end: number; text: string };

export function readingPassages(id: string, text: string): Passage[] {
  const passages: Passage[] = [];
  for (let start = 0; start < text.length;) {
    const limit = Math.min(start + 800, text.length);
    const breakPoint = limit < text.length ? text.lastIndexOf(" ", limit) : -1;
    let end = breakPoint > start + 400 ? breakPoint + 1 : limit;
    // Keep a UTF-16 surrogate pair together at a hard split.
    if (/[\uDC00-\uDFFF]/.test(text.charAt(end))) end -= 1;
    if (text.slice(start, end).trim()) {
      passages.push({ id: `${id}:${start}`, start, end, text: text.slice(start, end) });
    }
    start = end;
  }
  return passages;
}

export function rankPassages(passages: Passage[], question: string) {
  const terms = new Set(question.toLowerCase().match(/[a-z0-9]{3,}/g));
  return passages.map((passage) => {
    const words = new Set(passage.text.toLowerCase().match(/[a-z0-9]{3,}/g));
    const score = [...terms].filter((term) => words.has(term)).length;
    return { passage, score };
  }).sort((a, b) => b.score - a.score).slice(0, 3).map(({ passage }) => passage);
}
