import { useState } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../server/router";

export type ConversationModels = inferRouterOutputs<AppRouter>["discussion"]["models"];

const currency = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 4,
});

function price(value: number | null) {
  return value === null ? "Unlisted" : currency.format(value);
}

const topModels = [
  ["google/gemini-2.5-flash-lite", "Low-cost everyday questions"],
  ["google/gemini-2.5-flash", "General chat and reasoning"],
  ["google/gemini-2.5-pro", "Detailed technical analysis"],
  ["openai/gpt-6-sol", "Coding and systems reasoning"],
] as const;

export function ModelSelector({ catalog, disabled, error, onSelect, reload }: {
  catalog: ConversationModels | undefined;
  disabled: boolean;
  error: string | undefined;
  onSelect: (id: string | null) => void;
  reload: () => void;
}) {
  const [search, setSearch] = useState("");
  const activeId = catalog?.selectedId ?? catalog?.defaultId;
  const active = catalog?.models.find((entry) => entry.id === activeId);
  const needle = search.trim().toLowerCase();
  const options = catalog?.models.filter((entry) => entry.id === activeId ||
    `${entry.name} ${entry.id}`.toLowerCase().includes(needle)) ?? [];

  const quick = catalog?.mode === "fixture"
    ? catalog.models.map((entry) => ({ ...entry, use: entry.reasoning ? "Try the reasoning fixture" : "Try the default fixture" }))
    : topModels.flatMap(([id, use]) => {
      const entry = catalog?.models.find((model) => model.id === id);
      return entry ? [{ ...entry, use }] : [];
    });

  return <details className="chat-model">
    <summary>{active?.name ?? (catalog ? "Choose model" : "Model")} <span aria-hidden="true">⌄</span></summary>
    <div className="chat-model-panel">
      {catalog?.status === "unavailable" ? <>
        <p role="status">The Gateway catalog is temporarily unavailable.</p>
        <button type="button" onClick={reload}>Refresh models</button>
      </> : catalog && <>
        <h3>Top models</h3>
        <div className="chat-quick-models">
          {quick.map((entry) => <button type="button" key={entry.id} disabled={disabled}
            aria-pressed={entry.id === activeId} onClick={() => onSelect(entry.id === catalog.defaultId ? null : entry.id)}>
            <strong>{entry.name}</strong>
            <small>{entry.id === catalog.defaultId ? "App default" : entry.use}</small>
          </button>)}
        </div>
        {catalog.selectedId && catalog.selectedId !== catalog.defaultId && <button type="button" disabled={disabled} onClick={() => onSelect(null)}>
          Use app default
        </button>}
        {!active && <p role="alert">Choose a currently available model to send a message.</p>}
        {catalog.status === "cached" && <p role="status">Using the last available catalog.</p>}
        <details className="chat-model-advanced">
          <summary>Advanced</summary>
        {catalog.models.length > 10 && <label>Find a model
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>}
        <label htmlFor="conversation-model">Conversation model</label>
        <select id="conversation-model" disabled={disabled} value={catalog.selectedId ?? ""}
          onChange={(event) => onSelect(event.target.value || null)}>
          <option value="">App default · {catalog.models.find((entry) => entry.id === catalog.defaultId)?.name ?? catalog.defaultId}</option>
          {catalog.selectedId && !active && <option value={catalog.selectedId} disabled>{catalog.selectedId} · unavailable</option>}
          {options.map((entry) => <option key={entry.id} value={entry.id}>{entry.name} · {entry.id}</option>)}
        </select>
        {active && <>
          <p className="chat-model-id">{active.id}</p>
          <div className="chat-model-badges">
            {active.reasoning && <span>Reasoning supported</span>}
            {active.contextTokens !== null && <span>{active.contextTokens.toLocaleString()} token context</span>}
          </div>
          {catalog.mode === "gateway" ? <>
            <dl className="chat-model-prices">
              <div><dt>Input</dt><dd>{price(active.inputPerMillion)}</dd></div>
              <div><dt>Output</dt><dd>{price(active.outputPerMillion)}</dd></div>
            </dl>
            <p>Base Gateway rates in USD per 1M tokens. Search may incur a separate fee.</p>
          </> : <p>Fixture mode · no model charges</p>}
          {active.description && <p>{active.description}</p>}
        </>}
        </details>
      </>}
      {error && <p role="alert">{error}</p>}
    </div>
  </details>;
}
