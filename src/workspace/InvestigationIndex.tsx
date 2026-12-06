import { useQuery } from "@tanstack/react-query";
import { Action, Heading, Panel } from "../prototype/ui";
import { investigationLink } from "./Investigation";
import { localWorkspacePath, threadPath } from "./Workspace";
import { useTRPC } from "./api";

export const engineeringItemsPath = "/engineering-items";
export const experimentsPath = "/experiments";

function useInvestigationIndex() {
  const trpc = useTRPC();
  return useQuery(trpc.investigations.list.queryOptions());
}

function runLabel(count: number, provenance: "reported" | "illustrative") {
  return `${count} ${provenance} ${count === 1 ? "run" : "runs"}`;
}

function InvestigationIndexView({ list, lab }: {
  list: ReturnType<typeof useInvestigationIndex>;
  lab: boolean;
}) {
  return <>
    <Heading title={lab ? "Lab" : "Engineering Items"}>
      {lab ? "Plan experiments, link project revisions, and review evidence." : "Reopen designs and syntheses from your investigations."}
    </Heading>
    {list.isPending && <p role="status">{lab ? "Loading Lab…" : "Loading engineering items…"}</p>}
    {list.isError && <div className="actions">
      <p role="alert">{lab ? "Couldn’t load the Lab." : "Couldn’t load engineering items."}</p>
      <button onClick={() => void list.refetch()}>Try again</button>
    </div>}
    {list.data?.length === 0 && <Panel title={lab ? "No experiments yet" : "No engineering items yet"}>
      <p>Open a conversation and choose Create engineering item to start an investigation.</p>
      {lab && <p>Then open its Experiment brief to plan your first experiment.</p>}
      <Action to={localWorkspacePath}>Open conversations</Action>
    </Panel>}
    {!!list.data?.length && <div className="cards investigation-index">
      {list.data.map((item) => {
        const path = threadPath(item.conversationId);
        const runs = [
          item.reportedRunCount > 0 && runLabel(item.reportedRunCount, "reported"),
          item.illustrativeRunCount > 0 && runLabel(item.illustrativeRunCount, "illustrative"),
        ].filter(Boolean).join(" · ");
        return <Panel key={item.conversationId} title={item.title}>
          <p className="investigation-objective">{item.objective}</p>
          {lab ? <>
            <p>{item.briefVersion === null ? "No saved brief" : `Brief v${item.briefVersion}`}
              {" · "}{item.hasProject ? "Project linked" : "No project linked"}
              {" · "}{runs || "No runs"}</p>
            <div className="actions">
              <Action to={investigationLink(path, "experiment")}>{item.briefVersion === null ? "Plan experiment" : "Open experiment brief"}</Action>
              <a href={`#${investigationLink(path, "evidence")}`}>Project and evidence</a>
            </div>
          </> : <>
            <p className="status">{item.lifecycle === "paused" ? "Paused" : "Active"}</p>
            <div className="actions">
              <Action to={investigationLink(path)}>Open engineering item</Action>
              <a href={`#${path}`}>Open conversation</a>
            </div>
          </>}
        </Panel>;
      })}
    </div>}
  </>;
}

export function InvestigationIndex({ lab = false }: { lab?: boolean }) {
  return <InvestigationIndexView list={useInvestigationIndex()} lab={lab} />;
}
