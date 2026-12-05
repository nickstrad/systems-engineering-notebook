import { useState } from "react";
import { delayedWrite, FencingTimeline } from "./fencing";
import { initialBrief, type Gate, type Verdict } from "./session";
import type { ViewProps } from "./Study";
import { Action, download, go, Heading, Panel, readForm } from "./ui";

const briefFields = [
  ["hypothesis", "Hypothesis"], ["baseline", "Baseline"], ["variant", "Variant"],
  ["workload", "Workload and faults"], ["oracle", "Independent oracle"], ["acceptance", "Acceptance criterion"],
] as const;

const gates: { id: Gate; label: string; scope: string }[] = [
  { id: "staleWrites", label: "Reject stale writes", scope: "Destination rejects earlier tokens after a newer token is accepted." },
  { id: "recovery", label: "Resume after restart", scope: "A restarted destination retains the highest accepted token." },
  { id: "soak", label: "Sustain load", scope: "Run the specified workload for six hours and review tail latency and resource bounds." },
];

const fixtureRun = {
  id: "fencing-demo-01",
  repository: "https://example.com/lab/fencing-poc",
  commit: "a49085233739a6c530e42d24e94ecd41daf77810",
  seed: 812,
  baselineAccepted: 1,
  variantAccepted: 0,
};

export function LabIndex({ session }: ViewProps) {
  return <>
    <Heading title="Lab">Prepare handoffs and review evidence against the current design.</Heading>
    <div className="cards">
      <Panel title="Fencing experiment">
        <p>{session.evidence?.reviewed ? "Illustrative run reviewed" : session.brief ? "Brief ready to export" : "Plan a fault history and its independent oracle."}</p>
        <Action to="/lab/brief">Open experiment brief</Action>
      </Panel>
      <Panel title="Evidence">
        <p>{session.evidence ? `Run ${fixtureRun.id} · linked to v${session.evidence.revision}` : "Attach a sample manifest to a design revision."}</p>
        <Action to={session.evidence ? "/lab/run" : "/lab/import"}>{session.evidence ? "Open run" : "Review evidence import"}</Action>
      </Panel>
      <Panel title="Project and acceptance">
        <p>{session.project ? session.project.repository : "Link an implementation revision to review its acceptance gates."}</p>
        <Action to="/items/build">Open Build</Action>
      </Panel>
    </div>
  </>;
}

export function BriefEditor({ session, change }: ViewProps) {
  const brief = session.brief?.fields ?? initialBrief;
  const revision = session.revisions.length;
  const saved = session.brief;
  return <>
    <Heading title="Experiment brief">Fencing stale workers · Design v{revision} · Property P1</Heading>
    <form className="panel form" onSubmit={(event) => {
      const read = readForm(event);
      const next = { hypothesis: read("hypothesis"), baseline: read("baseline"), variant: read("variant"),
        workload: read("workload"), oracle: read("oracle"), acceptance: read("acceptance") };
      if (Object.values(next).every(Boolean)) change({ brief: { fields: next, revision } });
    }}>
      {briefFields.map(([field, label]) => <label key={field}>{label}<textarea name={field} defaultValue={brief[field]} rows={2} required /></label>)}
      <div className="actions"><button className="primary">Save brief</button>
        {saved && <button type="button" onClick={() => download(`fencing-brief-v${saved.revision}.json`, {
          provenance: "illustrative prototype", specificationRevision: saved.revision, property: "P1", brief: saved.fields,
          replay: "Use sample schedule seed 812 and release token 1’s delayed write after the destination accepts token 2.",
        })}>Export saved brief</button>}
      </div>
      <p role="status">{saved ? `Saved brief for design v${saved.revision} available for handoff.` : "Save the draft before exporting."}</p>
    </form>
    <div className="actions"><Action to="/lab/import">Review evidence import</Action><a href="#/items/experiments">Back to item experiments</a></div>
  </>;
}

export function EvidenceImport({ session, change }: ViewProps) {
  const revision = session.revisions.length;
  const [target, setTarget] = useState(revision);
  const mismatch = target !== revision;
  return <>
    <Heading title="Review evidence import">Sample manifest · {fixtureRun.id}</Heading>
    <Panel title="Match the evidence">
      <dl>
        <dt>Provenance</dt><dd>Illustrative fixture</dd>
        <dt>Fixture hypothesis</dt><dd>{delayedWrite.fixtureHypothesis}</dd>
        <dt>Claim</dt><dd>Property P1 · current design v{revision}</dd>
        <dt>Fixture commit</dt><dd className="mono">{fixtureRun.commit}</dd>
        <dt>Schedule seed</dt><dd>{fixtureRun.seed}</dd>
      </dl>
      <label>Manifest specification revision<select value={target} onChange={(event) => setTarget(Number(event.target.value))}>
        <option value={revision}>v{revision} · current</option>
        <option value={revision + 1}>v{revision + 1} · unresolved example</option>
      </select></label>
      {mismatch && <p role="alert">The manifest refers to a revision that does not exist in this item.</p>}
      {session.evidence && <p role="status">This example run is already attached.</p>}
      <div className="actions">
        <button className="primary" disabled={mismatch || Boolean(session.evidence)} onClick={() => {
          change({ evidence: { revision: target, reviewed: false } });
          go("/lab/run");
        }}>Attach illustrative run</button>
        {session.evidence && <a href="#/lab/run">Open existing run</a>}
        <a href="#/lab">Back to Lab</a>
      </div>
    </Panel>
  </>;
}

