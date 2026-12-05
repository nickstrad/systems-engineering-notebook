import { useEffect, useRef, useState } from "react";
import { initialExcerpt, itemTabs, reading, type Change, type ItemTab, type Session } from "./session";
import { WidgetBlock } from "./Widgets";
import { getExampleReply, staleWritePrediction, widgetExamples } from "./widget-fixtures";
import { Action, go, Heading, Panel, readForm } from "./ui";

export type ViewProps = { session: Session; change: Change };

export function getItemTab(value: string | null) {
  return itemTabs.find((tab) => tab === value);
}

function Takeaway({ session, change, itemTab }: ViewProps & { itemTab?: ItemTab }) {
  const draft = session.noteDraft;
  return <form className="form takeaway" onSubmit={(event) => {
    event.preventDefault();
    change({ note: draft.trim() });
  }}>
    <label>Your takeaway<textarea value={draft} onChange={(event) => change({ noteDraft: event.target.value })}
      placeholder="What changed in your reasoning? Where else might it apply?" rows={2} /></label>
    <button disabled={draft.trim() === session.note}>Save takeaway</button>
    {session.note && draft.trim() === session.note && <p role="status">Takeaway saved to this discussion.</p>}
    {itemTab === "discuss" && <a href="#/items/synthesis">Develop your synthesis</a>}
  </form>;
}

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

export function Conversation({ session, change, itemTab, returnPath }: ViewProps & { itemTab?: ItemTab; returnPath?: string }) {
  const returnTo = returnPath ?? "/workspace/thread";
  const sourceLink = `#/library/source?return=${encodeURIComponent(returnTo)}`;
  const [simulateInterruption, setSimulateInterruption] = useState(false);
  const replyHeading = useRef<HTMLHeadingElement>(null);
  const focusNextReply = useRef(false);
  useEffect(() => {
    if (focusNextReply.current) {
      focusNextReply.current = false;
      replyHeading.current?.focus();
    }
  }, [session.messages.length, session.interrupted]);

  function sendQuestion(question: string, preserveDraft = false) {
    if (!question.trim() || session.interrupted) return;
    focusNextReply.current = true;
    change((current) => ({
      messages: [...current.messages, question.trim()],
      ...(preserveDraft ? {} : { draft: "" }),
      interrupted: simulateInterruption,
    }));
    setSimulateInterruption(false);
  }

  return <section className="conversation" aria-label="Conversation">
    <h2>When a lease expires</h2>
    <p>Ask a question about the example or follow the reading at your own pace.</p>
    <div className="actions">
      {session.linkedSource && <a href={sourceLink}>Inspect cited passage</a>}
      {session.recoveredLinked && session.recoveredSource &&
        <a href={`${sourceLink}&passage=recovered`}>Open attached recovered passage</a>}
    </div>
    {session.messages.map((message, index) => {
      const reply = getExampleReply(message);
      const latestHeading = index === session.messages.length - 1 ? replyHeading : undefined;
      return <div className="turn" key={index}>
        <div className="message learner"><strong>You</strong><p>{message}</p></div>
        {session.interrupted && index === session.messages.length - 1
          ? <div className="message">
            <h3 ref={latestHeading} tabIndex={-1}>Sample response interrupted</h3>
            <p>Your question is saved.</p>
            <button onClick={() => {
              focusNextReply.current = true;
              change({ interrupted: false });
            }}>Retry response</button>
          </div>
          : <div className="message"><h3 ref={latestHeading} tabIndex={-1}>Sample answer · fixture</h3>
            <p>{reply?.answer ?? "A lease can expire before a previously sent write arrives. If the destination has already accepted B’s newer token, an atomic token check can reject A’s delayed write."}</p>
            {reply?.widgets.map((widget, block) => <WidgetBlock widget={widget}
              key={block} id={`chat-${index}-${block}`} session={session} change={change} />)}
          </div>}
      </div>;
    })}
    <form onSubmit={(event) => {
      event.preventDefault();
      sendQuestion(session.draft);
    }}>
      <label>Your question<textarea value={session.draft} onChange={(event) => change({ draft: event.target.value })} rows={2} required /></label>
      <div className="actions">
        <button className="primary" disabled={session.interrupted}>Send sample turn</button>
        {!session.messages.length && !session.draft && <button type="button" onClick={() => change({ draft: "What can happen to an already-sent write when a lease expires?" })}>Use example question</button>}
        {!session.linkedSource && <a href={sourceLink}>Choose a source</a>}
      </div>
      <label className="checkbox-row"><input type="checkbox" checked={simulateInterruption}
        onChange={(event) => setSimulateInterruption(event.target.checked)} /> Simulate an interrupted answer</label>
    </form>
    <details className="widget-examples">
      <summary>Send a widget example</summary>
      <div className="actions">{widgetExamples.map((example) =>
        <button key={example.label} disabled={session.interrupted} onClick={() => sendQuestion(example.question, true)}>{example.label}</button>)}</div>
      <p>Each example sends a preset question and keeps your draft.</p>
    </details>
    <WidgetBlock widget={staleWritePrediction} id="study-practice" session={session} change={change} />
    <Takeaway session={session} change={change} itemTab={itemTab} />
    {!itemTab && <Action to={session.item ? "/items/discuss" : "/items/create"}>{session.item ? "Open linked item" : "Create engineering item"}</Action>}
  </section>;
}

