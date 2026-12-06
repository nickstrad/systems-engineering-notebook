import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import type { InvestigationCommand, ItemInput } from "../../server/investigation";
import { Action, download, go, Heading, Panel, readForm } from "../prototype/ui";
import { useTRPC } from "./api";
import { EvidencePanel } from "./InvestigationEvidence";

const tabs = [
  ["design", "Design"], ["experiment", "Experiment brief"], ["evidence", "Project and evidence"], ["synthesis", "Synthesis"],
] as const;

export function investigationLink(path: string, tab = "design") {
  return `${path}?item=${tab}`;
}

function useInvestigation(conversationId: string, path: string) {
  const trpc = useTRPC();
  const client = useQueryClient();
  const get = trpc.investigations.get.queryOptions({ conversationId });
  const current = useQuery(get);
  const create = useMutation(trpc.investigations.create.mutationOptions({
    onSuccess(saved) {
      client.setQueryData(get.queryKey, saved);
      void client.invalidateQueries(trpc.investigations.list.queryFilter());
      go(investigationLink(path));
    },
    onError: () => client.invalidateQueries({ queryKey: get.queryKey }),
  }));
  const apply = useMutation(trpc.investigations.transition.mutationOptions({
    onSuccess(saved) {
      client.setQueryData(get.queryKey, saved);
      void client.invalidateQueries(trpc.investigations.list.queryFilter());
    },
    onError: () => client.invalidateQueries({ queryKey: get.queryKey }),
  }));
  const exporting = useMutation({
    mutationFn: async (version: number) => {
      const saved = await client.fetchQuery(trpc.investigations.exportBrief.queryOptions({ conversationId, version }));
      download(`experiment-${conversationId}-brief-v${version}.json`, saved);
    },
  });
  return { current, create, apply, exporting };
}

type InvestigationController = ReturnType<typeof useInvestigation>;
type SavedInvestigation = NonNullable<InvestigationController["current"]["data"]>;
export type InvestigationItem = SavedInvestigation["item"];
export type ApplyChange = (command: InvestigationCommand, onSuccess?: () => void, expectedRevision?: number) => void;

function useEditorBasis(revision: number, designVersion: number) {
  const [basis, setBasis] = useState<{ revision: number; designVersion: number }>();
  const current = { revision, designVersion };
  return {
    ...basis ?? current,
    stale: basis !== undefined && basis.revision !== revision,
    track: () => setBasis((previous) => previous ?? current),
    rebase: () => setBasis(current),
    clear: () => setBasis(undefined),
  };
}

function DraftConflict({ rebase }: { rebase: () => void }) {
  return <div className="actions">
    <p role="alert">The item changed while you were editing. Review the current version before continuing.</p>
    <button type="button" onClick={rebase}>Use current version for this draft</button>
  </div>;
}

function CreateItem({ title, create }: { title: string; create: (input: ItemInput) => void }) {
  return <form className="panel form" onSubmit={(event) => {
    const value = readForm(event);
    create({ title: value("title"), objective: value("objective"), scope: value("scope"), initialDesign: value("initialDesign") });
  }}>
    <label>Item title<input name="title" defaultValue={title} required maxLength={120} /></label>
    <label>Objective<textarea name="objective" required maxLength={4000} rows={2} /></label>
    <label>Scope<textarea name="scope" required maxLength={4000} rows={2} /></label>
    <label>Initial design<textarea name="initialDesign" required maxLength={4000} rows={3} /></label>
    <button className="primary">Save engineering item</button>
  </form>;
}

