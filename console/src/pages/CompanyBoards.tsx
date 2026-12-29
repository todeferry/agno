import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { AgentOsClient } from "../agentos";
import { isRecord, listRecords, recordId, recordTitle } from "../records";

type Row = Record<string, unknown>;

const TASK_LABELS: Array<[string, string]> = [
  ["backlog", "Backlog"],
  ["ready", "To do"],
  ["in_progress", "In progress"],
  ["in_review", "In review"],
  ["done", "Done"],
];

const PROJECT_SAMPLES = [
  { product: "SDK", name: "Q4 release", outcome: "Ship streaming tools and the new memory API" },
  { product: "SDK", name: "Memory API v2", outcome: "Agents recall across sessions in under 50ms" },
  { product: "Documentation", name: "Company guides", outcome: "Every Company feature has a guide" },
  { product: "AgentOS UI", name: "Onboarding refresh", outcome: "New users reach their first run in five minutes" },
];

export function ProductsPage({ client }: { client: AgentOsClient }) {
  const [records, setRecords] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [editor, setEditor] = useState<Row | null | "new">(null);
  const [busy, setBusy] = useState(false);

  async function reload() {
    const body = await client.get("/company/products");
    setRecords(listRecords(body));
  }

  useEffect(() => {
    let cancelled = false;
    client.get("/company/products").then(
      (body) => {
        if (!cancelled) setRecords(listRecords(body));
      },
      () => {
        if (!cancelled) setFailed("Failed to load");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client]);

  const shown = useMemo(() => {
    const rows = [...(records ?? [])];
    rows.sort((left, right) => stamp(left) - stamp(right));
    if (sort === "newest") rows.reverse();
    return rows;
  }, [records, sort]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const purpose = String(data.get("purpose") ?? "").trim();
    if (!name) return;
    setBusy(true);
    setFailed("");
    try {
      if (editor && editor !== "new") {
        const id = recordId(editor);
        await client.patchJson(`/company/products/${encodeURIComponent(id)}`, { name, purpose: purpose || null });
      } else {
        await client.postJson("/company/products", { name, purpose: purpose || null });
      }
      setEditor(null);
      await reload();
    } catch {
      setFailed("Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function remove(record: Row) {
    const id = recordId(record);
    if (!id || !window.confirm(`Delete ${recordTitle(record)}?`)) return;
    setBusy(true);
    try {
      await client.delete(`/company/products/${encodeURIComponent(id)}`);
      await reload();
    } catch {
      setFailed("Delete failed");
    } finally {
      setBusy(false);
    }
  }

  if (failed && records == null) return <p role="alert">{failed}</p>;
  if (records == null) return <p className="muted">Loading</p>;

  return (
    <section className="data-page" aria-label="Products">
      <div className="list-head">
        <h2>Products</h2>
        <label className="view-select">
          <span>Sort by:</span>
          <select aria-label="Sort by" value={sort} onChange={(event) => setSort(event.target.value === "oldest" ? "oldest" : "newest")}>
            <option value="newest">Created newest</option>
            <option value="oldest">Created oldest</option>
          </select>
        </label>
        <button type="button" className="btn-dark" onClick={() => setEditor("new")}>New product</button>
      </div>
      <p className="muted">{shown.length} {shown.length === 1 ? "product" : "products"}</p>
      {failed ? <p role="alert">{failed}</p> : null}
      {shown.length === 0 ? <p className="muted">No products yet.</p> : (
        <ul className="product-grid">
          {shown.map((record) => {
            const id = recordId(record);
            const routines = routineCount(record);
            return (
              <li key={id || recordTitle(record)} className="product-card">
                <strong>{recordTitle(record)}</strong>
                <p>{text(record.purpose)}</p>
                <em>{routines === 1 ? "1 Routine" : `${routines} Routines`}</em>
                <div className="agent-card-actions">
                  <Link to={`/company/projects?product=${encodeURIComponent(id)}`}>Open</Link>
                  <button type="button" disabled={busy} onClick={() => remove(record)}>Delete</button>
                  <button type="button" disabled={busy} onClick={() => setEditor(record)}>Edit</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {editor ? (
        <Dialog title={editor === "new" ? "New product" : "Edit product"} onClose={() => setEditor(null)}>
          <form onSubmit={(event) => void save(event)}>
            <label>
              Name
              <input name="name" aria-label="PRODUCT NAME" defaultValue={editor === "new" ? "" : recordTitle(editor)} required />
            </label>
            <label>
              Purpose
              <textarea name="purpose" aria-label="PURPOSE" defaultValue={editor === "new" ? "" : text(editor.purpose)} rows={3} />
            </label>
            <div className="agent-card-actions">
              <button type="button" className="btn-soft" onClick={() => setEditor(null)}>Cancel</button>
              <button type="submit" className="btn-dark" disabled={busy}>{editor === "new" ? "Create" : "Save"}</button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </section>
  );
}

export function ProjectsPage({ client }: { client: AgentOsClient }) {
  const [params] = useSearchParams();
  const productFilter = params.get("product") ?? "";
  const [projects, setProjects] = useState<Row[] | null>(null);
  const [products, setProducts] = useState<Row[]>([]);
  const [failed, setFailed] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function reload() {
    const [projectBody, productBody] = await Promise.all([client.get("/company/projects"), client.get("/company/products")]);
    setProjects(listRecords(projectBody));
    setProducts(listRecords(productBody));
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([client.get("/company/projects"), client.get("/company/products")]).then(
      ([projectBody, productBody]) => {
        if (cancelled) return;
        setProjects(listRecords(projectBody));
        setProducts(listRecords(productBody));
      },
      () => {
        if (!cancelled) setFailed("Failed to load");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const productId = String(data.get("product_id") ?? "");
    const outcome = String(data.get("outcome") ?? "").trim();
    const date = String(data.get("target_date") ?? "");
    if (!name || !productId) return;
    setBusy(true);
    setFailed("");
    try {
      await client.postJson("/company/projects", {
        product_id: productId,
        name,
        outcome: outcome || null,
        target_date: date ? Math.floor(Date.parse(`${date}T00:00:00Z`) / 1000) : null,
      });
      setOpen(false);
      await reload();
    } catch {
      setFailed("Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function remove(record: Row) {
    const id = recordId(record);
    if (!id || !window.confirm(`Delete ${recordTitle(record)}?`)) return;
    await client.delete(`/company/projects/${encodeURIComponent(id)}`);
    await reload();
  }

  if (failed && projects == null) return <p role="alert">{failed}</p>;
  if (projects == null) return <p className="muted">Loading</p>;
  const visible = productFilter ? projects.filter((project) => project.product_id === productFilter) : projects;
  const names = new Map(products.map((product) => [recordId(product), recordTitle(product)]));

  if (visible.length === 0) {
    return (
      <section className="data-page company-empty" aria-label="Projects">
        <div className="studio-ghost" aria-hidden="true">
          {PROJECT_SAMPLES.map((sample) => (
            <article key={sample.name} className="product-card">
              <span className="muted">{sample.product}</span>
              <strong>{sample.name}</strong>
              <em className="pill">Active</em>
              <p>{sample.outcome}</p>
            </article>
          ))}
        </div>
        <div className="studio-hero">
          <h2>AgentOS Company</h2>
          <p>A project is a piece of a product's work, broken into tasks. Create one to get started.</p>
          <button type="button" className="btn-dark" onClick={() => setOpen(true)}>New project</button>
        </div>
        {open ? <ProjectDialog products={products} busy={busy} failed={failed} onClose={() => setOpen(false)} onSubmit={save} /> : null}
      </section>
    );
  }

  const groups = new Map<string, Row[]>();
  for (const project of visible) {
    const key = typeof project.product_id === "string" ? project.product_id : "";
    groups.set(key, [...(groups.get(key) ?? []), project]);
  }

  return (
    <section className="data-page" aria-label="Projects">
      <div className="list-head">
        <h2>Projects</h2>
        <button type="button" className="btn-dark" onClick={() => setOpen(true)}>New project</button>
      </div>
      {failed ? <p role="alert">{failed}</p> : null}
      {[...groups.entries()].map(([productId, rows]) => (
        <div key={productId || "none"}>
          <h3>{names.get(productId) || productId || "Product"}</h3>
          <ul className="product-grid">
            {rows.map((record) => {
              const id = recordId(record);
              return (
                <li key={id || recordTitle(record)} className="product-card">
                  <strong>{recordTitle(record)}</strong>
                  {typeof record.status === "string" ? <em className="pill">{record.status}</em> : null}
                  <p>{text(record.outcome)}</p>
                  <p className="task-counts">
                    {taskCounts(record).map((item) => (
                      <span key={item.label}>{item.count} {item.label}</span>
                    ))}
                  </p>
                  <div className="agent-card-actions">
                    <Link to={`/company/tasks?project=${encodeURIComponent(id)}`}>Open</Link>
                    <button type="button" onClick={() => void remove(record)}>Delete</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {open ? <ProjectDialog products={products} busy={busy} failed={failed} onClose={() => setOpen(false)} onSubmit={save} /> : null}
    </section>
  );
}

export function TasksPage({ client }: { client: AgentOsClient }) {
  const [params] = useSearchParams();
  const projectFilter = params.get("project") ?? "";
  const [tasks, setTasks] = useState<Row[] | null>(null);
  const [products, setProducts] = useState<Row[]>([]);
  const [projects, setProjects] = useState<Row[]>([]);
  const [failed, setFailed] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function reload() {
    const [taskBody, productBody, projectBody] = await Promise.all([
      client.get("/company/tasks"),
      client.get("/company/products"),
      client.get("/company/projects"),
    ]);
    setTasks(listRecords(taskBody));
    setProducts(listRecords(productBody));
    setProjects(listRecords(projectBody));
  }

  useEffect(() => {
    let cancelled = false;
    reload().catch(() => {
      if (!cancelled) setFailed("Failed to load");
    });
    return () => {
      cancelled = true;
    };
  }, [client]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    const productId = String(data.get("product_id") ?? "");
    const projectId = String(data.get("project_id") ?? "");
    const brief = String(data.get("brief") ?? "").trim();
    if (!title || !productId || !projectId) return;
    setBusy(true);
    setFailed("");
    try {
      await client.postJson("/company/tasks", {
        product_id: productId,
        project_id: projectId,
        title,
        brief: brief || null,
      });
      setOpen(false);
      await reload();
    } catch {
      setFailed("Save failed");
    } finally {
      setBusy(false);
    }
  }

  if (failed && tasks == null) return <p role="alert">{failed}</p>;
  if (tasks == null) return <p className="muted">Loading</p>;
  const shown = projectFilter ? tasks.filter((task) => task.project_id === projectFilter) : tasks;

  return (
    <section className="data-page" aria-label="Tasks">
      <div className="list-head">
        <h2>Tasks</h2>
        <button type="button" className="btn-dark" onClick={() => setOpen(true)}>New task</button>
      </div>
      {failed ? <p role="alert">{failed}</p> : null}
      {shown.length === 0 ? <p className="muted">No tasks yet.</p> : (
        <ul className="product-grid">
          {shown.map((record) => (
            <li key={recordId(record) || recordTitle(record)} className="product-card">
              <strong>{recordTitle(record)}</strong>
              {typeof record.status === "string" ? <em className="pill">{record.status}</em> : null}
              <p>{text(record.brief)}</p>
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <Dialog title="New task" onClose={() => setOpen(false)}>
          <form onSubmit={(event) => void save(event)}>
            <label>
              Product
              <select name="product_id" aria-label="TASK PRODUCT" defaultValue={products[0] ? recordId(products[0]) : ""}>
                {products.map((product) => (
                  <option key={recordId(product)} value={recordId(product)}>{recordTitle(product)}</option>
                ))}
              </select>
            </label>
            <label>
              Project
              <select name="project_id" aria-label="TASK PROJECT" defaultValue={projectFilter || (projects[0] ? recordId(projects[0]) : "")}>
                {projects.map((project) => (
                  <option key={recordId(project)} value={recordId(project)}>{recordTitle(project)}</option>
                ))}
              </select>
            </label>
            <label>
              Title
              <input name="title" aria-label="TASK TITLE" required />
            </label>
            <label>
              Brief
              <textarea name="brief" aria-label="BRIEF" rows={3} />
            </label>
            <div className="agent-card-actions">
              <button type="button" className="btn-soft" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="btn-dark" disabled={busy}>Create</button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </section>
  );
}

export function SourcesPage({ client }: { client: AgentOsClient }) {
  const [sources, setSources] = useState<Row[] | null>(null);
  const [products, setProducts] = useState<Row[]>([]);
  const [failed, setFailed] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function reload() {
    const [sourceBody, productBody] = await Promise.all([client.get("/company/sources"), client.get("/company/products")]);
    setSources(listRecords(sourceBody));
    setProducts(listRecords(productBody));
  }

  useEffect(() => {
    let cancelled = false;
    reload().catch(() => {
      if (!cancelled) setFailed("Failed to load");
    });
    return () => {
      cancelled = true;
    };
  }, [client]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const type = String(data.get("type") ?? "git");
    const reference = String(data.get("reference") ?? "").trim();
    const productId = String(data.get("product_id") ?? "");
    if (!reference || !productId) return;
    setBusy(true);
    setFailed("");
    try {
      await client.postJson("/company/sources", { type, reference, product_id: productId, config: {} });
      setOpen(false);
      await reload();
    } catch {
      setFailed("Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function remove(record: Row) {
    const id = recordId(record);
    if (!id || !window.confirm("Delete this source?")) return;
    await client.delete(`/company/sources/${encodeURIComponent(id)}`);
    await reload();
  }

  if (failed && sources == null) return <p role="alert">{failed}</p>;
  if (sources == null) return <p className="muted">Loading</p>;

  return (
    <section className="data-page" aria-label="Sources">
      <div className="list-head">
        <h2>Sources</h2>
        <button type="button" className="btn-dark" onClick={() => setOpen(true)}>New source</button>
      </div>
      {failed ? <p role="alert">{failed}</p> : null}
      {sources.length === 0 ? <p className="muted">No sources yet.</p> : (
        <ul className="product-grid">
          {sources.map((record) => (
            <li key={recordId(record) || text(record.reference)} className="product-card">
              <strong>{text(record.reference)}</strong>
              <em className="pill">{text(record.type)}</em>
              <p>{text(record.product_id)}</p>
              <button type="button" onClick={() => void remove(record)}>Delete</button>
            </li>
          ))}
        </ul>
      )}
      {open ? (
        <Dialog title="New source" onClose={() => setOpen(false)}>
          <form onSubmit={(event) => void save(event)}>
            <label>
              Type
              <select name="type" aria-label="SOURCE TYPE" defaultValue="git">
                <option value="git">Git</option>
                <option value="markdown">Markdown</option>
                <option value="website">Website</option>
              </select>
            </label>
            <label>
              Reference
              <input name="reference" aria-label="REFERENCE" required placeholder="https:// or a path" />
            </label>
            <label>
              Product
              <select name="product_id" aria-label="SOURCE PRODUCT" defaultValue={products[0] ? recordId(products[0]) : ""}>
                {products.map((product) => (
                  <option key={recordId(product)} value={recordId(product)}>{recordTitle(product)}</option>
                ))}
              </select>
            </label>
            <div className="agent-card-actions">
              <button type="button" className="btn-soft" onClick={() => setOpen(false)}>Cancel</button>
              <button type="submit" className="btn-dark" disabled={busy}>Create</button>
            </div>
          </form>
        </Dialog>
      ) : null}
    </section>
  );
}

function ProjectDialog({
  products,
  busy,
  failed,
  onClose,
  onSubmit,
}: {
  products: Row[];
  busy: boolean;
  failed: string;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <Dialog title="New project" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <label>
          Product
          <select name="product_id" aria-label="PROJECT PRODUCT" defaultValue={products[0] ? recordId(products[0]) : ""}>
            {products.map((product) => (
              <option key={recordId(product)} value={recordId(product)}>{recordTitle(product)}</option>
            ))}
          </select>
        </label>
        <label>
          Name
          <input name="name" aria-label="PROJECT NAME" required />
        </label>
        <label>
          Outcome
          <textarea name="outcome" aria-label="OUTCOME" rows={3} />
        </label>
        <label>
          Target date
          <input name="target_date" aria-label="TARGET DATE" type="date" />
        </label>
        {failed ? <p role="alert">{failed}</p> : null}
        <div className="agent-card-actions">
          <button type="button" className="btn-soft" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-dark" disabled={busy}>Create</button>
        </div>
      </form>
    </Dialog>
  );
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

function text(value: unknown): string {
  return typeof value === "string" && value.trim() ? value : "";
}

function stamp(record: Row): number {
  return typeof record.created_at === "number" ? record.created_at : 0;
}

function routineCount(record: Row): number {
  const metadata = record.metadata;
  if (isRecord(metadata) && Array.isArray(metadata.routine_ids)) return metadata.routine_ids.length;
  const counts = record.counts;
  if (isRecord(counts) && typeof counts.routines === "number") return counts.routines;
  return 0;
}

function taskCounts(record: Row): Array<{ label: string; count: number }> {
  const counts = isRecord(record.counts) && isRecord(record.counts.tasks) ? record.counts.tasks : {};
  return TASK_LABELS.flatMap(([key, label]) => {
    const count = counts[key];
    return typeof count === "number" && count > 0 ? [{ label, count }] : [];
  });
}
