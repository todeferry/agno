import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { AgentOsClient } from "../agentos";
import { Icon } from "../icons";
import { studioAgents, type StudioAgent } from "../studioAgents";

export type StudioSample = { name: string; description: string; version: string; draft?: boolean };

type Kind = "agent" | "team" | "workflow";

const PLURAL: Record<Kind, string> = { agent: "agents", team: "teams", workflow: "workflows" };

export function StudioCatalog({
  client,
  kind,
  label,
  createLabel,
  emptyCopy,
  unpublished,
  docs,
  samples,
}: {
  client: AgentOsClient;
  kind: Kind;
  label: string;
  createLabel: string;
  emptyCopy: string;
  unpublished: string;
  docs: string;
  samples: StudioSample[];
}) {
  const [items, setItems] = useState<StudioAgent[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const base = `/studio/${PLURAL[kind]}`;

  useEffect(() => {
    let cancelled = false;
    loadCatalog(client, kind)
      .then((next) => {
        if (!cancelled) setItems(next);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [client, kind, reloadKey]);

  async function archive(item: StudioAgent) {
    if (!window.confirm(`Archive ${item.name}? Its id and version history stay reserved.`)) return;
    await client.delete(`/components/${encodeURIComponent(item.id)}`);
    setReloadKey((value) => value + 1);
  }

  if (failed) return <p role="alert">Failed to load</p>;
  if (items == null) return <p className="muted">Loading</p>;

  return (
    <div className="studio-screen" aria-label={label}>
      {items.length === 0 ? (
        <EmptyStudio createLabel={createLabel} emptyCopy={emptyCopy} unpublished={unpublished} docs={docs} samples={samples} base={base} />
      ) : (
        <CatalogList items={items} kind={kind} createLabel={createLabel} unpublished={unpublished} base={base} onArchive={archive} />
      )}
    </div>
  );
}

async function loadCatalog(client: AgentOsClient, kind: Kind): Promise<StudioAgent[]> {
  const collected: StudioAgent[] = [];
  for (let page = 1; page <= 5; page += 1) {
    const body = await client.get(`/components?component_type=${kind}&limit=100&page=${page}`);
    collected.push(...studioAgents(body));
    const meta = body && typeof body === "object" && "meta" in body ? (body as { meta?: { total_pages?: number } }).meta : undefined;
    if (!meta?.total_pages || page >= meta.total_pages) break;
  }
  return collected;
}

function EmptyStudio({
  createLabel,
  emptyCopy,
  unpublished,
  docs,
  samples,
  base,
}: {
  createLabel: string;
  emptyCopy: string;
  unpublished: string;
  docs: string;
  samples: StudioSample[];
  base: string;
}) {
  return (
    <div className="studio-empty">
      <div className="studio-ghost" aria-hidden="true">
        {samples.map((item) => (
          <SampleCard key={item.name} item={item} unpublished={unpublished} />
        ))}
      </div>
      <div className="studio-hero">
        <div className="studio-marks" aria-hidden="true">
          <span className="studio-mark is-dark">
            <svg viewBox="0 0 24 24"><path d="M8.5 12a7 7 0 0 1 7-7" /><path d="M6 12a9.5 9.5 0 0 1 9.5-9.5" /><circle cx="12" cy="12" r="1.4" /></svg>
          </span>
          <span className="studio-mark is-brand">
            <svg viewBox="0 0 24 24"><circle cx="9" cy="10" r="1" /><circle cx="15" cy="10" r="1" /><path d="M8.5 15c1.2 1.2 5.8 1.2 7 0" /></svg>
          </span>
        </div>
        <h2>AgentOS Studio</h2>
        <p>{emptyCopy}</p>
        <div className="studio-hero-actions">
          <Link className="btn-dark" to={`${base}/create`}><Icon name="plus" /> {createLabel}</Link>
          <a className="btn-soft" href={docs} target="_blank" rel="noreferrer">
            Learn more
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></svg>
          </a>
        </div>
      </div>
    </div>
  );
}

function CatalogList({
  items,
  kind,
  createLabel,
  unpublished,
  base,
  onArchive,
}: {
  items: StudioAgent[];
  kind: Kind;
  createLabel: string;
  unpublished: string;
  base: string;
  onArchive: (item: StudioAgent) => void;
}) {
  return (
    <div className="studio-list">
      <div className="studio-list-head">
        <Link className="btn-dark" to={`${base}/create`}><Icon name="plus" /> {createLabel}</Link>
      </div>
      {items.map((item) => (
        <article key={item.id} className="agent-card">
          <header>
            <span className="agent-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24"><circle cx="9" cy="10" r="1" /><circle cx="15" cy="10" r="1" /><path d="M8.5 15c1.2 1.2 5.8 1.2 7 0" /></svg>
            </span>
            <h2>{item.name}</h2>
            <Link className="open-icon" to={`${base}/edit?id=${encodeURIComponent(item.id)}`} aria-label={`Open ${item.name}`}>
              <Icon name="chevron" />
            </Link>
          </header>
          <p className="field-label">Description</p>
          <p>{item.description || "No description"}</p>
          {item.currentVersion == null ? (
            <>
              <p className="field-label">Draft</p>
              <p className="muted">{unpublished}</p>
            </>
          ) : (
            <>
              <p className="field-label">Current Version</p>
              <p>{item.currentVersion}</p>
            </>
          )}
          <div className="agent-card-actions">
            {item.currentVersion == null ? (
              <button type="button" disabled>Chat</button>
            ) : (
              <Link to={`/chat?target=${kind}:${encodeURIComponent(item.id)}`}>Chat</Link>
            )}
            <Link to={`${base}/edit?id=${encodeURIComponent(item.id)}`}>Edit</Link>
            <button type="button" className="agent-archive" onClick={() => onArchive(item)}>Archive</button>
          </div>
        </article>
      ))}
    </div>
  );
}

function SampleCard({ item, unpublished }: { item: StudioSample; unpublished: string }) {
  return (
    <article className="agent-card">
      <header>
        <span className="agent-badge"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" /></svg></span>
        <h2>{item.name}</h2>
      </header>
      <p className="field-label">Description</p>
      <p>{item.description}</p>
      <p className="field-label">{item.draft ? "Draft" : "Current Version"}</p>
      <p>{item.draft ? unpublished : item.version}</p>
      <div className="agent-card-actions">
        <span>Chat</span>
        <span>Edit</span>
      </div>
    </article>
  );
}
