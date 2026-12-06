import { createHash } from "node:crypto";
import { getEncoding } from "js-tiktoken";

export type ReadingBlock = { text: string; page?: number; heading?: string };
export type Chunk = ReadingBlock & { id: string };
export type Chunker = (sourceId: string, blocks: ReadingBlock[]) => Chunk[];

export const chunkerVersion = "paragraphs-cl100k-v1";
const tokens = getEncoding("cl100k_base");
export const tokenCount = (text: string) => tokens.encode(text, [], []).length;
export const digest = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");

export function textBlocks(text: string, page?: number): ReadingBlock[] {
  let heading: string | undefined;
  return text.replace(/\r\n?/g, "\n").split(/\n\s*\n|(?=^#{1,6} )/m).flatMap((section) => {
    const cleaned = section.trim();
    const header = /^#{1,6} ([^\n]+)(?:\n([\s\S]*))?$/.exec(cleaned);
    if (header) heading = header[1].slice(0, 200);
    const content = header ? header[2]?.trim() : cleaned;
    return content ? [{ text: content, page, heading }] : [];
  });
}

function splitBlock(block: ReadingBlock): ReadingBlock[] {
  const characters = Array.from(block.text);
  const result: ReadingBlock[] = [];
  for (let start = 0; start < characters.length;) {
    let end = Math.min(start + 1800, characters.length);
    let text = characters.slice(start, end).join("");
    while (tokenCount(text) > 400) {
      end = start + Math.floor((end - start) * 0.8);
      text = characters.slice(start, end).join("");
    }
    const boundary = text.search(/\s+\S*$/u);
    if (end < characters.length && boundary > text.length * 0.8) {
      text = text.slice(0, boundary);
      end = start + Array.from(text).length;
    }
    if (text.trim()) result.push({ ...block, text: text.trim() });
    if (end === characters.length) break;
    let overlap = Math.min(160, Math.floor((end - start) / 4));
    while (tokenCount(characters.slice(end - overlap, end).join("")) > 48) overlap = Math.floor(overlap / 2);
    start = end - overlap;
  }
  return result;
}

export const paragraphChunker: Chunker = (sourceId, blocks) => {
  const packed: ReadingBlock[] = [];
  for (const block of blocks.flatMap(splitBlock)) {
    const previous = packed.at(-1);
    const combined = previous && `${previous.text}\n\n${block.text}`;
    if (previous && combined && previous.page === block.page && previous.heading === block.heading && tokenCount(combined) <= 400) {
      previous.text = combined;
    } else {
      packed.push(block);
    }
  }
  return packed.map((block, index) => ({
    ...block, id: digest(JSON.stringify([chunkerVersion, sourceId, index, block])),
  }));
};
