import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { archiveSnapshot } from "./archive-library.ts";

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

function documentPaths(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return documentPaths(path);
    return entry.isFile() && /\.(md|json)$/.test(entry.name) ? [path] : [];
  });
}

export function readArchiveSnapshot(root: string) {
  const paths = [
    "archive/AGENTS.md", "archive/README.md", "archive/potential.md", "archive/reading/README.md",
    ...["design", "engineering", "notes", "projects", "templates"]
      .flatMap((dir) => documentPaths(join(root, `archive/${dir}`)))
      .map((path) => relative(root, path)),
  ].sort();
  return archiveSnapshot.parse({
    // The upstream notebook revision preserved under archive/.
    sourceRevision: "8898bdcb5d97844d3e2450c441f0c5332d75fe2b",
    catalogs: {
      books: readJson(join(root, "archive/reading/books.json")),
      blogs: readJson(join(root, "archive/reading/blogs.json")),
      papers: readJson(join(root, "archive/reading/papers.json")),
      archive: readJson(join(root, "archive/reading/archive.json")),
    },
    queues: readJson(join(root, "archive/reading/queues.json")),
    documents: paths.map((path) => ({
      path,
      content: readFileSync(join(root, path), "utf8"),
    })),
  });
}
