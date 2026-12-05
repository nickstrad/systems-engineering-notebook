import { useState, type FormEvent } from "react";
import type { InvestigationCommand } from "../../server/investigation";
import { Panel, readForm } from "../prototype/ui";
import type { ApplyChange, InvestigationItem } from "./Investigation";

type EvidenceRun = InvestigationItem["runs"][number];
type ImportManifest = Extract<InvestigationCommand, { type: "import" }>["manifest"];

const maxManifestBytes = 64 * 1024;

function useManifestForm(apply: ApplyChange) {
  const [error, setError] = useState("");
  async function importRun(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const pasted = String(fields.get("manifest") ?? "").trim();
    const file = fields.get("file");
    const selected = file instanceof File && file.name ? file : null;
    setError("");
    if ((!pasted && !selected) || (pasted && selected)) {
      setError("Paste one manifest or choose one JSON file.");
      return;
    }
    if (selected && (!/\.json$/i.test(selected.name) || selected.size > maxManifestBytes)) {
      setError("Choose a JSON file up to 64 KiB.");
      return;
    }
    try {
      const text = selected ? new TextDecoder("utf-8", { fatal: true }).decode(await selected.arrayBuffer()) : pasted;
      if (new TextEncoder().encode(text).byteLength > maxManifestBytes) {
        setError("A manifest can contain up to 64 KiB of UTF-8 JSON.");
        return;
      }
      const manifest: unknown = JSON.parse(text);
      if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) throw new Error("Expected manifest object");
      apply({ type: "import", manifest: manifest as ImportManifest }, () => form.reset());
    } catch {
      setError("Use a valid UTF-8 JSON object matching the run manifest.");
    }
  }
  return { error, importRun };
}

function RunImport({ item, apply }: { item: InvestigationItem; apply: ApplyChange }) {
  const { error, importRun } = useManifestForm(apply);
  const latestBrief = item.briefs.at(-1);
  const project = item.project;
  return <Panel title="Attach evidence">
    {latestBrief && project ? <>
      <button onClick={() => apply({ type: "sample", briefVersion: latestBrief.version })}>Attach illustrative sample</button>
      <details>
        <summary>Import a run manifest</summary>
        <p>Use the item ID, brief and design versions, and exact project revision for this run.</p>
        <pre className="manifest-example">{JSON.stringify({
          schemaVersion: 1,
          id: "run-001",
          investigationId: item.conversationId,
          briefVersion: latestBrief.version,
          designVersion: latestBrief.designVersion,
          project: { repository: project.repository, commit: project.commit },
          provenance: "reported",
          summary: "Describe what the run observed.",
          scope: "Record the workload, configuration and acceptance criterion used.",
        }, null, 2)}</pre>
        <form className="form" onSubmit={(event) => void importRun(event)}>
          <label>Manifest JSON<textarea name="manifest" maxLength={maxManifestBytes} rows={4} /></label>
          <label>Or upload a JSON manifest<input type="file" name="file" accept=".json,application/json" /></label>
          <button>Import manifest</button>
          {error && <p role="alert">{error}</p>}
        </form>
      </details>
    </> : <p>Save an experiment brief and link a project revision to attach evidence.</p>}
  </Panel>;
}

function RunCard({ run, eligible, apply }: { run: EvidenceRun; eligible: boolean; apply: ApplyChange }) {
  return <article className="gate">
    <h3>{run.id}</h3>
    <p className="status">{run.provenance === "illustrative" ? "Illustrative run · fictional evidence" : "Reported run · manually supplied evidence"}</p>
    <p>Brief v{run.briefVersion} · Design v{run.designVersion}</p>
    <p className="mono">{run.project.repository} @ {run.project.commit}</p>
    <p className="reading-text">{run.summary}</p>
    <p className="reading-text">{run.scope}</p>
    {eligible ? <details>
      <summary>Review gate for this run</summary>
      <form className="form" onSubmit={(event) => {
        const form = event.currentTarget;
        const value = readForm(event);
        const verdict = value("verdict");
        if (verdict === "pass" || verdict === "fail" || verdict === "inconclusive") {
          apply({ type: "review", runId: run.id, verdict, note: value("note") }, () => form.reset());
        }
      }}>
        <label>Gate verdict<select name="verdict" required defaultValue="">
          <option value="">Select a verdict</option>
          <option value="pass">Pass</option><option value="fail">Fail</option><option value="inconclusive">Inconclusive</option>
        </select></label>
        <label>Review notes<textarea name="note" required maxLength={4000} rows={2} /></label>
        <button>Save gate review</button>
      </form>
    </details> : <p>Gate review requires the current brief, design and exact linked project revision.</p>}
  </article>;
}

export function EvidencePanel({ item, apply }: { item: InvestigationItem; apply: ApplyChange }) {
  const project = item.project;
  const currentDesign = item.designs[item.designs.length - 1];
  const reviewIsStale = (review: InvestigationItem["reviews"][number]) =>
    review.briefVersion !== item.briefs.at(-1)?.version ||
    review.designVersion !== currentDesign.version || review.projectRevision !== project?.revision;
  const latestReview = item.reviews.at(-1);
  const latestRun = item.runs.find(({ id }) => id === latestReview?.runId);
  const latestProvenance = latestRun?.provenance === "illustrative" ? "illustrative evidence" : "reported evidence";
  return <>
    <Panel title="Link project revision">
      <form className="form" key={project?.revision} onSubmit={(event) => {
        const value = readForm(event);
        apply({ type: "project", project: { repository: value("repository"), commit: value("commit") } });
      }}>
        <label>Repository URL<input name="repository" type="url" required maxLength={250} defaultValue={project?.repository} /></label>
        <label>Commit SHA<input name="commit" required pattern="[0-9a-fA-F]{40}" defaultValue={project?.commit}
          title="Enter the full 40-character commit SHA" /></label>
        <button>Link project revision</button>
      </form>
      {project && <p className="mono">Linked · {project.repository} @ {project.commit}</p>}
    </Panel>
    <RunImport item={item} apply={apply} />
    {item.runs.length > 0 && <Panel title="Attached runs">
      {item.runs.map((run) => <RunCard key={run.id} run={run}
        eligible={run.briefVersion === item.briefs.at(-1)?.version && run.designVersion === currentDesign.version &&
          run.project.repository === project?.repository && run.project.commit === project.commit}
        apply={apply} />)}
    </Panel>}
    <Panel title="Evidence gate">
      <p role="status" className="status">{!latestReview ? "Not reviewed"
        : reviewIsStale(latestReview) ? `Stale gate review · ${latestProvenance} · brief, design or project revision changed`
          : `Current gate verdict · ${latestReview.verdict} · ${latestProvenance}`}</p>
      {item.reviews.map((review, index) => {
        const run = item.runs.find(({ id }) => id === review.runId);
        return <article className="gate" key={index}>
          <h3>{reviewIsStale(review) ? "Stale review" : "Review"} · {review.verdict} · {run?.provenance === "illustrative" ? "Illustrative evidence" : "Reported evidence"}</h3>
          <p>{review.runId} · Brief v{review.briefVersion} · Design v{review.designVersion}</p>
          <p className="reading-text">{review.note}</p>
        </article>;
      })}
    </Panel>
  </>;
}
