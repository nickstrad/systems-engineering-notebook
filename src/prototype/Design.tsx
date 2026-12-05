import { useState } from "react";
import type { ViewProps } from "./Study";
import { FencingTimeline } from "./fencing";
import { Action, Heading, Panel, readForm } from "./ui";

export function Design({ session, change }: ViewProps) {
  const [workers, setWorkers] = useState(4);
  const [newerWrite, setNewerWrite] = useState(true);
  const version = session.revisions.length;
  const accepted = session.revisions[version - 1];
  return <>
    <Panel title={`Accepted design · v${version}`}>
      <p>{accepted}</p>
      <div className="topology" aria-label="Coordinator grants tokens to workers. Workers write to the destination.">
        <span>Coordinator</span><span aria-hidden="true">→</span><span>Workers</span><span aria-hidden="true">→</span><span>Destination</span>
      </div>
      <label><span>Workers · <output>{workers}</output></span>
        <input type="range" min={1} max={16} value={workers} onChange={(event) => setWorkers(Number(event.target.value))} />
      </label>
      <p>Illustrative: {workers * 250} writes/s at 250 writes/s per worker, before retries.</p>
      <Action to="/items/proposal">Review a revision</Action>
    </Panel>
    <Panel title="Explore the write order">
      <label>What happens before A’s delayed write?<select
        value={newerWrite ? "accepted" : "granted"} onChange={(event) => setNewerWrite(event.target.value === "accepted")}>
        <option value="accepted">Destination accepts B’s write</option>
        <option value="granted">Coordinator grants B a token</option>
      </select></label>
      <FencingTimeline newerWrite={newerWrite} />
      <p role="status">{newerWrite
        ? "Fenced destination rejects A: it recorded token 2."
        : "Fenced destination can accept A: its highest accepted token is still 1."}</p>
      <a href="#/items/properties">Inspect the safety property</a>
    </Panel>
    <Panel title="Version history">
      {session.revisions.map((revision, index) => <details key={index}>
        <summary>v{index + 1} {index + 1 === version ? "· current" : "· superseded"}</summary>
        <p>{revision}</p>
      </details>)}
    </Panel>
  </>;
}

export function Proposal({ session, change }: ViewProps) {
  const version = session.revisions.length;
  const accepted = session.revisions[version - 1];
  const proposal = session.proposal;
  const stale = proposal && proposal.base !== version;
  const unchanged = proposal?.text === accepted;
  const suggestedText = version === 1 ? `${accepted} Record the rejected token in the write audit log.` : accepted;
  return <>
    <Heading title="Review design revision">Accepted versions remain visible in the item’s design history.</Heading>
    <div className="compare">
      <Panel title={`Accepted · v${version}`}><p>{accepted}</p></Panel>
      <Panel title={proposal ? `Pending · based on v${proposal.base}` : "Draft a proposal"}>
        <form key={proposal?.base ?? version} className="form" onSubmit={(event) => {
          const read = readForm(event);
          if (read("text")) change({ proposal: { base: Number(read("base")), text: read("text") }, proposalStatus: "Proposal saved for review." });
        }}>
          <label>Base revision<select name="base" defaultValue={proposal?.base ?? version}>
            {session.revisions.map((_, index) => <option key={index} value={index + 1}>v{index + 1}</option>)}
          </select></label>
          <label>Proposed text<textarea rows={5} name="text" required defaultValue={proposal?.text ?? suggestedText} /></label>
          <button>Save proposal</button>
        </form>
      </Panel>
    </div>
    {proposal && <div className="panel">
      {stale && <p role="alert">The proposal is based on a superseded revision. Compare with v{version}, edit the proposal, and save it against the current base.</p>}
      {unchanged && !stale && <p>The saved proposal matches the accepted text. Edit it to create a new revision.</p>}
      <div className="actions">
        <button className="primary" disabled={Boolean(stale) || unchanged} onClick={() => change((current) => {
          const pending = current.proposal;
          return pending && pending.base === current.revisions.length && pending.text !== current.revisions.at(-1)
            ? { revisions: [...current.revisions, pending.text], proposal: null, proposalStatus: "Revision accepted." }
            : {};
        })}>Accept saved revision</button>
        <button onClick={() => change({ proposal: null, proposalStatus: "Proposal rejected." })}>Reject proposal</button>
      </div>
    </div>}
    <p role="status">{session.proposalStatus}</p>
    <a href="#/items/design">Back to design and history</a>
  </>;
}

export function Properties({ session }: ViewProps) {
  const version = session.revisions.length;
  const evidence = session.evidence;
  return <Panel title={`P1 · Stale writes excluded · v${version}`}>
    <p>After the destination accepts a newer token, it rejects writes carrying older tokens.</p>
    <dl>
      <dt>Assumption</dt><dd>The destination checks and applies the token in the same atomic operation.</dd>
      <dt>Oracle</dt><dd>Scan the destination write history in application order. A violation is an accepted token lower than a token the destination previously accepted.</dd>
      <dt>Evidence</dt><dd>{evidence
        ? (evidence.revision !== version ? `Stale · linked to v${evidence.revision}` : evidence.reviewed ? "Reviewed illustrative run" : "Awaiting review")
        : "Unassessed"}</dd>
    </dl>
    <Action to={evidence ? "/lab/run" : "/lab/brief"}>{evidence ? "Inspect linked run" : "Plan experiment"}</Action>
  </Panel>;
}
