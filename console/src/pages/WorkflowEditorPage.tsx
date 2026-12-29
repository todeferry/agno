import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { AgentOsClient } from "../agentos";
import { Icon } from "../icons";
import { isRecord, listRecords } from "../records";
import { agentVersions, registryItems, type AgentVersion, type RegistryItem } from "../studioAgents";
import {
  buildWorkflowConfig,
  draftFromWorkflowConfig,
  emptyWorkflowDraft,
  workflowIdFromName,
  type WorkflowDraft,
  type WorkflowStepDraft,
} from "../studioWorkflows";

type Mode = "create" | "edit";
type Choice = { kind: "agent" | "function"; id: string; name: string };

export function WorkflowEditorPage({ client, mode }: { client: AgentOsClient; mode: Mode }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const componentId = params.get("id") ?? "";
  const [databases, setDatabases] = useState<RegistryItem[]>([]);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [draft, setDraft] = useState<WorkflowDraft>(emptyWorkflowDraft());
  const [baseline, setBaseline] = useState<WorkflowDraft>(emptyWorkflowDraft());
  const [versions, setVersions] = useState<AgentVersion[]>([]);
  const [currentVersion, setCurrentVersion] = useState<number | null>(null);
  const [failed, setFailed] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const componentLoad = mode === "edit" && componentId ? loadComponent(client, componentId) : Promise.resolve(null);
    Promise.all([loadRegistry(client), client.get("/agents"), componentLoad])
      .then(([items, agents, loaded]) => {
        if (cancelled) return;
        const dbs = items.filter((item) => item.type === "db");
        setDatabases(dbs);
        const nextChoices: Choice[] = [
          ...listRecords(agents).flatMap((row) => {
            const id = typeof row.id === "string" ? row.id : "";
            if (!id) return [];
            const name = typeof row.name === "string" && row.name.trim() ? row.name : id;
            return [{ kind: "agent" as const, id, name }];
          }),
          ...items.filter((item) => item.type === "function").map((item) => ({ kind: "function" as const, id: item.name, name: item.name })),
        ];
        setChoices(nextChoices);
        const dbId = dbs[0]?.name ?? "";
        if (loaded) {
          const next = draftFromWorkflowConfig(loaded.config, dbId);
          if (!next.name && loaded.name) next.name = loaded.name;
          setDraft(next);
          setBaseline(next);
          setVersions(loaded.versions);
          setCurrentVersion(loaded.currentVersion);
        } else if (mode === "edit") {
          setFailed("This workflow does not exist.");
          return;
        } else {
          const next = emptyWorkflowDraft(dbId);
          setDraft(next);
          setBaseline(next);
        }
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setFailed("Failed to load");
      });
    return () => {
      cancelled = true;
    };
  }, [client, componentId, mode]);

  const canPublish = draft.name.trim().length > 0 && draft.steps.some((step) => step.ref) && !saving;

  function update(patch: Partial<WorkflowDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setNotice("");
  }

  function addStep() {
    const first = choices[0];
    const step: WorkflowStepDraft = {
      key: `step-${draft.steps.length + 1}`,
      name: "",
      kind: first?.kind ?? "agent",
      ref: first?.id ?? "",
    };
    update({ steps: [...draft.steps, step] });
  }

  async function save(stage: "draft" | "published") {
    if (stage === "published" && !canPublish) return;
    const id = mode === "edit" ? componentId : workflowIdFromName(draft.name);
    const built = buildWorkflowConfig(draft, id);
    if (!built.ok) {
      setFailed(built.error);
      return;
    }
    setSaving(true);
    setFailed("");
    const description = draft.description.trim() || null;
    try {
      if (mode === "create") {
        const created = await client.postJson("/components", {
          component_id: id,
          component_type: "workflow",
          name: draft.name.trim(),
          description,
          config: built.config,
          stage,
        });
        const savedId = isRecord(created) && typeof created.component_id === "string" ? created.component_id : id;
        navigate(`/studio/workflows/edit?id=${encodeURIComponent(savedId)}`, { replace: true });
        return;
      }
      await client.postJson(`/components/${encodeURIComponent(componentId)}/configs`, { config: built.config, stage });
      await client.patchJson(`/components/${encodeURIComponent(componentId)}`, { name: draft.name.trim(), description });
      const loaded = await loadComponent(client, componentId);
      if (loaded) {
        setVersions(loaded.versions);
        setCurrentVersion(loaded.currentVersion);
        setBaseline(draft);
      }
      setNotice(stage === "published" ? "Published" : "Draft saved");
    } catch {
      setFailed(stage === "published" ? "Publish failed" : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  async function archive() {
    if (!componentId || !window.confirm("Archive this workflow? Its id and version history stay reserved.")) return;
    await client.delete(`/components/${encodeURIComponent(componentId)}`);
    navigate("/studio/workflows");
  }

  if (failed && !ready) return <p role="alert">{failed}</p>;
  if (!ready) return <p className="muted">Loading</p>;

  return (
    <div className="studio-screen">
      <form
        className="agent-editor"
        onSubmit={(event) => {
          event.preventDefault();
          void save("draft");
        }}
      >
        <div className="editor-main">
          <p className="editor-crumb">
            <Link to="/studio/workflows"><Icon name="chevron" /> Workflows</Link>
            <span>/</span>
            <strong>{mode === "create" ? "New Workflow" : draft.name || "Workflow"}</strong>
            {mode === "edit" ? (
              <button type="button" className="text-button" onClick={() => void archive()}>Archive</button>
            ) : null}
          </p>
          <section className="editor-section">
            <div className="editor-fields">
              <Field label="Workflow name">
                <input aria-label="WORKFLOW NAME" placeholder="Enter workflow name" value={draft.name} onChange={(event) => update({ name: event.target.value })} />
              </Field>
              <Field label="Description" optional>
                <textarea aria-label="DESCRIPTION" rows={3} value={draft.description} onChange={(event) => update({ description: event.target.value })} />
              </Field>
              <Field label="Database" optional>
                <select aria-label="DATABASE" value={draft.dbId} onChange={(event) => update({ dbId: event.target.value })}>
                  <option value="">None</option>
                  {databases.map((db) => (
                    <option key={db.name} value={db.name}>{db.name}</option>
                  ))}
                </select>
              </Field>
            </div>
          </section>
          <section className="editor-section" aria-label="Steps">
            <div className="editor-fields">
              <span className="field-label">Steps</span>
              <p className="muted">Add an agent or a registry function. Each step runs in order.</p>
              <div className="step-list">
                {draft.steps.map((step, index) => (
                  <div className="step-row" key={step.key}>
                    <input
                      aria-label={draft.steps.length === 1 ? "STEP NAME" : `STEP NAME ${index + 1}`}
                      placeholder={`Step ${index + 1}`}
                      value={step.name}
                      onChange={(event) => {
                        const steps = draft.steps.map((item) => (item.key === step.key ? { ...item, name: event.target.value } : item));
                        update({ steps });
                      }}
                    />
                    <select
                      aria-label={draft.steps.length === 1 ? "STEP TARGET" : `STEP TARGET ${index + 1}`}
                      value={step.ref ? `${step.kind}:${step.ref}` : ""}
                      onChange={(event) => {
                        const splitAt = event.target.value.indexOf(":");
                        const kind = splitAt > 0 ? event.target.value.slice(0, splitAt) : "agent";
                        const ref = splitAt > 0 ? event.target.value.slice(splitAt + 1) : "";
                        const steps = draft.steps.map((item) => (
                          item.key === step.key ? { ...item, kind: kind === "function" ? "function" as const : "agent" as const, ref } : item
                        ));
                        update({ steps });
                      }}
                    >
                      <option value="">Select a step</option>
                      <optgroup label="Agents">
                        {choices.filter((choice) => choice.kind === "agent").map((choice) => (
                          <option key={`agent:${choice.id}`} value={`agent:${choice.id}`}>{choice.name}</option>
                        ))}
                      </optgroup>
                      <optgroup label="Functions">
                        {choices.filter((choice) => choice.kind === "function").map((choice) => (
                          <option key={`function:${choice.id}`} value={`function:${choice.id}`}>{choice.name}</option>
                        ))}
                      </optgroup>
                    </select>
                    <button
                      type="button"
                      className="btn-soft"
                      onClick={() => update({ steps: draft.steps.filter((item) => item.key !== step.key) })}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className="btn-soft" onClick={addStep}>Add step</button>
            </div>
          </section>
          {mode === "edit" ? (
            <section className="version-list" aria-label="Versions">
              <h3>Versions</h3>
              <ul>
                {versions.map((version) => (
                  <li key={version.version}>
                    <span>v{version.version}</span>
                    <span>{version.stage}</span>
                    {currentVersion === version.version ? <em>Current</em> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {failed ? <p role="alert">{failed}</p> : null}
          {notice ? <p role="status">{notice}</p> : null}
          <div className="editor-actions">
            <button type="button" className="btn-soft" onClick={() => { setDraft(baseline); setFailed(""); setNotice(""); }}>Reset</button>
            <button type="submit" className="btn-soft" disabled={saving || !draft.name.trim()}>Save draft</button>
            <button type="button" className="btn-dark" disabled={!canPublish} onClick={() => void save("published")}>Publish</button>
          </div>
        </div>
        <aside className="editor-preview" aria-label="STEPS">
          <h2>{draft.name.trim() || "Name of workflow"}</h2>
          <p className="field-label">Description</p>
          <p>{draft.description.trim() || "No description given yet"}</p>
          <p className="field-label">Steps</p>
          {draft.steps.length === 0 ? <p>No steps yet</p> : (
            <ol>
              {draft.steps.map((step, index) => (
                <li key={step.key}>{step.name.trim() || `Step ${index + 1}`} · {step.ref || "unassigned"}</li>
              ))}
            </ol>
          )}
        </aside>
      </form>
    </div>
  );
}

function Field({ label, optional, children }: { label: string; optional?: boolean; children: ReactNode }) {
  return (
    <div className="editor-field">
      <span>
        {label}
        {optional ? <em>Optional</em> : null}
      </span>
      {children}
    </div>
  );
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

async function loadComponent(client: AgentOsClient, id: string) {
  try {
    const [component, configs] = await Promise.all([
      client.get(`/components/${encodeURIComponent(id)}`),
      client.get(`/components/${encodeURIComponent(id)}/configs?limit=100`),
    ]);
    if (!isRecord(component)) return null;
    const versions = agentVersions(configs);
    return {
      name: typeof component.name === "string" ? component.name : "",
      config: versions[0]?.config ?? {},
      versions,
      currentVersion: typeof component.current_version === "number" ? component.current_version : null,
    };
  } catch {
    return null;
  }
}
