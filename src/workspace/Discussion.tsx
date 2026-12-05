import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import { useRef, useState, type FormEvent } from "react";
import type { AppRouter } from "../../server/router";
import { InteractiveWidget } from "../prototype/Widgets";
import { Panel } from "../prototype/ui";
import { useTRPC } from "./api";

type Thread = inferRouterOutputs<AppRouter>["discussion"]["thread"];
type Turn = Thread["turns"][number];
const failureText: Record<NonNullable<Turn["failure"]>, string> = {
  provider: "The answer provider couldn’t respond.",
  timeout: "The answer attempt timed out.",
  "invalid-answer": "The answer provider returned an unreadable response.",
  "context-limit": "This question and its selected reading exceeded the model’s input limit.",
  "reading-unavailable": "The selected reading couldn’t be opened.",
};

function readingLink(path: string, sourceId: string, passageId?: string) {
  const query = new URLSearchParams({ reading: sourceId });
  if (passageId) query.set("passage", passageId);
  return `#${path}?${query}`;
}

function useDiscussion(conversationId: string) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const options = trpc.discussion.thread.queryOptions({ conversationId });
  const refresh = () => queryClient.invalidateQueries({ queryKey: options.queryKey });
  const addReading = useMutation(trpc.discussion.addReading.mutationOptions({ onSuccess: refresh }));
  const ask = useMutation(trpc.discussion.ask.mutationOptions({ onSettled: refresh }));
  const retry = useMutation(trpc.discussion.retry.mutationOptions({ onSettled: refresh }));
  const saveTakeaway = useMutation(trpc.discussion.saveTakeaway.mutationOptions({ onSuccess: refresh }));
  const thread = useQuery({
    ...options,
    refetchInterval: (query) => ask.isPending || retry.isPending || query.state.data?.turns.some((turn) => turn.status === "pending")
      ? 1000 : false,
  });
  return { thread, addReading, ask, retry, saveTakeaway };
}

function useReadingForm(
  conversationId: string,
  addReading: ReturnType<typeof useDiscussion>["addReading"],
) {
  const [error, setError] = useState("");
  const attempt = useRef<{ id: string; title: string; text: string; filename?: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (addReading.isPending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get("title") ?? "").trim();
    const pasted = String(data.get("text") ?? "");
    const file = data.get("file");
    const uploaded = file instanceof File && file.name ? file : undefined;
    setError("");
    if (!title || (!pasted.trim() && !uploaded) || (pasted.trim() && uploaded)) {
      setError("Enter a title and choose either pasted text or one file.");
      return;
    }
    if (uploaded && (!/\.(txt|md|markdown)$/i.test(uploaded.name) || uploaded.size > 65_536 || uploaded.name.length > 160)) {
      setError("Choose a UTF-8 .txt, .md, or .markdown file up to 64 KiB.");
      return;
    }
    let text = pasted;
    try {
      if (uploaded) text = new TextDecoder("utf-8", { fatal: true }).decode(await uploaded.arrayBuffer());
    } catch {
      setError("This file couldn’t be read as UTF-8 text.");
      return;
    }
    if (!text.trim() || text.includes("\0") || new TextEncoder().encode(text).byteLength > 65_536) {
      setError("Reading text must contain between 1 byte and 64 KiB of UTF-8 text.");
      return;
    }
    try {
      const filename = uploaded?.name;
      if (attempt.current?.title !== title || attempt.current.text !== text || attempt.current.filename !== filename) {
        attempt.current = { id: crypto.randomUUID(), title, text, filename };
      }
      await addReading.mutateAsync({ conversationId, ...attempt.current });
      attempt.current = null;
      form.reset();
    } catch {
      setError("Couldn’t save the reading. Try again.");
    }
  }
  return { error, submit };
}

function Readings({ conversationId, path, sources, addReading }: {
  conversationId: string;
  path: string;
  sources: Thread["sources"];
  addReading: ReturnType<typeof useDiscussion>["addReading"];
}) {
  const { error, submit } = useReadingForm(conversationId, addReading);
  return <Panel title="Readings">
    {sources.length > 0 && <ul className="conversation-list">
      {sources.map((source) => <li key={source.id}><a href={readingLink(path, source.id)}>{source.title}</a></li>)}
    </ul>}
    <details>
      <summary>Add a reading</summary>
      <form className="form" onSubmit={(event) => void submit(event)}>
        <label>Reading title<input name="title" required maxLength={120} /></label>
        <label>Paste reading text<textarea name="text" rows={4} maxLength={65_536} /></label>
        <label>Or upload a text or Markdown file<input name="file" type="file" accept=".txt,.md,.markdown" /></label>
        <p>Maximum 64 KiB per reading.</p>
        <button disabled={addReading.isPending}>{addReading.isPending ? "Saving…" : "Save reading"}</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </details>
  </Panel>;
}

function ReadingInspector({ conversationId, sourceId, passageId, path }: {
  conversationId: string; sourceId: string; passageId?: string; path: string;
}) {
  const trpc = useTRPC();
  const reading = useQuery(trpc.discussion.read.queryOptions({ conversationId, sourceId, passageId }, { retry: false }));
  return <Panel title={passageId ? "Cited passage" : "Reading text"}>
    <a href={`#${path}`}>Close reading</a>
    {reading.isPending && <p role="status">Loading reading…</p>}
    {reading.isError && <p role="alert">This reading or passage couldn’t be opened.</p>}
    {reading.data && <>
      <h3>{reading.data.source.title}</h3>
      {reading.data.source.filename && <p>{reading.data.source.filename}</p>}
      <blockquote className="reading-text">{reading.data.text}</blockquote>
      {reading.data.passage && <a href={readingLink(path, sourceId)}>Open full reading</a>}
    </>}
  </Panel>;
}

