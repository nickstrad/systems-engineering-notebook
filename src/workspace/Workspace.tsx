import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, type FormEvent } from "react";
import { Action, go, Heading, Panel, readForm } from "../prototype/ui";
import { useTRPC } from "./api";
import { Discussion } from "./Discussion";
import { Investigation, InvestigationLink } from "./Investigation";

export const localWorkspacePath = "/local/workspace";

function threadPath(id: string) {
  return `${localWorkspacePath}/${id}`;
}

function useWorkspace() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const conversations = useQuery(trpc.conversations.list.queryOptions());
  const lastAttempt = useRef<{ id: string; title: string } | null>(null);
  const creation = useMutation(trpc.conversations.create.mutationOptions({
    onSuccess(conversation) {
      queryClient.setQueryData(trpc.conversations.get.queryKey({ id: conversation.id }), conversation);
      void queryClient.invalidateQueries({ queryKey: trpc.conversations.list.queryKey() });
      go(threadPath(conversation.id));
    },
  }));

  function createConversation(event: FormEvent<HTMLFormElement>) {
    const title = readForm(event)("title");
    if (!title || creation.isPending) return;
    if (lastAttempt.current?.title !== title) lastAttempt.current = { id: crypto.randomUUID(), title };
    creation.mutate(lastAttempt.current);
  }

  return { conversations, creation, createConversation };
}

function WorkspaceView({ conversations, creation, createConversation }: ReturnType<typeof useWorkspace>) {
  return <>
    <Heading title="Local workspace">Start a conversation or resume one saved on this computer.</Heading>
    <div className="workspace-columns">
      <Panel title="New conversation">
        <form className="form" onSubmit={createConversation}>
          <label>Title<input name="title" required maxLength={120} /></label>
          <button className="primary" disabled={creation.isPending}>
            {creation.isPending ? "Creating…" : "Create conversation"}
          </button>
          {creation.isError && <p role="alert">Couldn’t create the conversation. Try again.</p>}
        </form>
      </Panel>
      <Panel title="Saved conversations">
        {conversations.isPending && <p role="status">Loading conversations…</p>}
        {conversations.isError && <div className="actions">
          <p role="alert">Couldn’t load conversations.</p>
          <button onClick={() => void conversations.refetch()}>Try again</button>
        </div>}
        {conversations.data?.length === 0 && <p>No conversations yet.</p>}
        {!!conversations.data?.length && <ul className="conversation-list">
          {conversations.data.map((conversation) => <li key={conversation.id}>
            <a href={`#${threadPath(conversation.id)}`}>{conversation.title}</a>
          </li>)}
        </ul>}
      </Panel>
    </div>
  </>;
}

export function LocalWorkspace() {
  return <WorkspaceView {...useWorkspace()} />;
}

function useLocalConversation(id: string) {
  const trpc = useTRPC();
  return useQuery(trpc.conversations.get.queryOptions({ id }, {
    retry: (failureCount, error) => {
      const code = error.data?.code;
      return code !== "NOT_FOUND" && code !== "BAD_REQUEST" && failureCount < 2;
    },
  }));
}

type ConversationLocation = { reading?: string; passage?: string; item?: string };

function ConversationView({ conversation, reading, passage, item }: ConversationLocation & {
  conversation: ReturnType<typeof useLocalConversation>;
}) {
  const code = conversation.error?.data?.code;
  const missing = code === "NOT_FOUND" || code === "BAD_REQUEST";
  if (conversation.data && item) return <Investigation conversationId={conversation.data.id}
    path={threadPath(conversation.data.id)} title={conversation.data.title} view={item} />;
  return <>
    <div className="actions"><a href={`#${localWorkspacePath}`}>All conversations</a></div>
    {conversation.isPending && <Heading title="Loading conversation…" />}
    {missing && <Heading title="Conversation unavailable">This conversation could not be found in the local workspace.</Heading>}
    {conversation.isError && !missing && <>
      <Heading title="Couldn’t load the conversation" />
      <button onClick={() => void conversation.refetch()}>Try again</button>
    </>}
    {conversation.data && <>
      <Heading title={conversation.data.title} />
      <InvestigationLink conversationId={conversation.data.id} path={threadPath(conversation.data.id)} />
      <Discussion key={conversation.data.id} conversationId={conversation.data.id}
        path={threadPath(conversation.data.id)} reading={reading} passage={passage} />
    </>}
  </>;
}

export function LocalConversation({ id, ...readingLocation }: { id: string } & ConversationLocation) {
  return <ConversationView conversation={useLocalConversation(id)} {...readingLocation} />;
}
