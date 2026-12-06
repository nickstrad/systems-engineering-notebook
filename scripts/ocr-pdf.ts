import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { execFile } from "node:child_process";
import { pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { z } from "zod";
import { loadServerEnvironment } from "../server/config.ts";

import {
  defaultOcrModel, gatewayTranscriber, ocrPageResult, ocrPrompt, renderPdfPage, transcribePages,
  type PageResult, type PageTranscriber,
} from "../server/rag/ocr-engine.ts";

const exec = promisify(execFile);
const options = z.object({
  concurrency: z.coerce.number().int().min(1).max(8).default(3),
  "max-pixels": z.coerce.number().int().min(1000).max(3500).default(2400),
  model: z.string().regex(/^[a-z0-9.-]+\/[\w.-]+$/).default(defaultOcrModel),
});

export function pageRange(value: string, total: number) {
  if (value === "all") return Array.from({ length: total }, (_, i) => i + 1);
  const parts = /^(\d+)(?:-(\d+))?$/.exec(value);
  if (!parts) throw new Error("Use --pages 1, --pages 1-5, or --pages all.");
  const start = Number(parts[1]);
  const end = Number(parts[2] ?? parts[1]);
  if (start < 1 || end > total || start > end) throw new Error(`Choose a range from 1 to ${total}.`);
  return Array.from({ length: end - start + 1 }, (_, i) => start + i);
}

async function cached(page: number, file: string): Promise<PageResult | undefined> {
  try {
    const parsed = ocrPageResult.parse(JSON.parse(await readFile(file, "utf8")));
    if (parsed.page !== page) throw new Error("OCR checkpoint page does not match.");
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean" }, pages: { type: "string" }, concurrency: { type: "string" },
      model: { type: "string" }, "max-pixels": { type: "string" }, fixture: { type: "boolean" },
    },
  });
  if (values.help || positionals.length !== 1) {
    process.stderr.write("Usage: npm run ocr:pdf -- <file.pdf> [--pages 1-3|all] [--concurrency 3] [--model provider/id] [--max-pixels 2400] [--fixture]\n");
    process.exitCode = values.help ? 0 : 1;
    return;
  }
  const settings = options.parse(values);
  const filename = resolve(positionals[0]);
  const env = loadServerEnvironment("development", process.cwd());
  const key = env.AI_GATEWAY_API_KEY?.trim() || env.AI_API?.trim();
  if (!values.fixture && !key) throw new Error("Set AI_GATEWAY_API_KEY or AI_API in .env.local.");
  const { stdout: info } = await exec("pdfinfo", [filename], {
    env: { ...process.env, LC_ALL: "C" }, timeout: 15_000,
  });
  const total = z.coerce.number().int().min(1).max(20_000).parse(/^Pages:\s+(\d+)/m.exec(info)?.[1]);
  const pages = pageRange(values.pages ?? "1", total);
  const hash = createHash("sha256").update(JSON.stringify([settings.model, settings["max-pixels"], ocrPrompt, !!values.fixture]));
  for await (const bytes of createReadStream(filename)) hash.update(bytes);
  const checkpoint = resolve(".data", "ocr", hash.digest("hex"));
  await mkdir(checkpoint, { recursive: true, mode: 0o700 });
  const transcribe: PageTranscriber = values.fixture
    ? async (image, page) => ({ text: `Fixture transcription of page ${page} (${image.byteLength} image bytes).` })
    : gatewayTranscriber(key!, settings.model);

  const attempts = await transcribePages(pages, settings.concurrency, async (page) => {
    const output = join(checkpoint, `${page}.json`);
    const prior = await cached(page, output);
    if (prior) {
      process.stderr.write(`Page ${page} reused from checkpoint.\n`);
      return prior;
    }
    const image = await renderPdfPage(filename, page, settings["max-pixels"]);
    const result = ocrPageResult.parse({ page, ...await transcribe(image, page) });
    const temporary = `${output}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, JSON.stringify(result), { flag: "wx", mode: 0o600 });
      await rename(temporary, output);
    } finally {
      await rm(temporary, { force: true });
    }
    process.stderr.write(`Page ${page} done${result.inputTokens === undefined ? "" : ` (${result.inputTokens} input, ${result.outputTokens ?? "?"} output tokens)`}.\n`);
    return result;
  });

  const failed = attempts.filter((attempt) => "error" in attempt);
  if (failed.length) {
    for (const { page, error } of failed) {
      const detail = error instanceof Error
        ? typeof (error as { statusCode?: unknown }).statusCode === "number"
          ? `HTTP ${(error as { statusCode?: number }).statusCode}`
          : error.name
        : "unknown error";
      process.stderr.write(`Page ${page} failed (${detail}).\n`);
    }
    throw new Error("Re-run the same command to retry failed pages. Completed pages are stored locally.");
  }
  for (const attempt of attempts) {
    if ("result" in attempt) process.stdout.write(`## PDF page ${attempt.page}\n\n${attempt.result.text}\n\n`);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    process.stderr.write(`OCR failed. ${error instanceof Error ? error.message : "Unknown error."}\n`);
    process.exitCode = 1;
  });
}
