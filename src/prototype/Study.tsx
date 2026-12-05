import { useState } from "react";
import { itemTabs, reading, type Change, type ItemTab, type Session } from "./session";
import { Action, go, Heading, Panel, readForm } from "./ui";

export type ViewProps = { session: Session; change: Change };

export function Workspace({ session }: ViewProps) {
  return <>
    <Heading title="Workspace">Pick up a discussion or start with a source.</Heading>
    <div className="cards">
      <Panel title="When a lease expires">
        <p>Explore what a paused worker can still do after another worker takes over.</p>
        <Action to="/workspace/thread">Open conversation</Action>
      </Panel>
      <Panel title="Explore a reading">
        <p>Inspect the source passage or recover a failed extraction.</p>
        <Action to="/library">Open Library</Action>
      </Panel>
      {session.item && <Panel title={session.item.title}>
        <p>{session.item.paused ? "Paused engineering item" : "Active engineering item"}</p>
        <Action to="/items/discuss">Open item</Action>
      </Panel>}
    </div>
  </>;
}

export function Conversation({ session, change, itemTab }: ViewProps & { itemTab?: ItemTab }) {
  const returnTo = itemTab ? `/items/${itemTab}` : "/workspace/thread";
  return <section className="conversation" aria-label="Conversation">
    <h2>When a lease expires</h2>
    <div className="message learner"><strong>You</strong><p>What happens if a worker pauses until its lease expires?</p></div>
    <div className="message"><strong>Lab assistant · fixture</strong>
      <p>The worker can still have an operation in flight. The destination needs a way to identify an older holder and reject its write.</p>
      {session.linkedSource && <a href={`#/library/source?return=${returnTo}`}>Inspect cited passage</a>}
      <details><summary>Reveal a hint</summary><p>Consider a request delayed after the worker’s local lease check.</p></details>
      <details><summary>Reveal reference reasoning</summary><p>A token comparison at the destination can reject a delayed write once the newer token has been accepted there.</p></details>
    </div>
    {session.messages.map((message, index) => <div className="message learner" key={index}><strong>You</strong><p>{message}</p></div>)}
    {session.messages.length > 0 && <div className="message" role="status">
      {session.interrupted
        ? <>The sample response was interrupted. Your question is saved. <button onClick={() => change({ interrupted: false })}>Retry response</button></>
        : <>Fixture response: check where the token is enforced and which write history your oracle observes.</>}
    </div>}
    <form onSubmit={(event) => {
      event.preventDefault();
      if (session.draft.trim()) change((current) => ({
        messages: [...current.messages, current.draft.trim()], draft: "", interrupted: true,
      }));
    }}>
      <label>Your question<textarea value={session.draft} onChange={(event) => change({ draft: event.target.value })} rows={2} required /></label>
      <div className="actions"><button className="primary">Send sample turn</button>
        {!session.linkedSource && <a href={`#/library/source?return=${returnTo}`}>Choose a source</a>}
      </div>
    </form>
    {!itemTab && <Action to={session.item ? "/items/discuss" : "/items/create"}>{session.item ? "Open linked item" : "Create engineering item"}</Action>}
  </section>;
}

export function CreateItem({ session, change }: ViewProps) {
  if (session.item) return <><Heading title="Engineering item exists" /><Action to="/items/discuss">Open linked item</Action></>;
  return <>
    <Heading title="Review new engineering item">Review the objective and links before bringing this discussion into an item.</Heading>
    <form className="panel form" onSubmit={(event) => {
      const read = readForm(event);
      if (!read("title") || !read("objective")) return;
      change({ item: { title: read("title"), objective: read("objective"), paused: false } });
      go("/items/discuss");
    }}>
      <label>Title<input name="title" defaultValue="Fencing stale workers" required /></label>
      <label>Objective<textarea name="objective" defaultValue="Explain when a paused worker can write and test where fencing changes the outcome." required /></label>
      <p><strong>Origin:</strong> {session.linkedSource ? "When a lease expires · Leases and fencing" : "When a lease expires"}</p>
      <div className="actions"><button className="primary">Save engineering item</button><a href="#/workspace/thread">Cancel</a></div>
    </form>
  </>;
}

