import { createAuthClient } from "better-auth/react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Heading } from "../prototype/ui";
import { sessionLostEvent, WorkspaceProvider } from "./api";

const auth = createAuthClient({
  baseURL: window.location.origin,
  sessionOptions: { refetchOnWindowFocus: true, refetchInterval: 60 },
  fetchOptions: { cache: "no-store" },
});

function useOwnerAccess() {
  const session = auth.useSession();
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const { refetch } = session;
  useEffect(() => {
    const onSessionLost = () => {
      setNeedsSignIn(true);
      void refetch();
    };
    window.addEventListener(sessionLostEvent, onSessionLost);
    return () => window.removeEventListener(sessionLostEvent, onSessionLost);
  }, [refetch]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    const fields = new FormData(event.currentTarget);
    const email = String(fields.get("email") ?? "").trim();
    const password = String(fields.get("password") ?? "");
    setError("");
    setWorking(true);
    try {
      const result = await auth.signIn.email({ email, password });
      if (result.error) {
        setError(result.error.status === 401 || result.error.status === 403
          ? "Check the owner email and password and try again."
          : "Couldn’t sign in. Try again.");
        return;
      }
      await refetch();
      setNeedsSignIn(false);
    } catch {
      setError("Couldn’t sign in. Try again.");
    } finally {
      setWorking(false);
    }
  }

  async function signOut() {
    if (working) return;
    setWorking(true);
    setError("");
    try {
      const result = await auth.signOut();
      if (result.error) {
        setError("Couldn’t sign out. Try again.");
        return;
      }
      setNeedsSignIn(true);
      await refetch();
    } catch {
      setError("Couldn’t sign out. Try again.");
    } finally {
      setWorking(false);
    }
  }

  return { session, needsSignIn, working, error, signIn, signOut };
}

export function OwnerAccess({ children }: { children: ReactNode }) {
  const { session, needsSignIn, working, error, signIn, signOut } = useOwnerAccess();
  if (session.isPending && !needsSignIn) return <Heading title="Checking workspace access…" />;
  if (session.error && !needsSignIn) return <>
    <Heading title="Couldn’t check workspace access" />
    <button onClick={() => void session.refetch()}>Try again</button>
  </>;
  if (!session.data || needsSignIn) return <>
    <Heading title="Sign in to the local workspace">Use the owner account to open your saved work.</Heading>
    <form className="panel form owner-sign-in" onSubmit={(event) => void signIn(event)}>
      <label>Owner email<input name="email" type="email" required autoComplete="username" /></label>
      <label>Password<input name="password" type="password" required autoComplete="current-password" /></label>
      <button className="primary" disabled={working}>{working ? "Signing in…" : "Sign in"}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  </>;
  return <WorkspaceProvider key={session.data.session.id}>
    <div className="actions owner-actions">
      <button onClick={() => void signOut()} disabled={working}>{working ? "Signing out…" : "Sign out"}</button>
      {error && <p role="alert">{error}</p>}
    </div>
    {children}
  </WorkspaceProvider>;
}