export function Run({ session, change }: ViewProps) {
  const evidence = session.evidence;
  if (!evidence) return <><Heading title="No evidence attached" /><Action to="/lab/import">Review evidence import</Action></>;
  return <>
    <Heading title={fixtureRun.id}>Illustrative comparison · Property P1 v{evidence.revision} · seed {fixtureRun.seed}</Heading>
    <Panel title="Prediction and sample outcome">
      <dl>
        <dt>Fixture hypothesis</dt><dd>{delayedWrite.fixtureHypothesis}</dd>
        <dt>Fixture criterion</dt><dd>{initialBrief.acceptance}</dd>
        <dt>Baseline</dt><dd>{fixtureRun.baselineAccepted} stale write accepted.</dd>
        <dt>Fenced variant</dt><dd>{fixtureRun.variantAccepted} stale writes accepted.</dd>
        <dt>What the fixture shows</dt><dd>One stale acceptance contradicts the worker-side hypothesis under this schedule. The fenced variant rejects A’s write in this case.</dd>
        <dt>Untested</dt><dd>Grant without an accepted write, restart recovery, other event orders, and sustained load.</dd>
        <dt>Fixture commit</dt><dd className="mono">{fixtureRun.commit}</dd>
        <dt>Replay order</dt><dd><FencingTimeline newerWrite /></dd>
      </dl>
      {session.brief && briefFields.some(([field]) => session.brief?.fields[field] !== initialBrief[field]) && <div className="message">
        <strong>Your saved brief · separate from the fixture</strong>
        <p>{session.brief.fields.hypothesis}</p>
      </div>}
      <label>Your interpretation (optional)<textarea value={evidence.interpretation ?? ""} rows={3}
        placeholder="What does this sequence falsify? Which case would you check next?"
        onChange={(event) => change({ evidence: { ...evidence, interpretation: event.target.value } })} /></label>
      {evidence.revision !== session.revisions.length && <p role="status">Stale for the current design. This run remains attached to v{evidence.revision}.</p>}
      <div className="actions">
        <button className="primary" disabled={evidence.reviewed} onClick={() => change({ evidence: { ...evidence, reviewed: true } })}>Mark evidence reviewed</button>
        <a href="#/items/properties">Back to property</a><a href="#/items/build">Back to build gates</a>
      </div>
      <p role="status">{evidence.reviewed ? "Reviewed · fixture hypothesis contradicted." : "Awaiting review"}</p>
    </Panel>
  </>;
}

export function ProjectLink({ session, change }: ViewProps) {
  return <>
    <Heading title="Review project handoff">Link a fixture repository and an exact commit to inspect the build path.</Heading>
    <form className="panel form" onSubmit={(event) => {
      const read = readForm(event);
      const repository = read("repository");
      const commit = read("commit");
      if (!repository || !commit) return;
      const project = { repository, commit };
      change((current) => ({
        project,
        ...(current.project?.commit === commit && current.project.repository === repository ? {} : { gates: {} }),
      }));
      go("/items/build");
    }}>
      <label>Repository URL<input name="repository" type="url" required defaultValue={session.project?.repository ?? fixtureRun.repository} /></label>
      <label>Commit SHA<input name="commit" pattern="[0-9a-fA-F]{40}" required defaultValue={session.project?.commit ?? fixtureRun.commit} /></label>
      <div className="actions"><button className="primary">Link implementation</button><a href="#/items/build">Cancel</a></div>
    </form>
  </>;
}

export function Build({ session, change }: ViewProps) {
  const version = session.revisions.length;
  return <>
    <Panel title="Implementation">
      {session.project ? <>
        <p className="mono">{session.project.repository}</p><p className="mono">Commit {session.project.commit}</p>
        <div className="actions"><a href="#/lab/project">Edit project link</a>
          <button onClick={() => download(`implementation-v${version}.json`, {
            provenance: "illustrative prototype", designRevision: version, design: session.revisions[version - 1],
            project: session.project, gates,
          })}>Export implementation package</button>
        </div>
      </> : <><p>Review the handoff to attach an implementation revision.</p><Action to="/lab/project">Review project handoff</Action></>}
    </Panel>
    {session.project && <Panel title="Acceptance gates">
      {gates.map((gate) => {
        const record = session.gates[gate.id];
        const canReview = gate.id === "staleWrites" && session.evidence?.reviewed &&
          session.evidence.revision === version && session.project?.repository === fixtureRun.repository &&
          session.project.commit === fixtureRun.commit;
        return <div className="gate" key={gate.id}>
          <h3>{gate.label}</h3><p>{gate.scope}</p>
          <p><strong>{record ? (record.revision === version ? record.verdict : `${record.verdict} · stale`) : "Unassessed"}</strong></p>
          {gate.id === "staleWrites" && (session.evidence ? <a href="#/lab/run">Inspect example run</a> : <a href="#/lab/import">Attach evidence</a>)}
          {canReview && <label>Review gate verdict
            <select value={record?.revision === version ? record.verdict : ""} onChange={(event) => {
              const verdict = event.target.value as Verdict;
              if (verdict) change((current) => ({ gates: { ...current.gates, [gate.id]: { verdict, revision: version } } }));
            }}>
              <option value="" disabled>Choose verdict</option><option>Pass</option><option>Fail</option><option>Inconclusive</option>
            </select>
          </label>}
        </div>;
      })}
    </Panel>}
    <Panel title="Operational limits"><p>The fixture covers one protected key and one delayed-write schedule. Restart recovery and sustained load still need evidence.</p></Panel>
  </>;
}
