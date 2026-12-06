import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { inferRouterOutputs } from "@trpc/server";
import { useRef, useState, type FormEvent } from "react";
import type { AppRouter } from "../../server/router";
import { InteractiveWidget } from "../prototype/Widgets";
import { Panel } from "../prototype/ui";
import { ModelSelector } from "./ModelSelector";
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
  const modelOptions = trpc.discussion.models.queryOptions({ conversationId });
  const models = useQuery({ ...modelOptions, staleTime: 60_000 });
  const selectModel = useMutation(trpc.discussion.selectModel.mutationOptions({
    onSuccess: ({ selectedId }) => queryClient.setQueryData(modelOptions.queryKey, (catalog) =>
      catalog ? { ...catalog, selectedId } : catalog),
  }));
  const addReading = useMutation(trpc.discussion.addReading.mutationOptions({ onSuccess: refresh }));
  const ask = useMutation(trpc.discussion.ask.mutationOptions({
    onSettled: refresh,
    onError: (error) => {
      if (error.data?.code === "CONFLICT") void queryClient.invalidateQueries({ queryKey: modelOptions.queryKey });
    },
  }));
  const retry = useMutation(trpc.discussion.retry.mutationOptions({ onSettled: refresh }));
  const saveTakeaway = useMutation(trpc.discussion.saveTakeaway.mutationOptions({ onSuccess: refresh }));
  const thread = useQuery({
    ...options,
    refetchInterval: (query) => ask.isPending || retry.isPending || query.state.data?.turns.some((turn) => turn.status === "pending")
      ? 1000 : false,
  });
  return { thread, addReading, ask, retry, saveTakeaway, models, selectModel };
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

function LibraryPassage({ id, path }: { id: string; path: string }) {
  const trpc = useTRPC();
  const passage = useQuery(trpc.rag.passage.queryOptions(id, { retry: false }));
  return <Panel title={passage.data?.source.title ?? "Library passage"}>
    <a href={`#${path}`}>Close reading</a>
    {passage.isPending && <p role="status">Loading Library passage…</p>}
    {passage.isError && <p role="alert">Couldn’t open the Library passage.</p>}
    {passage.data && <>
      {passage.data.page && <p>Page {passage.data.page}</p>}
      {passage.data.heading && <p>{passage.data.heading}</p>}
      <blockquote className="reading-text">{passage.data.text}</blockquote>
      {passage.data.source.url && <a href={passage.data.source.url}>Open original article</a>}
    </>}
  </Panel>;
}

function useQuestionForm(conversationId: string, ask: ReturnType<typeof useDiscussion>["ask"], expectedModelId: string | undefined) {
  const lastAttempt = useRef<{ id: string; question: string; sourceId: string | null; useLibrary: boolean } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ask.isPending || !expectedModelId) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const question = String(data.get("question") ?? "").trim();
    const sourceId = String(data.get("source") ?? "") || null;
    const useLibrary = !data.has("skipLibrary");
    if (!question) return;
    if (lastAttempt.current?.question !== question || lastAttempt.current?.sourceId !== sourceId || lastAttempt.current?.useLibrary !== useLibrary) {
      lastAttempt.current = { id: crypto.randomUUID(), question, sourceId, useLibrary };
    }
    try {
      await ask.mutateAsync({ ...lastAttempt.current, conversationId, expectedModelId });
      const questionInput = form.elements.namedItem("question");
      if (questionInput instanceof HTMLTextAreaElement) questionInput.value = "";
      lastAttempt.current = null;
    } catch {
      // Keep the question and request ID so a lost response can be retried safely.
    }
  }
  return submit;
}

