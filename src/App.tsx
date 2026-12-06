"use client";

import { useEffect, type ReactNode } from "react";
import { Design, Properties, Proposal } from "./prototype/Design";
import { BriefEditor, Build, EvidenceImport, LabIndex, ProjectLink, Run } from "./prototype/Lab";
import { itemTabs, useSession, type ItemTab } from "./prototype/session";
import { Conversation, CreateItem, ItemIndex, Library, RecoverSource, Source, Synthesis, Workspace, getItemTab, type ViewProps } from "./prototype/Study";
import { Action, Heading, Panel } from "./prototype/ui";
import { LocalConversation, LocalWorkspace, localWorkspacePath } from "./workspace/Workspace";
import { LocalLibrary, localLibraryPath } from "./workspace/LocalLibrary";
import { OwnerAccess } from "./workspace/OwnerAccess";
import { engineeringItemsPath, experimentsPath, InvestigationIndex } from "./workspace/InvestigationIndex";

const workspaceSurfaces = [
  ["Conversations", localWorkspacePath], ["Engineering Items", engineeringItemsPath],
  ["Library", localLibraryPath], ["Lab", experimentsPath],
] as const;

const demoSurfaces = [
  ["Demo workspace", "/demo"], ["Sample items", "/items"], ["Sample lab", "/lab"],
] as const;

const slices = [
  { title: "Study and synthesize", description: "Ask about a reading, try a reasoning exercise, or save a takeaway.", to: "/workspace/thread", action: "Open discussion" },
  { title: "Specify and revise", description: "Compare a proposed design with its accepted revision and inspect the property.", to: "/items/design", action: "Open design" },
  { title: "Experiment and evaluate", description: "Export a brief, attach a sample run, and review the result.", to: "/lab/brief", action: "Open experiment" },
  { title: "Build and review gates", description: "Link a project revision and assess a gate against its evidence.", to: "/items/build", action: "Open build" },
  { title: "Recover a source", description: "Replace a failed extraction with a passage and reopen its citation.", to: "/library/recover", action: "Open recovery" },
] as const;

function Home() {
  return <>
    <Heading title="Engineering Lab">Walk through a fencing investigation using illustrative data. Changes are saved in this browser.</Heading>
    <div className="cards walkthroughs">{slices.map((slice) => <Panel key={slice.title} title={slice.title}>
      <p>{slice.description}</p><Action to={slice.to}>{slice.action}</Action>
    </Panel>)}</div>
  </>;
}

function Item({ session, change, tab, path, from }: ViewProps & { tab: ItemTab; path: string; from?: ItemTab }) {
  const item = session.item;
  if (!item) return <><Heading title="Open an engineering item">Create an item from the sample discussion to unlock its workspace.</Heading>
    <Action to={`/items/create?tab=${tab}`}>Review engineering item</Action></>;
  const props = { session, change };
  const artifact: Record<ItemTab, ReactNode> = {
    discuss: <Panel title="Objective"><p>{item.objective}</p>
      <p>{session.reviewed ? "Synthesis reviewed" : "Synthesis awaiting review"}</p><Action to="/items/synthesis">Open synthesis</Action>
    </Panel>,
    design: <Design {...props} />,
    properties: <Properties {...props} />,
    experiments: <Panel title="Experiments"><p>{session.brief ? "Fencing experiment brief saved" : "Prepare an experiment from the current design."}</p>
      <div className="actions"><Action to="/lab/brief">Open experiment brief</Action>{session.evidence && <a href="#/lab/run">Open linked run</a>}</div>
    </Panel>,
    build: <Build {...props} />,
    synthesis: <Synthesis {...props} />,
  };
  return <>
    <Heading title={item.title}>{item.objective}</Heading>
    <div className="actions">
      {tab === "discuss" && from && <a href={`#/items/${from}`}>Return to {from}</a>}
      <span className="status" role="status">{item.paused ? "Paused" : "Active"}</span>
      <button onClick={() => change({ item: { ...item, paused: !item.paused } })}>{item.paused ? "Resume item" : "Pause item"}</button>
      <a href="#/items">All items</a>
    </div>
    <nav aria-label="Item views" className="item-nav">
      {itemTabs.map((name) => <a href={`#/items/${name}${name === "discuss" && tab !== "discuss" ? `?from=${tab}` : ""}`} key={name} aria-current={name === tab ? "page" : undefined}>{name}</a>)}
    </nav>
    <div className="item-grid">
      <div className={tab === "discuss" ? "" : "wide-conversation"} aria-label="Discussion panel">
        <Conversation {...props} itemTab={tab} returnPath={path} />
      </div>
      <div className={tab === "discuss" ? "wide-artifact" : ""} aria-label="Artifact panel">{artifact[tab]}</div>
    </div>
  </>;
}

