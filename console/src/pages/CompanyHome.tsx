import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { AgentOsClient } from "../agentos";
import { isRecord, listRecords, recordTitle } from "../records";

function managerFrom(body: unknown): { id: string; name: string; prompts: string[] } {
  if (!isRecord(body) || !isRecord(body.manifest)) return { id: "", name: "", prompts: [] };
  const found = Object.entries(body.manifest).find(([, value]) => isRecord(value) && Array.isArray(value.quick_prompts));
  if (!found || !isRecord(found[1]) || !Array.isArray(found[1].quick_prompts)) return { id: "", name: "", prompts: [] };
  const prompts = found[1].quick_prompts.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
  const agents = Array.isArray(body.agents) ? body.agents : [];
  const match = agents.find((agent) => isRecord(agent) && agent.id === found[0]);
  const name = isRecord(match) && typeof match.name === "string" && match.name.trim() ? match.name : found[0];
  return { id: found[0], name, prompts };
}

function routineCount(productId: string, routines: Record<string, unknown>[]): number {
  return routines.filter((routine) => {
    const name = typeof routine.name === "string" ? routine.name : "";
    return name === productId || name.startsWith(`${productId}.`);
  }).length;
}

export function CompanyHome({
  client,
  routines,
  busy,
  onToggle,
}: {
  client: AgentOsClient;
  routines: Record<string, unknown>[];
  busy: boolean;
  onToggle: (record: Record<string, unknown>) => void;
}) {
  const [products, setProducts] = useState<Record<string, unknown>[]>([]);
  const [prompts, setPrompts] = useState<string[]>([]);
  const [managerId, setManagerId] = useState("");
  const [managerName, setManagerName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [sessions, setSessions] = useState<Record<string, unknown>[]>([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let cancelled = false;
    client.get("/company/products").then(
      (body) => {
        if (!cancelled) setProducts(listRecords(body));
      },
      () => {
        if (!cancelled) setProducts([]);
      },
    );
    client.get("/config").then(
      (body) => {
        if (cancelled) return;
        const manager = managerFrom(body);
        setPrompts(manager.prompts);
        setManagerId(manager.id);
        setManagerName(manager.name);
      },
      () => {
        if (!cancelled) setPrompts([]);
      },
    );
    client.get("/sessions?type=agent&component_id=company-manager-internal&limit=5").then(
      (body) => {
        if (!cancelled) setSessions(listRecords(body).slice(0, 3));
      },
      () => {
        if (!cancelled) setSessions([]);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client]);

  const visible = showAll ? prompts : prompts.slice(0, 3);

  async function removeProduct(id: string, name: string) {
    if (!window.confirm(`Delete ${name}?`)) return;
    await client.delete(`/company/products/${encodeURIComponent(id)}`);
    setProducts((current) => current.filter((product) => (typeof product.id === "string" ? product.id : recordTitle(product)) !== id));
    setEditing(null);
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const purpose = String(data.get("purpose") ?? "").trim();
    if (!name) return;
    const updated = await client.patchJson(`/company/products/${encodeURIComponent(id)}`, { name, purpose: purpose || null });
    setProducts((current) => current.map((product) => (typeof product.id === "string" && product.id === id && isRecord(updated) ? { ...product, ...updated } : product)));
    setEditing(null);
  }

  return (
    <section className="company-home" aria-label="Overview">
      <h2>Welcome back, what do you want to build today?</h2>
      {prompts.length > 0 ? (
        <div className="company-prompts">
          <p className="muted">{managerName || "OS Manager"}</p>
          {prompts.length > 3 ? (
            <button type="button" className="show-all" onClick={() => setShowAll((open) => !open)}>
              {showAll ? "Close" : "Show all"}
            </button>
          ) : null}
          <div className="suggestions">
            {visible.map((prompt) => (
              managerId ? (
                <Link key={prompt} to={`/chat?target=agent:${encodeURIComponent(managerId)}&draft=${encodeURIComponent(prompt)}`}>{prompt}</Link>
              ) : (
                <p key={prompt}>{prompt}</p>
              )
            ))}
          </div>
        </div>
      ) : null}
      {sessions.length > 0 ? (
        <ul className="company-recents">
          {sessions.map((session) => (
            <li key={recordTitle(session)}>
              <span>{recordTitle(session)}</span>
              <em>{typeof session.updated_at === "string" ? session.updated_at.slice(0, 10) : ""}</em>
            </li>
          ))}
        </ul>
      ) : null}
      {products.length > 0 ? <h3>Active products</h3> : null}
      <div className="product-grid">
        {products.map((product) => {
          const id = typeof product.id === "string" ? product.id : recordTitle(product);
          const count = routineCount(id, routines);
          return (
            <article key={id}>
              <h3>{recordTitle(product)}</h3>
              <p>{typeof product.purpose === "string" ? product.purpose : ""}</p>
              <p className="muted">{count === 1 ? "1 Routine" : `${count} Routines`}</p>
              <div className="agent-card-actions">
                <Link to={`/company/projects?product=${encodeURIComponent(id)}`}>Open</Link>
                <button type="button" disabled={busy} onClick={() => void removeProduct(id, recordTitle(product))}>Delete</button>
                <button type="button" disabled={busy} onClick={() => setEditing(editing === id ? null : id)}>Edit</button>
              </div>
              {editing === id ? (
                <form onSubmit={(event) => void saveProduct(event, id)}>
                  <input name="name" aria-label={`Name ${recordTitle(product)}`} defaultValue={recordTitle(product)} />
                  <input name="purpose" aria-label={`Purpose ${recordTitle(product)}`} defaultValue={typeof product.purpose === "string" ? product.purpose : ""} />
                  <button type="submit" disabled={busy}>Save</button>
                </form>
              ) : null}
            </article>
          );
        })}
      </div>
      <h3>Routines</h3>
      {routines.length === 0 ? <p className="muted">No records</p> : (
        <ul className="routine-list">
          {routines.map((routine) => {
            const name = recordTitle(routine);
            return (
              <li key={typeof routine.id === "string" ? routine.id : name}>
                <span>{name}</span>
                {typeof routine.enabled === "boolean" ? <em className="pill">{routine.enabled ? "Enabled" : "Disabled"}</em> : null}
                <button type="button" disabled={busy} onClick={() => onToggle(routine)}>
                  {routine.enabled === true ? "Disable" : "Enable"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
