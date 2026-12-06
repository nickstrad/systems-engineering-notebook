import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ArchiveSnapshot } from "../../server/archive-library";
import { Heading, Panel } from "../prototype/ui";
import { SearchableReadings } from "./SearchableReadings";
import { useTRPC } from "./api";

export const localLibraryPath = "/local/library";

type Reading = ArchiveSnapshot["catalogs"]["books"][number];
type Collection = keyof ArchiveSnapshot["catalogs"] | keyof ArchiveSnapshot["queues"] | "all";

const statuses: Record<Reading["status"], string> = {
  reading: "Reading",
  candidate: "Candidate",
  potential: "Potential",
  completed: "Completed",
  deferred: "Deferred",
  archived: "Archived",
};

function ReadingRecord({ entry }: { entry: Reading }) {
  const dates = [
    entry.completedOn && `Completed ${entry.completedOn}`,
    entry.confirmedOn && `Confirmed ${entry.confirmedOn}`,
  ].filter(Boolean);
  return <details>
    <summary>{entry.title}</summary>
    <p>{[statuses[entry.status], entry.author, entry.edition, ...dates].filter(Boolean).join(" · ")}</p>
    {entry.summary && <p>{entry.summary}</p>}
    {entry.reason && <p>{entry.reason}</p>}
    {entry.score !== undefined && <p>Reading fit score {entry.score}/100</p>}
    {entry.source && /^https?:\/\//i.test(entry.source) && <a href={entry.source}>Open original source</a>}
  </details>;
}

function ArchiveView({ snapshot }: { snapshot: ArchiveSnapshot }) {
  const [collection, setCollection] = useState<Collection>("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [document, setDocument] = useState("");
  const entries = Object.values(snapshot.catalogs).flat();
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const candidates = collection === "all" ? entries
    : collection === "long" || collection === "short"
      ? snapshot.queues[collection].map((id) => byId.get(id)!)
      : snapshot.catalogs[collection];
  const needle = search.trim().toLocaleLowerCase();
  const shown = candidates.filter((entry) => (status === "all" || status === entry.status) &&
    [entry.title, entry.author, entry.summary].some((field) => field?.toLocaleLowerCase().includes(needle)));
  const active = entries.filter((entry) => entry.status === "reading");
  const selectedDocument = snapshot.documents.find(({ path }) => path === document);
  return <>
    <Heading title="Library">{entries.length} imported reading records and {snapshot.documents.length} notebook documents.</Heading>
    <SearchableReadings />
    {active.length > 0 && <Panel title="Reading now">
      {active.map((entry) => <ReadingRecord key={entry.id} entry={entry} />)}
    </Panel>}
    <Panel title="Reading catalog">
      <div className="filters">
        <label>Search readings<input value={search} type="search" onChange={(event) => setSearch(event.target.value)} /></label>
        <label>Collection<select value={collection} onChange={(event) => setCollection(event.target.value as Collection)}>
          <option value="all">All readings</option>
          <option value="books">Books</option>
          <option value="blogs">Articles and chapters</option>
          <option value="papers">Papers</option>
          <option value="long">Long queue</option>
          <option value="short">Short queue</option>
          <option value="archive">Removed books</option>
        </select></label>
        <label>Reading status<select value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="all">All statuses</option>
          {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      <p role="status">{shown.length} matching readings</p>
      {shown.map((entry) => <ReadingRecord key={entry.id} entry={entry} />)}
    </Panel>
    <Panel title="Notebook documents">
      <label htmlFor="notebook-document">Document</label>
      <select id="notebook-document" value={document} onChange={(event) => setDocument(event.target.value)}>
        <option value="">Choose a document</option>
        {snapshot.documents.map(({ path }) => <option key={path} value={path}>{path.replace(/^archive\//, "")}</option>)}
      </select>
      {selectedDocument && <pre className="whitespace-pre-wrap wrap-anywhere">{selectedDocument.content}</pre>}
    </Panel>
  </>;
}

export function LocalLibrary() {
  const trpc = useTRPC();
  const archive = useQuery(trpc.library.archive.queryOptions());
  if (archive.isPending) return <Heading title="Loading Library…" />;
  if (archive.isError) return <><Heading title="Couldn’t load the Library" /><button onClick={() => void archive.refetch()}>Try again</button></>;
  if (!archive.data) return <><Heading title="Library" /><SearchableReadings /></>;
  return <ArchiveView snapshot={archive.data} />;
}