export function CreateItem({ session, change, requestedTab }: ViewProps & { requestedTab?: ItemTab }) {
  const destination = `/items/${requestedTab ?? "discuss"}`;
  if (session.item) return <><Heading title="Engineering item exists" /><Action to={destination}>Open linked item</Action></>;
  return <>
    <Heading title="Review new engineering item">Review the objective and links before bringing this discussion into an item.</Heading>
    <form className="panel form" onSubmit={(event) => {
      const read = readForm(event);
      if (!read("title") || !read("objective")) return;
      change({ item: { title: read("title"), objective: read("objective"), paused: false } });
      go(destination);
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
    {session.note && <blockquote>{session.note}<footer>Takeaway from the discussion</footer></blockquote>}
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
        {session.recoveredSource && <a href="#/library/source?passage=recovered">Open recovered passage</a>}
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
  const params = new URLSearchParams(path.split("?")[1]);
  const returnTo = params.get("return");
  const tab = getItemTab(returnTo?.split("?")[0].split("/")[2] ?? null);
  const from = getItemTab(new URLSearchParams(returnTo?.split("?")[1]).get("from"));
  const safeReturn = tab
    ? `/items/${tab}${tab === "discuss" && from ? `?from=${from}` : ""}`
    : returnTo === "/workspace/thread" ? returnTo : "/library";
  const recovered = params.get("passage") === "recovered";
  return <>
    <Heading title={reading}>{recovered ? "Manually recovered text · reader-provided" : "Captured excerpt · § 2, delayed writes · illustrative fixture"}</Heading>
    <Panel title="Source passage">
      {recovered && !session.recoveredSource ? <p>No recovered passage is available.</p>
        : <blockquote>{recovered ? session.recoveredSource : initialExcerpt}</blockquote>}
      <div className="actions">
        {recovered && session.recoveredSource && <button className="primary" onClick={() => {
          change({ recoveredLinked: true });
          go(safeReturn === "/library" ? "/workspace/thread" : safeReturn);
        }}>Discuss recovered passage</button>}
        {!recovered && safeReturn !== "/library" && <button onClick={() => change({ linkedSource: !session.linkedSource })}>
          {session.linkedSource ? "Remove from conversation" : "Attach to conversation"}
        </button>}
        <a href={`#${safeReturn}`}>Return to {safeReturn === "/library" ? "Library" : tab && tab !== "discuss" ? tab : "discussion"}</a>
      </div>
    </Panel>
  </>;
}

export function RecoverSource({ change }: ViewProps) {
  return <>
    <Heading title="Recover source extraction">The example file could not be processed. Paste the passage to review and attach it to a discussion.</Heading>
    <form className="panel form" onSubmit={(event) => {
      const text = readForm(event)("passage");
      if (!text) return;
      change({ recoveredSource: text, recoveredLinked: false });
      go("/library/source?passage=recovered");
    }}>
      <label>Source passage<textarea name="passage" rows={5} required /></label>
      <div className="actions"><button className="primary">Save recovered passage</button><a href="#/library">Cancel</a></div>
    </form>
  </>;
}