function Messages({ conversationId, data, path, ask, retry, models, selectModel }: {
  conversationId: string;
  data: Thread;
  path: string;
  ask: ReturnType<typeof useDiscussion>["ask"];
  retry: ReturnType<typeof useDiscussion>["retry"];
  models: ReturnType<typeof useDiscussion>["models"];
  selectModel: ReturnType<typeof useDiscussion>["selectModel"];
}) {
  const questionRef = useRef<HTMLTextAreaElement>(null);
  const busy = ask.isPending || retry.isPending || selectModel.isPending;
  const catalog = models.data;
  const selected = catalog?.selectedId ?? catalog?.defaultId;
  const ready = catalog?.models.some(({ id }) => id === selected) ?? false;
  const submit = useQuestionForm(conversationId, ask, selected);
  return <section className="panel chat-thread" aria-label="Conversation">
    {data.turns.length === 0 && <p>No messages yet.</p>}
    {data.turns.map((turn) => <article className="discussion-turn" key={turn.id}>
      <div className="chat-bubble chat-user" role="group" aria-label="Your message">
        <p className="reading-text">{turn.question}</p>
        {turn.sourceId && <p className="chat-model-id">{data.sources.find((source) => source.id === turn.sourceId)?.title}</p>}
      </div>
      {turn.status === "pending" && <p role="status">Preparing an answer…</p>}
      {turn.failure && <div className="actions">
        <p role="alert">{failureText[turn.failure]} Your question was saved.</p>
        <button disabled={retry.isPending} onClick={() => retry.mutate({
          conversationId, id: turn.id, attempt: turn.attempt,
        })}>Retry answer</button>
        <button disabled={busy} onClick={() => {
          const editor = questionRef.current;
          if (!editor) return;
          editor.value = turn.question;
          const source = editor.form?.elements.namedItem("source");
          if (source instanceof HTMLSelectElement) source.value = turn.sourceId ?? "";
          const skipLibrary = editor.form?.elements.namedItem("skipLibrary");
          if (skipLibrary instanceof HTMLInputElement) skipLibrary.checked = !turn.useLibrary;
          editor.focus();
        }}>Use question again</button>
      </div>}
      {turn.answer && <div className="chat-bubble chat-assistant" role="group" aria-label="Assistant reply">
        {turn.modelId && <p className="chat-model-id">{catalog?.models.find((entry) => entry.id === turn.modelId)?.name ?? turn.modelId}</p>}
        <p className="reading-text">{turn.answer.text}</p>
        {turn.answer.citations.length > 0 && <ul className="citation-list" aria-label="Citations">
          {turn.answer.citations.map((citation, index) => citation.startsWith("library:") ? <li key={citation}>
            <a href={`#${path}?passage=${encodeURIComponent(citation)}`}>Library passage {index + 1}</a>
          </li> : turn.sourceId && <li key={citation}>
            <a href={readingLink(path, turn.sourceId, citation)}>Passage {index + 1}</a>
          </li>)}
        </ul>}
        {turn.answer.libraryUnavailable && <p role="status">Library search was unavailable for this reply.</p>}
        {turn.answer.webSearchUnavailable && <p role="status">No web sources could be included in this answer.</p>}
        {turn.answer.webSources && turn.answer.webSources.length > 0 && <>
          <h4>Web search results</h4>
          <ul className="citation-list" aria-label="Web search results">
            {turn.answer.webSources.map(({ title, url }) => <li key={url}><a href={url}>{title}</a></li>)}
          </ul>
        </>}
        {turn.answer.widgets.map((widget, index) => <InteractiveWidget key={index} widget={widget} />)}
      </div>}
    </article>)}
    {retry.isError && <p role="alert">{retry.error.message} You can reuse the question with the current model.</p>}
    <form className="chat-composer" onSubmit={(event) => {
      if (busy || !ready) {
        event.preventDefault();
        return;
      }
      void submit(event);
    }}>
      <label className="sr-only" htmlFor="chat-question">Question</label>
      <textarea ref={questionRef} id="chat-question" name="question" placeholder="Ask a question…" required maxLength={2000}
        rows={2} readOnly={ask.isPending} onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (!busy && ready && event.currentTarget.value.trim()) event.currentTarget.form?.requestSubmit();
          }
        }} />
      <div className="chat-toolbar">
        <ModelSelector catalog={catalog} disabled={busy} error={selectModel.error?.message ?? models.error?.message}
          onSelect={(modelId) => selectModel.mutate({ conversationId, modelId })} reload={() => void models.refetch()} />
        <label className="sr-only" htmlFor="chat-reading">Reading for this question</label>
        <select id="chat-reading" name="source" disabled={ask.isPending}>
          <option value="">No reading</option>
          {data.sources.map((source) => <option value={source.id} key={source.id}>{source.title}</option>)}
        </select>
        <button className="primary" aria-label="Ask question" disabled={!ready || busy}>{ask.isPending ? "Sending…" : "Send"}</button>
      </div>
      {(catalog?.mode === "gateway" || data.libraryEnabled) && <details className="chat-context">
        <summary>Web search and context</summary>
        {catalog?.mode === "gateway" && <p>The model can search the web using your current question. Reading excerpts are used separately for the answer.</p>}
        {data.libraryEnabled && <label className="library-toggle">
          <input type="checkbox" name="skipLibrary" disabled={ask.isPending} /> Skip Library for this message
        </label>}
      </details>}
      {models.isError && <p role="alert">Couldn’t load models. <button type="button" onClick={() => void models.refetch()}>Try again</button></p>}
      {ask.isError && <p role="alert">{ask.error.message || "Couldn’t submit the question. Try again."}</p>}
    </form>
  </section>;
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
  const { thread, addReading, ask, retry, saveTakeaway, models, selectModel } = useDiscussion(conversationId);
  if (thread.isPending) return <p role="status">Loading messages…</p>;
  if (!thread.data) return <div className="actions">
    <p role="alert">Couldn’t load the discussion.</p>
    <button onClick={() => void thread.refetch()}>Try again</button>
  </div>;
  return <div className="discussion-layout">
    <div>
      {passage?.startsWith("library:") && <LibraryPassage id={passage.slice("library:".length)} path={path} />}
      {reading && <ReadingInspector conversationId={conversationId} sourceId={reading} passageId={passage} path={path} />}
      <Messages conversationId={conversationId} data={thread.data} path={path} ask={ask} retry={retry} models={models} selectModel={selectModel} />
    </div>
    <aside aria-label="Readings and takeaways">
      <Readings conversationId={conversationId} sources={thread.data.sources} path={path} addReading={addReading} />
      <p><a href="#/local/library">Add a searchable source to the Library</a></p>
      <Takeaways conversationId={conversationId} takeaways={thread.data.takeaways} save={saveTakeaway} />
    </aside>
  </div>;
}
