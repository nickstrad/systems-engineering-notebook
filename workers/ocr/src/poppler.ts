import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { maxJpegBytes } from "./protocol.ts";

const exec = promisify(execFile);

export async function renderPage(pdf: Uint8Array, page: number) {
  const directory = await mkdtemp(join(tmpdir(), "ocr-page-"));
  try {
    const file = join(directory, "original.pdf");
    await writeFile(file, pdf, { mode: 0o600, flag: "wx" });
    const { stdout } = await exec("pdftoppm", [
      "-f", String(page), "-l", String(page), "-scale-to", "2400", "-singlefile", "-jpeg", file,
    ], { encoding: "buffer", timeout: 30_000, maxBuffer: maxJpegBytes });
    if (stdout[0] !== 0xff || stdout[1] !== 0xd8) throw new Error("Poppler returned no JPEG");
    return new Uint8Array(stdout);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}