function DesignPanel({ item, apply, revision }: { item: InvestigationItem; apply: ApplyChange; revision: number }) {
  const current = item.designs[item.designs.length - 1];
  const basis = useEditorBasis(revision, current.version);
  const [base, setBase] = useState<number>();
  return <>
    <Panel title={`Accepted design · v${current.version}`}>
      <p className="reading-text">{current.text}</p>
      {item.designs.length > 1 && <details>
        <summary>Accepted design history</summary>
        {item.designs.slice(0, -1).map((design) => <div className="gate" key={design.version}>
          <h3>Design v{design.version}</h3><p className="reading-text">{design.text}</p>
        </div>)}
      </details>}
    </Panel>
    <Panel title="Propose a design revision">
      <form className="form" onChange={basis.track} onSubmit={(event) => {
        const form = event.currentTarget;
        const value = readForm(event);
        if (basis.stale) return;
        apply({ type: "propose", base: base ?? basis.designVersion, text: value("design") }, () => {
          form.reset();
          setBase(undefined);
          basis.clear();
        }, basis.revision);
      }}>
        <label>Base design<select name="base" value={base ?? basis.designVersion}
          onChange={(event) => setBase(Number(event.target.value))}>
          {item.designs.map(({ version }) => <option value={version} key={version}>Design v{version}</option>)}
        </select></label>
        <label>Proposed design<textarea name="design" required maxLength={4000} rows={3} /></label>
        {basis.stale && <DraftConflict rebase={() => { setBase(undefined); basis.rebase(); }} />}
        <button disabled={basis.stale}>Save proposal</button>
      </form>
    </Panel>
    {item.proposals.length > 0 && <Panel title="Design proposals">
      {item.proposals.map((proposal) => {
        const stale = proposal.status === "pending" && proposal.base !== current.version;
        return <article className="gate" key={proposal.id}>
          <h3>Proposal {proposal.id} · based on v{proposal.base}</h3>
          <p className="reading-text">{proposal.text}</p>
          <p className="status">{stale ? `Stale base · current design is v${current.version}` : proposal.status}</p>
          {proposal.status === "pending" && <div className="actions">
            <button disabled={stale} onClick={() => apply({ type: "decide", proposalId: proposal.id, decision: "accept" })}>Accept revision</button>
            <button onClick={() => apply({ type: "decide", proposalId: proposal.id, decision: "reject" })}>Reject proposal</button>
          </div>}
        </article>;
      })}
    </Panel>}
  </>;
}

const briefFields = [
  ["hypothesis", "Hypothesis"], ["workload", "Workload and fault model"], ["comparison", "Baseline and variant"],
  ["oracle", "Independent oracle"], ["criteria", "Acceptance criteria"], ["replay", "Replay instructions"],
] as const;

function ExperimentPanel({ item, apply, revision, exporting }: {
  item: InvestigationItem; apply: ApplyChange; revision: number; exporting: InvestigationController["exporting"];
}) {
  const current = item.designs[item.designs.length - 1];
  const latest = item.briefs.at(-1);
  const basis = useEditorBasis(revision, current.version);
  return <>
    <Panel title={`Experiment brief · design v${current.version}`}>
      <form className="form" onChange={basis.track} onSubmit={(event) => {
        const value = readForm(event);
        if (basis.stale) return;
        apply({
          type: "brief", designVersion: basis.designVersion,
          fields: {
            hypothesis: value("hypothesis"), workload: value("workload"), comparison: value("comparison"),
            oracle: value("oracle"), criteria: value("criteria"), replay: value("replay"),
          },
        }, basis.clear, basis.revision);
      }}>
        {briefFields.map(([field, label]) => <label key={field}>{label}
          <textarea name={field} defaultValue={latest?.[field]} required rows={2} maxLength={4000} />
        </label>)}
        {basis.stale && <DraftConflict rebase={basis.rebase} />}
        <button className="primary" disabled={basis.stale}>Save experiment brief</button>
      </form>
    </Panel>
    {item.briefs.length > 0 && <Panel title="Saved experiment briefs">
      {item.briefs.map((brief) => <article className="gate" key={brief.version}>
        <h3>Brief v{brief.version} · design v{brief.designVersion}</h3>
        <details><summary>Read this version</summary><dl>
          {briefFields.map(([field, label]) => <div key={field}><dt>{label}</dt><dd className="reading-text">{brief[field]}</dd></div>)}
        </dl></details>
        <div><button disabled={exporting.isPending} onClick={() => exporting.mutate(brief.version)}>Export brief v{brief.version}</button></div>
      </article>)}
      {exporting.isError && <p role="alert">Couldn’t export the saved brief. Try again.</p>}
    </Panel>}
  </>;
}

