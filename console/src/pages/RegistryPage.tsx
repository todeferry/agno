import { useEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import type { AgentOsClient } from "../agentos";
import { Icon } from "../icons";
import { isRecord } from "../records";
import { registryItems, type RegistryItem } from "../studioAgents";

type Card = { key: string; title: string; chips: string[]; detail: string };

export function RegistryPage({ client }: { client: AgentOsClient }) {
  const [items, setItems] = useState<RegistryItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({
    Models: true,
    Tools: true,
    Functions: true,
    Databases: true,
    Knowledge: true,
    Learning: true,
    "Memory Managers": true,
    "Session Summary Managers": true,
  });
  const [details, setDetails] = useState<string | null>(null);
  const [showTools, setShowTools] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadRegistry(client)
      .then((next) => {
        if (!cancelled) setItems(next);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [client]);

  if (failed) return <p role="alert">Failed to load</p>;
  if (items == null) return <p className="muted">Loading</p>;

  const models = groupModels(items.filter((item) => item.type === "model"));
  const tools = items.filter((item) => item.type === "tool").map(toolCard);
  const functions = items.filter((item) => item.type === "function").map(namedCard);
  const databases = groupDatabases(items.filter((item) => item.type === "db"));
  const knowledge = items.filter((item) => item.type === "knowledge").map(namedCard);
  const learning = items.filter((item) => item.type === "learning").map(namedCard);
  const memory = items.filter((item) => item.type === "memory" || item.type === "memory_manager").map(namedCard);
  const summaries = items.filter((item) => item.type === "session_summary" || item.type === "session_summary_manager").map(namedCard);
  const visibleTools = showTools ? tools : tools.slice(0, 3);

  return (
    <div className="registry-page" aria-label="Registry">
      <h2>Registry</h2>
      <Fold title="Models" open={open.Models} onToggle={() => toggle(setOpen, "Models")}>
        <CardGrid cards={models} details={details} onDetails={setDetails} empty="No models found" />
      </Fold>
      <Fold title="Tools" open={open.Tools} onToggle={() => toggle(setOpen, "Tools")}>
        <CardGrid cards={visibleTools} details={details} onDetails={setDetails} empty="No tools found" />
        {tools.length > 3 ? (
          <button type="button" className="registry-more" onClick={() => setShowTools((value) => !value)}>
            {showTools ? "Show less" : "Show all"}
          </button>
        ) : null}
      </Fold>
      <Fold title="Functions" open={open.Functions} onToggle={() => toggle(setOpen, "Functions")}>
        <CardGrid cards={functions} details={details} onDetails={setDetails} empty="No functions found" />
      </Fold>
      <Fold title="Databases" open={open.Databases} onToggle={() => toggle(setOpen, "Databases")}>
        <CardGrid cards={databases} details={details} onDetails={setDetails} empty="No databases found" />
      </Fold>
      <Fold title="Knowledge" open={open.Knowledge} onToggle={() => toggle(setOpen, "Knowledge")}>
        <CardGrid cards={knowledge} details={details} onDetails={setDetails} empty="No knowledge found" />
      </Fold>
      {learning.length > 0 ? (
        <Fold title="Learning" open={open.Learning} onToggle={() => toggle(setOpen, "Learning")}>
          <CardGrid cards={learning} details={details} onDetails={setDetails} empty="No learning found" />
        </Fold>
      ) : null}
      <Fold title="Memory Managers" open={open["Memory Managers"]} onToggle={() => toggle(setOpen, "Memory Managers")}>
        <CardGrid cards={memory} details={details} onDetails={setDetails} empty="No memory managers found" />
      </Fold>
      <Fold title="Session Summary Managers" open={open["Session Summary Managers"]} onToggle={() => toggle(setOpen, "Session Summary Managers")}>
        <CardGrid cards={summaries} details={details} onDetails={setDetails} empty="No session summary managers found" />
      </Fold>
    </div>
  );
}

function Fold({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section className="registry-fold">
      <button type="button" className="fold-toggle" aria-expanded={open} onClick={onToggle}>
        <Icon name="chevron" />
        {title}
      </button>
      {open ? children : null}
    </section>
  );
}

function CardGrid({
  cards,
  details,
  onDetails,
  empty,
}: {
  cards: Card[];
  details: string | null;
  onDetails: (key: string | null) => void;
  empty: string;
}) {
  if (cards.length === 0) return <p className="registry-empty">{empty}</p>;
  return (
    <div className="registry-cards">
      {cards.map((card) => (
        <article key={card.key} className="registry-card">
          <header>
            <span className="registry-mark" aria-hidden="true">{card.title.slice(0, 1).toUpperCase()}</span>
            <strong>{card.title}</strong>
          </header>
          <div className="registry-chips">
            {card.chips.map((chip) => (
              <span key={chip}>{chip}</span>
            ))}
          </div>
          <button type="button" className="see-details" aria-expanded={details === card.key} onClick={() => onDetails(details === card.key ? null : card.key)}>
            See details
          </button>
          {details === card.key ? <pre>{card.detail}</pre> : null}
        </article>
      ))}
    </div>
  );
}

function toggle(setOpen: Dispatch<SetStateAction<Record<string, boolean>>>, title: string) {
  setOpen((current) => ({ ...current, [title]: !current[title] }));
}

function chip(value: string): string {
  return value.toUpperCase();
}

function groupModels(items: RegistryItem[]): Card[] {
  const groups = new Map<string, RegistryItem[]>();
  for (const item of items) {
    const provider = typeof item.metadata?.provider === "string" ? item.metadata.provider : "Model";
    groups.set(provider, [...(groups.get(provider) ?? []), item]);
  }
  return [...groups.entries()].map(([provider, group]) => ({
    key: `model:${provider}`,
    title: provider,
    chips: group.map((item) => chip(typeof item.metadata?.model_id === "string" ? item.metadata.model_id : item.name)),
    detail: JSON.stringify(group.map((item) => item.metadata ?? {}), null, 2),
  }));
}

function toolCard(item: RegistryItem): Card {
  const functions = Array.isArray(item.metadata?.functions) ? item.metadata.functions.filter(isRecord) : [];
  const names = functions.flatMap((fn) => (typeof fn.name === "string" ? [chip(fn.name)] : []));
  const shown = names.slice(0, 3);
  if (names.length > 3) shown.push(`+${names.length - 3}`);
  return { key: `tool:${item.name}`, title: item.name, chips: shown, detail: JSON.stringify(item.metadata ?? {}, null, 2) };
}

function namedCard(item: RegistryItem): Card {
  return { key: `${item.type}:${item.name}`, title: item.name, chips: [chip(item.name)], detail: JSON.stringify(item.metadata ?? {}, null, 2) };
}

function groupDatabases(items: RegistryItem[]): Card[] {
  const groups = new Map<string, RegistryItem[]>();
  for (const item of items) {
    const classPath = typeof item.metadata?.class_path === "string" ? item.metadata.class_path : "";
    const engine = /postgres/i.test(classPath) ? "Postgres" : "Database";
    groups.set(engine, [...(groups.get(engine) ?? []), item]);
  }
  return [...groups.entries()].map(([engine, group]) => ({
    key: `db:${engine}`,
    title: engine,
    chips: group.map((item) => chip(item.name)),
    detail: JSON.stringify(group.map((item) => item.metadata ?? {}), null, 2),
  }));
}

async function loadRegistry(client: AgentOsClient): Promise<RegistryItem[]> {
  const items: RegistryItem[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const body = await client.get(`/registry?limit=100&page=${page}`);
    items.push(...registryItems(body));
    const total = isRecord(body) && isRecord(body.meta) && typeof body.meta.total_pages === "number" ? body.meta.total_pages : 1;
    if (page >= total) break;
  }
  return items;
}