function useQuestionForm(conversationId: string, ask: ReturnType<typeof useDiscussion>["ask"]) {
  const lastAttempt = useRef<{ id: string; question: string; sourceId: string | null } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ask.isPending) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const question = String(data.get("question") ?? "").trim();
    const sourceId = String(data.get("source") ?? "") || null;
    if (!question) return;
    if (lastAttempt.current?.question !== question || lastAttempt.current?.sourceId !== sourceId) {
      lastAttempt.current = { id: crypto.randomUUID(), question, sourceId };
    }
    try {
      await ask.mutateAsync({ ...lastAttempt.current, conversationId });
      const questionInput = form.elements.namedItem("question");
      if (questionInput instanceof HTMLTextAreaElement) questionInput.value = "";
      lastAttempt.current = null;
    } catch {
      // Keep the question and request ID so a lost response can be retried safely.
    }
  }
  return submit;
}

function Messages({ conversationId, data, path, ask, retry }: {
  conversationId: string;
  data: Thread;
  path: string;
  ask: ReturnType<typeof useDiscussion>["ask"];
  retry: ReturnType<typeof useDiscussion>["retry"];
}) {
  const submit = useQuestionForm(conversationId, ask);
  return <Panel title="Messages">
    {data.turns.length === 0 && <p>No messages yet.</p>}
    {data.turns.map((turn) => <article className="discussion-turn" key={turn.id}>
      <div className="message learner">
        <h3>Your question</h3>
        <p className="reading-text">{turn.question}</p>
        <p>{data.sources.find((source) => source.id === turn.sourceId)?.title ?? "Source-free"}</p>
      </div>
      {turn.status === "pending" && <p role="status">Preparing an answer…</p>}
      {turn.failure && <div className="actions">
        <p role="alert">{failureText[turn.failure]} Your question was saved.</p>
        <button disabled={retry.isPending} onClick={() => retry.mutate({
          conversationId, id: turn.id, attempt: turn.attempt,
        })}>Retry answer</button>
      </div>}
      {turn.answer && <div className="message">
        <h3>Answer</h3>
        <p className="reading-text">{turn.answer.text}</p>
        {turn.sourceId && turn.answer.citations.length > 0 && <ul className="citation-list" aria-label="Citations">
          {turn.answer.citations.map((citation, index) => <li key={citation}>
            <a href={readingLink(path, turn.sourceId!, citation)}>Passage {index + 1}</a>
          </li>)}
        </ul>}
        {turn.answer.widgets.map((widget, index) => <InteractiveWidget key={index} widget={widget} />)}
      </div>}
    </article>)}
    {retry.isError && <p role="alert">Couldn’t retry the answer. Try again.</p>}
    <form className="form" onSubmit={(event) => void submit(event)}>
      <label>Question<textarea name="question" required maxLength={2000} rows={3} readOnly={ask.isPending} /></label>
      <label>Reading for this question<select name="source" disabled={ask.isPending}>
        <option value="">No reading · source-free question</option>
        {data.sources.map((source) => <option value={source.id} key={source.id}>{source.title}</option>)}
      </select></label>
      <p>In gateway mode, the model receives your question and recent Q&amp;A from the same source selection.
        If you select a reading, it also receives relevant passages from that reading.</p>
      <button className="primary" disabled={ask.isPending || retry.isPending}>{ask.isPending ? "Asking…" : "Ask question"}</button>
      {ask.isError && <p role="alert">Couldn’t submit the question. Try again.</p>}
    </form>
  </Panel>;
}

function Takeaways({ conversationId, takeaways, save }: {
  conversationId: string;
  takeaways: Thread["takeaways"];
  save: ReturnType<typeof useDiscussion>["saveTakeaway"];
}) {
  const attempt = useRef<{ id: string; text: string } | null>(null);
  return <Panel title="Takeaways">
    {!!takeaways.length && <ul className="event-list">
      {takeaways.map((takeaway) => <li className="reading-text" key={takeaway.id}>{takeaway.text}</li>)}
    </ul>}
    <form className="form" onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const text = String(new FormData(form).get("text") ?? "").trim();
      if (!text || save.isPending) return;
      if (attempt.current?.text !== text) attempt.current = { id: crypto.randomUUID(), text };
      save.mutate({ conversationId, ...attempt.current }, {
        onSuccess: () => {
          form.reset();
          attempt.current = null;
        },
      });
    }}>
      <label>Takeaway<textarea name="text" rows={2} required maxLength={4000} readOnly={save.isPending} /></label>
      <button disabled={save.isPending}>Save takeaway</button>
      {save.isError && <p role="alert">Couldn’t save the takeaway. Try again.</p>}
    </form>
  </Panel>;
}

export function Discussion({ conversationId, path, reading, passage }: {
  conversationId: string; path: string; reading?: string; passage?: string;
}) {
  const { thread, addReading, ask, retry, saveTakeaway } = useDiscussion(conversationId);
  if (thread.isPending) return <p role="status">Loading messages…</p>;
  if (!thread.data) return <div className="actions">
    <p role="alert">Couldn’t load the discussion.</p>
    <button onClick={() => void thread.refetch()}>Try again</button>
  </div>;
  return <div className="discussion-layout">
    <div>
      {reading && <ReadingInspector conversationId={conversationId} sourceId={reading} passageId={passage} path={path} />}
      <Messages conversationId={conversationId} data={thread.data} path={path} ask={ask} retry={retry} />
    </div>
    <aside aria-label="Readings and takeaways">
      <Readings conversationId={conversationId} sources={thread.data.sources} path={path} addReading={addReading} />
      <Takeaways conversationId={conversationId} takeaways={thread.data.takeaways} save={saveTakeaway} />
    </aside>
  </div>;
}