function SynthesisPanel({ item, apply, revision }: { item: InvestigationItem; apply: ApplyChange; revision: number }) {
  const latest = item.syntheses.at(-1);
  const basis = useEditorBasis(revision, item.designs[item.designs.length - 1].version);
  return <>
    <Panel title="Synthesis">
      <form className="form" onChange={basis.track} onSubmit={(event: FormEvent<HTMLFormElement>) => {
        const value = readForm(event);
        if (basis.stale) return;
        apply({ type: "synthesis", text: value("synthesis") }, basis.clear, basis.revision);
      }}>
        <label>Synthesis notes<textarea name="synthesis" defaultValue={latest?.text} required maxLength={4000} rows={5} /></label>
        {basis.stale && <DraftConflict rebase={basis.rebase} />}
        <button className="primary" disabled={basis.stale}>Save synthesis draft</button>
      </form>
    </Panel>
    {latest && <Panel title={`Synthesis v${latest.version}`}>
      <p className="reading-text">{latest.text}</p>
      <p className="status">{latest.reviewed ? "Synthesis reviewed" : "Synthesis awaiting review"}</p>
      {!latest.reviewed && <button onClick={() => apply({ type: "review-synthesis", version: latest.version })}>Mark synthesis reviewed</button>}
      {item.syntheses.length > 1 && <details>
        <summary>Synthesis history</summary>
        {item.syntheses.slice(0, -1).map((entry) => <div className="gate" key={entry.version}>
          <h3>Synthesis v{entry.version} · {entry.reviewed ? "Reviewed" : "Draft"}</h3>
          <p className="reading-text">{entry.text}</p>
        </div>)}
      </details>}
    </Panel>}
  </>;
}

function ItemWorkspace({ saved, path, tab, controller }: {
  saved: SavedInvestigation; path: string; tab: string; controller: InvestigationController;
}) {
  const { item, revision } = saved;
  const apply: ApplyChange = (command, onSuccess, expectedRevision = revision) => controller.apply.mutate({
    conversationId: item.conversationId, revision: expectedRevision, command,
  }, { onSuccess });
  const paused = item.lifecycle === "paused";
  return <>
    <Heading title={item.title}>{item.objective}</Heading>
    <p className="reading-text">{item.scope}</p>
    <div className="actions item-lifecycle">
      <p className="status" role="status">{paused ? "Item paused" : "Item active"}</p>
      <button onClick={() => apply({ type: "lifecycle", lifecycle: paused ? "active" : "paused" })}
        disabled={controller.apply.isPending}>{paused ? "Resume item" : "Pause item"}</button>
    </div>
    <nav className="item-nav" aria-label="Engineering item views">
      {tabs.map(([id, label]) => <a key={id} href={`#${investigationLink(path, id)}`}
        aria-current={tab === id ? "page" : undefined}>{label}</a>)}
    </nav>
    {controller.apply.isError && <p role="alert">{controller.apply.error.message}</p>}
    <fieldset disabled={controller.apply.isPending} className="item-artifacts">
      {tab === "design" && <DesignPanel item={item} apply={apply} revision={revision} />}
      {tab === "experiment" && <ExperimentPanel item={item} apply={apply} revision={revision} exporting={controller.exporting} />}
      {tab === "evidence" && <EvidencePanel item={item} apply={apply} />}
      {tab === "synthesis" && <SynthesisPanel item={item} apply={apply} revision={revision} />}
    </fieldset>
  </>;
}

export function InvestigationLink({ conversationId, path }: { conversationId: string; path: string }) {
  const trpc = useTRPC();
  const current = useQuery(trpc.investigations.get.queryOptions({ conversationId }));
  return <div className="actions">
    {current.data ? <Action to={investigationLink(path)}>Open engineering item</Action>
      : <Action to={investigationLink(path, "create")}>Create engineering item</Action>}
  </div>;
}

export function Investigation({ conversationId, path, title, view }: {
  conversationId: string; path: string; title: string; view: string;
}) {
  const controller = useInvestigation(conversationId, path);
  const requestedTab = tabs.find(([id]) => id === view)?.[0] ?? "design";
  return <>
    <div className="actions"><a href={`#${path}`}>Back to conversation</a></div>
    {controller.current.isPending && <Heading title="Loading engineering item…" />}
    {controller.current.isError && <>
      <Heading title="Couldn’t load the engineering item" />
      <button onClick={() => void controller.current.refetch()}>Try again</button>
    </>}
    {controller.current.data === null && <>
      <Heading title="Review engineering item">Linked conversation · {title}</Heading>
      {controller.create.isError && <p role="alert">{controller.create.error.message}</p>}
      <fieldset disabled={controller.create.isPending} className="item-artifacts">
        <CreateItem title={title} create={(item) => controller.create.mutate({ conversationId, item })} />
      </fieldset>
    </>}
    {controller.current.data && <ItemWorkspace saved={controller.current.data} path={path} tab={requestedTab} controller={controller} />}
  </>;
}