export function ItemIndex({ session }: ViewProps) {
  const [search, setSearch] = useState("");
  const [lifecycle, setLifecycle] = useState("all");
  const { item } = session;
  const matches = item && `${item.title} ${item.objective}`.toLowerCase().includes(search.toLowerCase()) &&
    (lifecycle === "all" || lifecycle === (item.paused ? "paused" : "active"));
  return <>
    <Heading title="Engineering Items">Find work by objective or lifecycle.</Heading>
    <div className="filters">
      <label>Search items<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <label>Lifecycle<select value={lifecycle} onChange={(event) => setLifecycle(event.target.value)}>
        <option value="all">All</option><option value="active">Active</option><option value="paused">Paused</option>
      </select></label>
    </div>
    {matches ? <Panel title={item.title}><p>{item.objective}</p><p>{item.paused ? "Paused" : "Active"}</p><Action to="/items/discuss">Open item</Action></Panel>
      : <div className="panel">{item ? <p>No items match these filters.</p> : <><p>Your engineering items will appear here.</p><Action to="/items/create">Create item</Action></>}</div>}
  </>;
}

export function Synthesis({ session, change }: ViewProps) {
  return <Panel title="Synthesis">
    <p>Capture a corrected assumption, a transferable lesson, and any open question.</p>
    <label>Learning summary<textarea rows={5} value={session.synthesis} onChange={(event) => change({ synthesis: event.target.value, reviewed: false })} /></label>
    <button className="primary" disabled={!session.synthesis.trim()} onClick={() => change({ reviewed: true })}>Mark synthesis reviewed</button>
    <p role="status">{session.reviewed ? "Reviewed synthesis" : "Draft synthesis"}</p>
  </Panel>;
}

export function Library({ session, change }: ViewProps) {
  return <>
    <Heading title="Library">Find reading and source material used in your work.</Heading>
    <Panel title={reading}>
      <p>Fixture reading · {session.readingStatus}</p>
      <div className="actions">
        <Action to="/library/source">Open source</Action>
        <a href="#/library/recover">Try extraction recovery</a>
      </div>
      <form className="form" onSubmit={(event) => change({ readingStatus: readForm(event)("status") })}>
        <label>Reading status<select name="status" defaultValue={session.readingStatus}>
          <option>Reading</option><option>Deferred</option><option>Completed</option>
        </select></label>
        <button>Confirm reading status</button>
      </form>
    </Panel>
  </>;
}

export function Source({ session, change, path }: ViewProps & { path: string }) {
  const returnTo = new URLSearchParams(path.split("?")[1]).get("return");
  const safeReturn = itemTabs.some((tab) => returnTo === `/items/${tab}`) || returnTo === "/workspace/thread" ? returnTo : "/library";
  return <>
    <Heading title={reading}>Captured excerpt · § 2, delayed writes · illustrative fixture</Heading>
    <Panel title="Source passage">
      <blockquote>{session.sourceText}</blockquote>
      <div className="actions">
        {safeReturn !== "/library" && <button onClick={() => change({ linkedSource: !session.linkedSource })}>
          {session.linkedSource ? "Remove from conversation" : "Attach to conversation"}
        </button>}
        <a href={`#${safeReturn}`}>Return to {safeReturn === "/library" ? "Library" : "discussion"}</a>
      </div>
    </Panel>
  </>;
}

export function RecoverSource({ change }: ViewProps) {
  return <>
    <Heading title="Recover source extraction">The example file could not be processed. Paste the passage to make the citation available.</Heading>
    <form className="panel form" onSubmit={(event) => {
      const text = readForm(event)("passage");
      if (!text) return;
      change({ sourceText: text, linkedSource: true });
      go("/library/source");
    }}>
      <label>Source passage<textarea name="passage" rows={5} required /></label>
      <div className="actions"><button className="primary">Save recovered passage</button><a href="#/library">Cancel</a></div>
    </form>
  </>;
}