export default function App({ showDemo }: { showDemo: boolean }) {
  const { session, change, path } = useSession();
  const props = { session, change };
  const [route, query] = path.split("?");
  const params = new URLSearchParams(query);
  const localThreadId = route.startsWith(`${localWorkspacePath}/`) ? route.slice(localWorkspacePath.length + 1) : undefined;
  const isLocalLibrary = route === localLibraryPath;
  const isWorkspaceHome = route === "/" || route === localWorkspacePath;
  const isEngineeringItems = route === engineeringItemsPath || (!showDemo && route === "/items");
  const isLab = route === experimentsPath || (!showDemo && route === "/lab");
  const itemView = params.get("item") ?? undefined;
  const activeWorkspacePath = isEngineeringItems ? engineeringItemsPath
    : isLab ? experimentsPath
    : isLocalLibrary ? localLibraryPath
    : isWorkspaceHome ? localWorkspacePath
    : localThreadId === undefined ? undefined
    : itemView === "experiment" || itemView === "evidence" ? experimentsPath
    : itemView ? engineeringItemsPath : localWorkspacePath;
  const surfaces = showDemo ? [...workspaceSurfaces, ...demoSurfaces] : workspaceSurfaces;
  const tab = itemTabs.find((name) => route === `/items/${name}`);
  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById("workspace-content")?.focus({ preventScroll: true });
  }, [path]);
  const pages: Record<string, ReactNode> = {
    "/demo": <Home />,
    "/workspace": <Workspace {...props} />,
    "/workspace/thread": <><Heading title="Discussion">Ask about the reading and keep what you learn in the discussion.</Heading><Conversation {...props} /></>,
    "/items": <ItemIndex {...props} />,
    "/items/create": <CreateItem {...props} requestedTab={getItemTab(params.get("tab"))} />,
    "/items/proposal": <Proposal {...props} />,
    "/library": <Library {...props} />,
    "/library/source": <Source {...props} path={path} />,
    "/library/recover": <RecoverSource {...props} />,
    "/lab": <LabIndex {...props} />,
    "/lab/brief": <BriefEditor {...props} />,
    "/lab/import": <EvidenceImport {...props} />,
    "/lab/run": <Run {...props} />,
    "/lab/project": <ProjectLink {...props} />,
  };
  return <div className="shell">
    <a href="#workspace-content" className="skip-link" onClick={(event) => {
      event.preventDefault();
      document.getElementById("workspace-content")?.focus();
    }}>Skip to content</a>
    <header className="rail">
      <a className="brand" href="#/">Systems Engineering Lab</a>
      <nav aria-label="Main navigation">
        {surfaces.map(([label, to]) => <a key={to} href={`#${to}`}
          aria-current={(activeWorkspacePath === to || (!activeWorkspacePath && (route === to || route.startsWith(`${to}/`)))) ? "page" : undefined}>{label}</a>)}
      </nav>
      {showDemo && !activeWorkspacePath && <p className="demo-label">Fake data prototype</p>}
    </header>
    <main className="content" id="workspace-content" tabIndex={-1}>
      <OwnerAccess>
        {isEngineeringItems || isLab ? <InvestigationIndex lab={isLab} />
          : isLocalLibrary ? <LocalLibrary /> : localThreadId !== undefined ?
          <LocalConversation id={localThreadId} reading={params.get("reading") ?? undefined}
            passage={params.get("passage") ?? undefined} item={itemView} />
          : isWorkspaceHome || !showDemo ? <LocalWorkspace />
          : tab ? <Item {...props} tab={tab} path={path} from={getItemTab(params.get("from"))} />
          : pages[route] ?? <><Heading title="View unavailable" /><Action to="/demo">Open walkthroughs</Action></>}
      </OwnerAccess>
    </main>
  </div>;
}
