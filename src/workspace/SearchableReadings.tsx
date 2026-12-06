import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import { useState, type FormEvent } from "react";
import type { AppRouter } from "../../server/router";
import { OcrReadings } from "./OcrReadings";
import { Panel } from "../prototype/ui";
import { useTRPC } from "./api";

const maxFileBytes = 2 * 1024 * 1024;
type SourceKind = "text" | "file" | "url";
type IndexResult = inferRouterOutputs<AppRouter>["rag"]["reindex"];
const backendLabels = { turbopuffer: "turbopuffer", pgvector: "pgvector", fixture: "Test index" };

function useSearchableReadings() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = trpc.rag.list.queryOptions();
  const library = useQuery(options);
  const refresh = () => Promise.all([
    queryClient.invalidateQueries({ queryKey: options.queryKey }),
    queryClient.invalidateQueries({ queryKey: trpc.rag.ocr.list.queryKey() }),
  ]);
  const add = useMutation(trpc.rag.add.mutationOptions({ onSuccess: refresh }));
  const reindex = useMutation(trpc.rag.reindex.mutationOptions({ onSuccess: refresh }));
  const [kind, setKind] = useState<SourceKind>("file");
  const [error, setError] = useState("");
  const [readingFile, setReadingFile] = useState(false);
  const busy = readingFile || add.isPending || reindex.isPending;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const form = event.currentTarget;
    const values = new FormData(form);
    const title = String(values.get("title") ?? "").trim();
    try {
      switch (kind) {
        case "file": {
          const file = values.get("file");
          if (!(file instanceof File) || !file.size || file.size > maxFileBytes) {
            setError("Choose a PDF, text, or Markdown file up to 2 MiB.");
            return;
          }
          setReadingFile(true);
          const bytes = new Uint8Array(await file.arrayBuffer());
          const blocks: string[] = [];
          for (let offset = 0; offset < bytes.length; offset += 8192) {
            blocks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)));
          }
          await add.mutateAsync({ kind, title, filename: file.name, data: btoa(blocks.join("")) });
          break;
        }
        case "url":
          await add.mutateAsync({ kind, title, url: String(values.get("url") ?? "") });
          break;
        case "text":
          await add.mutateAsync({ kind, title, text: String(values.get("text") ?? "") });
          break;
      }
      form.reset();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t save the reading.");
    } finally {
      setReadingFile(false);
    }
  }

  return { library, kind, setKind, error, busy, submit, add, reindex };
}

function IndexStatus({ result }: { result?: IndexResult }) {
  if (!result) return null;
  if (result.status === "ready") return <p role="status">{result.source.title} is ready to search.</p>;
  if (result.status === "saved") return <p role="status">{result.source.title} was saved to the Library.</p>;
  return <p role="alert">{result.source.title} was saved. {
    result.status === "embedding-failed" ? "The embedding request failed." : "The indexing request failed."
  } Select Index reading to retry.</p>;
}

function SearchableReadingsView({ library, kind, setKind, error, busy, submit, add, reindex }: ReturnType<typeof useSearchableReadings>) {
  const primary = library.data?.primary;
  return <Panel title="Searchable readings">
    {library.isPending && <p role="status">Loading searchable readings…</p>}
    {library.isError && <p role="alert">Couldn’t load searchable readings. <button onClick={() => void library.refetch()}>Try again</button></p>}
    {library.data && <>
      <p>{primary ? `Chats can retrieve excerpts from these readings using ${backendLabels[primary]}.`
        : "You can save readings now and index them once a search backend is configured."}</p>
      <details className="chat-context">
        <summary>Add a searchable reading</summary>
        <form className="form" onSubmit={(event) => void submit(event)}>
          <label>Import from<select value={kind} disabled={busy} onChange={(event) => setKind(event.target.value as SourceKind)}>
            <option value="file">PDF or text file</option>
            <option value="text">Pasted text or transcript</option>
            <option value="url">Public article URL</option>
          </select></label>
          <label>Source title<input name="title" required maxLength={200} readOnly={busy} /></label>
          {kind === "file" && <>
            <label>Reading file<input name="file" type="file" accept=".pdf,.txt,.md,.markdown" disabled={busy} required /></label>
            <p>Up to 2 MiB. You can transcribe image-only PDFs after upload.</p>
          </>}
          {kind === "text" && <label>Reading text<textarea name="text" required rows={6} maxLength={100000} readOnly={busy} /></label>}
          {kind === "url" && <label>Article URL<input name="url" type="url" placeholder="https://" required maxLength={2048} readOnly={busy} /></label>}
          <button className="primary" disabled={busy}>{busy ? "Saving…" : primary ? "Save and index" : "Save source"}</button>
          {error && <p role="alert">{error}</p>}
        </form>
      </details>
      {add.data?.status === "needs-ocr" && <p role="status">Scanned PDF saved. Open its transcription below.</p>}
      {add.data && add.data.status !== "needs-ocr" && add.data.source.id !== reindex.data?.source.id &&
        <IndexStatus result={add.data} />}
      <IndexStatus result={reindex.data} />
      <OcrReadings />
      {reindex.isError && <p role="alert">Couldn’t index the reading. Try again.</p>}
      {library.data.sources.length > 0 && <ul className="event-list">{library.data.sources.map((source) => {
        const ready = source.indexed;
        return <li key={source.id}>
          <strong>{source.title}</strong>
          <p>{source.chunkCount} passages · {ready ? "Searchable" : "Saved"}</p>
          {source.url && <p><a href={source.url}>Open original article</a></p>}
          {!!primary && !ready && <button disabled={busy} onClick={() => reindex.mutate(source.id)}>Index reading</button>}
        </li>;
      })}</ul>}
    </>}
  </Panel>;
}

export function SearchableReadings() {
  return <SearchableReadingsView {...useSearchableReadings()} />;
}
