import { useEffect, useState } from "react";
import { delayedWrite } from "./fencing";
import type { WidgetProgress } from "./widget-fixtures";

export const itemTabs = ["discuss", "design", "properties", "experiments", "build", "synthesis"] as const;
export type ItemTab = (typeof itemTabs)[number];

export const reading = "Leases and fencing";
export const initialExcerpt = "A worker may pause until after its lease expires. A fencing token lets the destination reject an operation from an earlier lease holder once it has accepted a newer token.";
export const initialDesign = "The coordinator issues a monotonically increasing token on every grant. The destination atomically checks each token against the highest accepted token before applying a write.";
export const initialBrief = {
  hypothesis: delayedWrite.fixtureHypothesis,
  baseline: "Check the lease before sending a write.",
  variant: "Check the fencing token at the destination during the write.",
  workload: "Two workers and one protected key. Delay A’s write until after the destination accepts B’s write.",
  oracle: "Scan the destination write history in application order. Compare each accepted token with the highest previously accepted token.",
  acceptance: "Zero writes from older tokens after a higher token has been accepted.",
};
export type Brief = typeof initialBrief;
export type Gate = "staleWrites" | "recovery" | "soak";
export type Verdict = "Pass" | "Fail" | "Inconclusive";
export type Evidence = { revision: number; reviewed: boolean; interpretation?: string };

const initialSession = {
  linkedSource: true,
  recoveredSource: null as string | null,
  recoveredLinked: false,
  widgets: {} as Record<string, WidgetProgress>,
  note: "",
  noteDraft: "",
  readingStatus: "Reading",
  draft: "",
  messages: [] as string[],
  interrupted: false,
  item: null as null | { title: string; objective: string; paused: boolean },
  revisions: [initialDesign],
  proposal: null as null | { base: number; text: string },
  proposalStatus: "",
  brief: null as null | { fields: Brief; revision: number },
  evidence: null as Evidence | null,
  project: null as null | { repository: string; commit: string },
  gates: {} as Partial<Record<Gate, { verdict: Verdict; revision: number }>>,
  synthesis: "",
  reviewed: false,
};
export type Session = typeof initialSession;
export type Change = (patch: Partial<Session> | ((current: Session) => Partial<Session>)) => void;

const storageKey = "systems-lab-prototype-v1";

function loadSession(): Session {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return initialSession;
    const { sourceText, prediction, practiceOpen, ...previous } = JSON.parse(saved) as Partial<Session> & {
      sourceText?: string;
      prediction?: string;
      practiceOpen?: boolean;
    };
    return {
      ...initialSession,
      recoveredSource: sourceText && sourceText !== initialExcerpt ? sourceText : null,
      widgets: { "study-practice": { open: practiceOpen, prediction } },
      ...previous,
    };
  } catch {
    return initialSession;
  }
}

export function useSession() {
  const [session, setSession] = useState(initialSession);
  const [path, setPath] = useState("/");
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    const onHash = () => setPath(location.hash.slice(1) || "/");
    setSession(loadSession());
    onHash();
    setHydrated(true);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(session));
    } catch {
      // The walkthrough remains usable when browser storage is unavailable.
    }
  }, [session, hydrated]);
  const change: Change = (patch) => {
    setSession((current) => ({
      ...current,
      ...(typeof patch === "function" ? patch(current) : patch),
    }));
  };
  return { session, change, path };
}
