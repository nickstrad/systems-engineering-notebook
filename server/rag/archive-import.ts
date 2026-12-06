import { basename } from "node:path";
import type { ArchiveSnapshot } from "../archive-library.ts";
import { sourceInput, type SourceInput } from "./input.ts";

function textFile(title: string, filename: string, text: string): SourceInput {
  return sourceInput.parse({ kind: "file", title, filename, data: Buffer.from(text).toString("base64") });
}

export function archiveSources(snapshot: ArchiveSnapshot): SourceInput[] {
  const readings = Object.values(snapshot.catalogs).flat();
  const titles = new Map(readings.map(({ id, title }) => [id, title]));
  const catalog = readings.map(({ id, title, kind, status, source, author, edition, summary, reason, completedOn, confirmedOn, score }) =>
    textFile(title.slice(0, 200), `catalog-${id}.md`, [
      `# ${title}`,
      `Notebook catalog record · ${kind} · ${status}`,
      author && `Author: ${author}`, edition && `Edition: ${edition}`,
      source && `Original source: ${source}`, completedOn && `Completed: ${completedOn}`,
      confirmedOn && `Confirmed: ${confirmedOn}`, score !== undefined && `Reading fit: ${score}/100`,
      summary, reason,
    ].filter(Boolean).join("\n\n")));
  const documents = snapshot.documents.map(({ path, content }) => textFile(
    `Notebook · ${path.replace(/^archive\//, "")}`,
    /\.md$/i.test(path) ? basename(path) : `${basename(path)}.txt`,
    `Notebook path: ${path}\n\n${content}`,
  ));
  const queue = textFile("Notebook reading queues", "reading-queues.md", Object.entries(snapshot.queues)
    .map(([name, ids]) => `## ${name} reading queue\n\n${ids.map((id, i) => `${i + 1}. ${titles.get(id)}`).join("\n")}`)
    .join("\n\n"));
  return [...catalog, ...documents, queue];
}
