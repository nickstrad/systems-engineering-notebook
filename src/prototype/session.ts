import { useEffect, useState } from "react";

export const itemTabs = ["discuss", "design", "properties", "experiments", "build", "synthesis"] as const;
export type ItemTab = (typeof itemTabs)[number];

export const reading = "Leases and fencing";
export const initialExcerpt = "A worker may pause until after its lease expires. A fencing token lets the destination reject an operation from an earlier lease holder once it has accepted a newer token.";
export const initialDesign = "The coordinator issues a monotonically increasing token on every grant. The destination atomically checks each token against the highest accepted token before applying a write.";
export const initialBrief = {
  hypothesis: "A lease check in the worker is enough to prevent stale writes.",
  baseline: "Check the lease before sending a write.",
  variant: "Check the fencing token at the destination during the write.",
  workload: "Two workers, one protected key, and a delayed write after a simulated worker pause.",
  oracle: "Compare the write history with independently captured ownership changes.",
  acceptance: "Zero writes from older tokens after a higher token has been accepted.",
};
export type Brief = typeof initialBrief;
export type Gate = "staleWrites" | "recovery" | "soak";
export type Verdict = "Pass" | "Fail" | "Inconclusive";
export type Evidence = { revision: number; reviewed: boolean };

const initialSession = {
  linkedSource: true,
  sourceText: initialExcerpt,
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

export function useSession() {
  const [session, setSession] = useState<Session>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? { ...initialSession, ...JSON.parse(saved) } : initialSession;
    } catch {
      return initialSession;
    }
  });
  const [path, setPath] = useState(() => location.hash.slice(1) || "/");
  useEffect(() => {
    const onHash = () => setPath(location.hash.slice(1) || "/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(session));
    } catch {
      // The walkthrough remains usable when browser storage is unavailable.
    }
  }, [session]);
  const change: Change = (patch) => {
    setSession((current) => ({
      ...current,
      ...(typeof patch === "function" ? patch(current) : patch),
    }));
  };
  return { session, change, path };
}
