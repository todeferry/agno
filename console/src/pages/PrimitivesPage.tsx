import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Discovery } from "../discovery";
import { Icon } from "../icons";
import type { Target } from "../records";

export function PrimitivesPage({
  discovery,
  kind,
}: {
  discovery: Discovery;
  kind: "all" | "agent" | "team" | "workflow";
}) {
  const agents = kind === "all" || kind === "agent" ? discovery.agents : [];
  const teams = kind === "all" || kind === "team" ? discovery.teams : [];
  const workflows = kind === "all" || kind === "workflow" ? discovery.workflows : [];
  const title = kind === "agent" ? "Agents" : kind === "team" ? "Teams" : kind === "workflow" ? "Workflows" : "Primitives";

  return (
    <div className="primitives" aria-label="Primitives">
      <div className="page-head">
        <h1>{title}</h1>
        <label className="view-select">
          View:
          <select aria-label="View" defaultValue="all">
            <option value="all">All</option>
          </select>
        </label>
      </div>
      {agents.length > 0 ? <Group title="Agents" items={agents} /> : null}
      {teams.length > 0 ? <Group title="Teams" items={teams} /> : null}
      {kind === "workflow" || kind === "all" ? (
        <Section title="Workflows">
          {workflows.length === 0 ? (
            <p className="muted">
              <strong>No workflows available</strong>
              <br />
              Create one to see it listed here.
            </p>
          ) : (
            <CardList items={workflows} />
          )}
        </Section>
      ) : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="primitive-group">
      <button type="button" className="group-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Icon name="chevron" />
        <h2>{title}</h2>
      </button>
      {open ? children : null}
    </section>
  );
}

function Group({ title, items }: { title: string; items: Target[] }) {
  return (
    <Section title={title}>
      <CardList items={items} />
    </Section>
  );
}

function CardList({ items }: { items: Target[] }) {
  return (
    <div className="primitive-list">
      {items.map((item) => (
        <article key={`${item.kind}:${item.id}`}>
          <header>
            <span className="mark" aria-hidden="true" />
            <h3>{item.name}</h3>
            {item.model ? <span className="model-chip"><span>{item.model}</span></span> : null}
          </header>
          <p className="muted">{item.description ?? item.id}</p>
          <div className="row-actions">
            <Link className="is-chat" to={`/chat?target=${item.kind}:${item.id}`}>Chat</Link>
            <Link className="is-config" to={item.kind === "team" ? "/studio/teams" : item.kind === "workflow" ? "/studio/workflows" : "/studio/agents"}>
              Config
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}
