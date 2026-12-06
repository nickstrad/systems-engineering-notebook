import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import { useState, type FormEvent } from "react";
import type { AppRouter } from "../../server/router";
import { useTRPC } from "./api";

type Jobs = inferRouterOutputs<AppRouter>["rag"]["ocr"]["list"];
type Job = Jobs["jobs"][number];

type Published = inferRouterOutputs<AppRouter>["rag"]["ocr"]["approve"];

function useOcrJob(job: Job, onPublished: (result: Published) => void) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = trpc.rag.ocr.list.queryOptions();
  const refresh = () => queryClient.invalidateQueries({ queryKey: options.queryKey });
  const select = useMutation(trpc.rag.ocr.select.mutationOptions());
  const batch = useMutation(trpc.rag.ocr.batch.mutationOptions());
  const approve = useMutation(trpc.rag.ocr.approve.mutationOptions());
  const resume = useMutation(trpc.rag.ocr.resumeApproval.mutationOptions());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [edits, setEdits] = useState<Record<number, string>>({});

  function updateJob(updated: Job) {
    queryClient.setQueryData(options.queryKey, (current) => current ? {
      ...current, jobs: current.jobs.map((entry) => entry.id === updated.id ? updated : entry),
    } : current);
  }

  async function transcribe(range?: { first: number; last: number }) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (range) updateJob(await select.mutateAsync({ id: job.id, ...range }));
      for (;;) {
        const result = await batch.mutateAsync(job.id);
        updateJob(result.job);
        if (result.failed) {
          setError("Some pages couldn’t be transcribed. Retry to keep the completed pages.");
          break;
        }
        if (!result.attempted || result.job.progress.every(({ status }) => status === "ready")) break;
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t transcribe these pages.");
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  async function publish() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = job.approvalPending
        ? await resume.mutateAsync(job.id)
        : await approve.mutateAsync({ id: job.id, pages: job.progress.map(({ page, text }) => ({
          page, text: edits[page] ?? text ?? "",
        })) });
      onPublished(result);
      await queryClient.invalidateQueries({ queryKey: trpc.rag.list.queryKey() });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t publish the transcript.");
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  function submitRange(event: FormEvent<HTMLFormElement>, maxRange: number) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const first = Number(fields.get("first"));
    const last = Number(fields.get("last"));
    if (last < first || last - first + 1 > maxRange) {
      setError(`Choose an inclusive range of 1 to ${maxRange} pages, with the last page at or after the first.`);
      return;
    }
    void transcribe({ first, last });
  }

  return { busy, error, edits, setEdits, transcribe, submitRange, publish };
}

function OcrJobView({ job, enabled, remote, maxRange, state }: {
  job: Job; enabled: boolean; remote: boolean; maxRange: number; state: ReturnType<typeof useOcrJob>;
}) {
  const { busy, error, edits, setEdits, transcribe, submitRange, publish } = state;
  const readyCount = job.progress.filter(({ status }) => status === "ready").length;
  const ready = !!job.progress.length && readyCount === job.progress.length;
  const failedPages = job.progress.filter(({ status }) => status === "failed").map(({ page }) => page);
  const previewPages = Math.min(job.pageCount, 2);
  return <section className="ocr-job" aria-label={`Transcription for ${job.title}`}>
    <h4>{job.title}</h4>
    <p>This PDF has {job.pageCount} {job.pageCount === 1 ? "page" : "pages"} and needs transcription.</p>
    {error && <p role="alert">{error}</p>}
    {job.approvalPending ? <button disabled={busy} onClick={() => void publish()}>Finish saving approved transcript</button>
      : enabled ? <>
        {remote && <p>Cloudflare receives the original PDF to render the pages you select.</p>}
        <p>AI Gateway receives the page images you select. Review the transcription before adding it to chat search.</p>
        <div className="actions">
          <button disabled={busy} onClick={() => void transcribe({ first: 1, last: previewPages })}>
            {previewPages === 1 ? "Transcribe page 1 preview" : "Transcribe pages 1–2 preview"}
          </button>
          {job.first !== null && !ready && <button disabled={busy} onClick={() => void transcribe()}>Resume selected pages</button>}
        </div>
        {job.pageCount > 1 && <form className="form" onSubmit={(event) => submitRange(event, maxRange)}>
          <p>Choose up to {maxRange} physical PDF pages.</p>
          <div className="ocr-range">
            <label>First page<input name="first" type="number" min={1} max={job.pageCount} defaultValue={job.first ?? 1} required disabled={busy} /></label>
            <label>Last page<input name="last" type="number" min={1} max={job.pageCount} defaultValue={job.last ?? Math.min(job.pageCount, maxRange)} required disabled={busy} /></label>
          </div>
          <button disabled={busy}>Transcribe selected pages</button>
        </form>}
        {!!job.progress.length && <p role="status">{readyCount} of {job.progress.length} pages transcribed{busy ? " · Working…" : ""}</p>}
        {!!failedPages.length && <p>Pages to retry: {failedPages.join(", ")}.</p>}
        {readyCount > 0 && <details className="chat-context">
          <summary>Review transcript</summary>
          <p>Completed transcriptions survive a reload. To keep your edits, approve the transcript before leaving this page.</p>
          <div className="form">
            {job.progress.filter(({ status }) => status === "ready").map(({ page, text }) => <label key={page}>
              PDF page {page}<textarea rows={6} maxLength={12000} value={edits[page] ?? text ?? ""} readOnly={busy}
                onChange={(event) => setEdits((current) => ({ ...current, [page]: event.target.value }))} />
            </label>)}
            {ready && <button className="primary" disabled={busy || job.progress.some(({ page, text }) => !(edits[page] ?? text)?.trim())}
              onClick={() => void publish()}>Approve and save transcript</button>}
          </div>
        </details>}
      </> : <p>AI transcription is off on this server. You can run the local OCR script and upload its transcript.</p>}
  </section>;
}

function OcrJobCard({ job, enabled, remote, maxRange, onPublished }: { job: Job; enabled: boolean; remote: boolean; maxRange: number; onPublished: (result: Published) => void }) {
  return <OcrJobView job={job} enabled={enabled} remote={remote} maxRange={maxRange} state={useOcrJob(job, onPublished)} />;
}

export function OcrReadings() {
  const trpc = useTRPC();
  const [published, setPublished] = useState<Published>();
  const ocr = useQuery(trpc.rag.ocr.list.queryOptions(undefined, { refetchInterval: (query) => query.state.data?.jobs.some((job) => job.progress.some(({ status }) => status === "running")) ? 1500 : false }));
  if (ocr.isError) return <p role="alert">Couldn’t load PDF transcriptions. <button onClick={() => void ocr.refetch()}>Try again</button></p>;
  if (!ocr.data || (!ocr.data.jobs.length && !published)) return null;
  const { enabled, remote, maxRange, jobs } = ocr.data;
  return <div className="ocr-readings">
    <h3>PDF transcription</h3>
    {published && (published.status === "ready" ? <p role="status">{published.source.title} is ready to search.</p>
      : published.status === "saved" ? <p role="status">{published.source.title} was saved to the Library.</p>
      : <p role="alert">{published.source.title} was saved, but indexing failed. Select Index reading to retry.</p>)}
    {jobs.map((job) => <OcrJobCard key={job.id} job={job} enabled={enabled} remote={remote} maxRange={maxRange} onPublished={setPublished} />)}
  </div>;
}
