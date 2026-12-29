import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import type { AgentOsClient } from "../agentos";
import { Icon } from "../icons";
import { isRecord } from "../records";
import { agentVersions, instructionSummary, registryItems, type AgentVersion, type RegistryItem } from "../studioAgents";
import {
  buildTeamConfig,
  draftFromTeamConfig,
  emptyTeamDraft,
  memberOptions,
  teamIdFromName,
  type MemberOption,
  type TeamDraft,
} from "../studioTeams";

type Mode = "create" | "edit";

export function TeamEditorPage({ client, mode }: { client: AgentOsClient; mode: Mode }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const componentId = params.get("id") ?? "";
  const [registry, setRegistry] = useState<RegistryItem[] | null>(null);
  const [options, setOptions] = useState<MemberOption[]>([]);
  const [draft, setDraft] = useState<TeamDraft>(emptyTeamDraft());
  const [baseline, setBaseline] = useState<TeamDraft>(emptyTeamDraft());
  const [versions, setVersions] = useState<AgentVersion[]>([]);
  const [currentVersion, setCurrentVersion] = useState<number | null>(null);
  const [failed, setFailed] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(mode === "create");

  useEffect(() => {
    let cancelled = false;
    const componentLoad = mode === "edit" && componentId ? loadComponent(client, componentId) : Promise.resolve(null);
    Promise.all([
      loadRegistry(client),
      client.get("/agents"),
      client.get("/components?component_type=agent&limit=100"),
      client.get("/components?component_type=team&limit=100"),
      componentLoad,
    ])
      .then(([items, agents, componentAgents, componentTeams, loaded]) => {
        if (cancelled) return;
        setRegistry(items);
        setOptions(memberOptions(mergeRows(agents, componentAgents), componentTeams, mode === "edit" ? componentId : ""));
        const dbId = items.find((item) => item.type === "db")?.name ?? "";
        if (loaded) {
          const next = draftFromTeamConfig(loaded.config, dbId);
          if (!next.name && loaded.name) next.name = loaded.name;
          setDraft(next);
          setBaseline(next);
          setVersions(loaded.versions);
          setCurrentVersion(loaded.currentVersion);
          setReady(true);
        } else if (mode === "edit") {
          setFailed("This team does not exist.");
        } else {
          const next = emptyTeamDraft(dbId);
          setDraft(next);
          setBaseline(next);
          setReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed("Failed to load");
      });
    return () => {
      cancelled = true;
    };
  }, [client, componentId, mode]);

  const models = registry?.filter((item) => item.type === "model") ?? [];
  const databases = registry?.filter((item) => item.type === "db") ?? [];
  const tools = registry?.filter((item) => item.type === "tool") ?? [];
  const knowledge = registry?.filter((item) => item.type === "knowledge") ?? [];
  const learning = registry?.filter((item) => item.type === "learning") ?? [];
  const canPublish = draft.name.trim().length > 0 && !saving;
  const previewTools = useMemo(() => (draft.toolkits.length > 0 ? draft.toolkits.join(", ") : "No tools given yet"), [draft.toolkits]);
  const previewMembers = useMemo(() => {
    if (draft.members.length === 0) return "No members selected";
    return draft.members
      .map((value) => options.find((option) => option.value === value)?.name ?? value)
      .join(", ");
  }, [draft.members, options]);

  function update(patch: Partial<TeamDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
    setNotice("");
  }

  async function save(stage: "draft" | "published") {
    if (!registry) return;
    if (stage === "published" && !canPublish) return;
    const id = mode === "edit" ? componentId : teamIdFromName(draft.name);
    const built = buildTeamConfig(draft, registry, id);
    if (!built.ok) {
      setFailed(built.error);
      return;
    }
    setSaving(true);
    setFailed("");
    const description = instructionSummary(draft.instructions) ?? null;
    try {
      if (mode === "create") {
        const created = await client.postJson("/components", {
          component_id: id,
          component_type: "team",
          name: draft.name.trim(),
          description,
          config: built.config,
          stage,
        });
        const savedId = isRecord(created) && typeof created.component_id === "string" ? created.component_id : id;
        navigate(`/studio/teams/edit?id=${encodeURIComponent(savedId)}`, { replace: true });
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

  async function publishVersion(version: number) {
    setSaving(true);
    setFailed("");
    try {
      await client.patchJson(`/components/${encodeURIComponent(componentId)}/configs/${version}`, { stage: "published" });
      const loaded = await loadComponent(client, componentId);
      if (loaded) {
        setVersions(loaded.versions);
        setCurrentVersion(loaded.currentVersion);
      }
      setNotice(`Published version ${version}`);
    } catch {
      setFailed("Publish failed");
    } finally {
      setSaving(false);
    }
  }

  async function setCurrent(version: number) {
    setSaving(true);
    setFailed("");
    try {
      await client.post(`/components/${encodeURIComponent(componentId)}/configs/${version}/set-current`);
      setCurrentVersion(version);
      setNotice(`Current version is ${version}`);
    } catch {
      setFailed("Could not set the current version");
    } finally {
      setSaving(false);
    }
  }

  async function archive() {
    if (!componentId || !window.confirm("Archive this team? Its id and version history stay reserved.")) return;
    await client.delete(`/components/${encodeURIComponent(componentId)}`);
    navigate("/studio/teams");
  }

  if (failed && !ready) return <p role="alert">{failed}</p>;
  if (!ready || registry == null) return <p className="muted">Loading</p>;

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
            <Link to="/studio/teams"><Icon name="chevron" /> Teams</Link>
            <span>/</span>
            <strong>{mode === "create" ? "New Team" : draft.name || "Team"}</strong>
            {mode === "edit" ? (
              <button type="button" className="text-button" onClick={() => void archive()}>Archive</button>
            ) : null}
          </p>
          <Accordion title="Basics" hint="Configure the core identity and behaviour of your team" open>
            <Field label="Team name">
              <input aria-label="TEAM NAME" placeholder="Enter team name" value={draft.name} onChange={(event) => update({ name: event.target.value })} />
            </Field>
            <Field label="Model" optional>
              <select aria-label="MODEL" value={draft.modelId} onChange={(event) => update({ modelId: event.target.value })}>
                <option value="">Select a model</option>
                {models.map((model) => (
                  <option key={model.name} value={typeof model.metadata?.model_id === "string" ? model.metadata.model_id : model.name}>
                    {model.name}{typeof model.metadata?.provider === "string" ? ` (${model.metadata.provider})` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Instructions" optional>
              <textarea aria-label="INSTRUCTIONS" placeholder="Enter instructions" rows={5} value={draft.instructions} onChange={(event) => update({ instructions: event.target.value })} />
            </Field>
            <Field label="Tools" optional>
              <details className="tool-picker">
                <summary>
                  Select tools
                  <em>{draft.toolkits.length === 0 ? "No tools selected" : `${draft.toolkits.length} selected`}</em>
                </summary>
                {tools.length === 0 ? <p className="muted">No tools in Registry</p> : null}
                {tools.map((tool) => (
                  <label key={tool.name}>
                    <input
                      type="checkbox"
                      checked={draft.toolkits.includes(tool.name)}
                      onChange={(event) => {
                        const toolkits = event.target.checked
                          ? [...draft.toolkits, tool.name]
                          : draft.toolkits.filter((name) => name !== tool.name);
                        update({ toolkits });
                      }}
                    />
                    {tool.name}
                  </label>
                ))}
              </details>
            </Field>
            <Field label="Database" optional>
              <select aria-label="DATABASE" value={draft.dbId} onChange={(event) => update({ dbId: event.target.value })}>
                <option value="">None</option>
                {databases.map((db) => (
                  <option key={db.name} value={db.name}>{db.name}</option>
                ))}
              </select>
            </Field>
          </Accordion>
          <Accordion title="Team Members and Execution" hint="Select agents or teams to include as members" open>
            <Field label="Members">
              <details className="tool-picker">
                <summary>
                  Select agents or teams
                  <em>{draft.members.length === 0 ? "No members selected" : `${draft.members.length} selected`}</em>
                </summary>
                {options.length === 0 ? <p className="muted">No agents or teams available</p> : null}
                {options.map((option) => (
                  <label key={option.value}>
                    <input
                      type="checkbox"
                      checked={draft.members.includes(option.value)}
                      onChange={(event) => {
                        const members = event.target.checked
                          ? [...draft.members, option.value]
                          : draft.members.filter((value) => value !== option.value);
                        update({ members });
                      }}
                    />
                    {option.name}
                  </label>
                ))}
              </details>
            </Field>
            <Field label="Team mode" optional>
              <select aria-label="TEAM MODE" value={draft.mode} onChange={(event) => update({ mode: event.target.value as TeamDraft["mode"] })}>
                <option value="">None</option>
                <option value="coordinate">Coordinate (Default)</option>
                <option value="route">Route</option>
                <option value="broadcast">Broadcast</option>
                <option value="tasks">Tasks</option>
              </select>
              <small>Controls how the team leader coordinates work with member agents.</small>
            </Field>
            <Switch label="RESPOND DIRECTLY" checked={draft.respondDirectly} onChange={(respondDirectly) => update({ respondDirectly })} />
            <Switch label="DELEGATE TO ALL MEMBERS" checked={draft.delegateAll} onChange={(delegateAll) => update({ delegateAll })} />
          </Accordion>
          <Accordion title="Context Management" hint="Control the information sent to language models">
            <Field label="Number of history runs" optional>
              <input aria-label="NUMBER OF HISTORY RUNS" inputMode="numeric" placeholder="e.g., 3" value={draft.historyRuns} onChange={(event) => update({ historyRuns: event.target.value })} />
            </Field>
            <Switch label="ADD HISTORY TO CONTEXT" checked={draft.addHistory} onChange={(addHistory) => update({ addHistory })} />
            <Switch label="ENABLE SESSION SUMMARIES" checked={draft.enableSummaries} onChange={(enableSummaries) => update({ enableSummaries })} />
            <Switch label="ADD SESSION SUMMARY TO CONTEXT" checked={draft.addSummary} onChange={(addSummary) => update({ addSummary })} />
          </Accordion>
          <Accordion title="Session State" hint="Session state configuration">
            <Field label="Session state" optional>
              <textarea aria-label="SESSION STATE" placeholder="{ }" rows={4} value={draft.sessionState} onChange={(event) => update({ sessionState: event.target.value })} />
            </Field>
            <Switch label="ADD SESSION STATE TO CONTEXT" checked={draft.addSessionState} onChange={(addSessionState) => update({ addSessionState })} />
            <Switch label="ENABLE AGENTIC STATE" checked={draft.agenticState} onChange={(agenticState) => update({ agenticState })} />
          </Accordion>
          <Accordion title="Knowledge" hint="Knowledge base configuration for retrieval">
            <Field label="Knowledge" optional>
              <select aria-label="KNOWLEDGE" value={draft.knowledge} onChange={(event) => update({ knowledge: event.target.value })}>
                <option value="">None</option>
                {knowledge.map((item) => (
                  <option key={item.name} value={item.name}>{item.name}</option>
                ))}
              </select>
            </Field>
            <Switch label="SEARCH KNOWLEDGE" checked={draft.searchKnowledge} onChange={(searchKnowledge) => update({ searchKnowledge })} />
            <Switch label="ADD KNOWLEDGE TO CONTEXT" checked={draft.addKnowledge} onChange={(addKnowledge) => update({ addKnowledge })} />
          </Accordion>
          <Accordion title="Memory" hint="Long-term user memory management">
            <Switch label="ENABLE AGENTIC MEMORY" checked={draft.agenticMemory} onChange={(agenticMemory) => update({ agenticMemory })} />
            <Switch label="UPDATE MEMORY ON RUN" checked={draft.updateMemory} onChange={(updateMemory) => update({ updateMemory })} />
            <Switch label="ADD MEMORIES TO CONTEXT" checked={draft.addMemories} onChange={(addMemories) => update({ addMemories })} />
            <Field label="Learning" optional>
              <select aria-label="LEARNING" value={draft.learning} onChange={(event) => update({ learning: event.target.value })}>
                <option value="">None</option>
                {learning.map((item) => (
                  <option key={item.name} value={item.name}>{item.name}</option>
                ))}
              </select>
            </Field>
          </Accordion>
          <Accordion title="Advanced" hint="Additional configuration as JSON">
            <Field label="JSON" optional>
              <textarea aria-label="ADVANCED" placeholder="{ }" rows={8} value={draft.advanced} onChange={(event) => update({ advanced: event.target.value })} />
            </Field>
          </Accordion>
          {mode === "edit" ? (
            <section className="version-list" aria-label="Versions">
              <h3>Versions</h3>
              {versions.length === 0 ? <p className="muted">No versions yet</p> : null}
              <ul>
                {versions.map((version) => (
                  <li key={version.version}>
                    <span>v{version.version}</span>
                    <span>{version.stage}</span>
                    {currentVersion === version.version ? <em>Current</em> : null}
                    {version.stage === "draft" ? (
                      <button type="button" disabled={saving} onClick={() => void publishVersion(version.version)}>Publish</button>
                    ) : null}
                    {version.stage === "published" && currentVersion !== version.version ? (
                      <button type="button" disabled={saving} onClick={() => void setCurrent(version.version)}>Set current</button>
                    ) : null}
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
        <aside className="editor-preview" aria-label="BASICS">
          <header>
            <span className="agent-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24"><circle cx="9" cy="10" r="1" /><circle cx="15" cy="10" r="1" /><path d="M8.5 15c1.2 1.2 5.8 1.2 7 0" /></svg>
            </span>
            <h2>{draft.name.trim() || "Name of team"}</h2>
          </header>
          <h3>Basics</h3>
          <p className="field-label">Name</p>
          <p>{draft.name.trim() || "No name given yet"}</p>
          <p className="field-label">Model</p>
          <p>{draft.modelId || "No model given yet"}</p>
          <p className="field-label">Members</p>
          <p>{previewMembers}</p>
          <p className="field-label">Tools</p>
          <p>{previewTools}</p>
          <p className="field-label">Database</p>
          {draft.dbId ? <p className="db-chip">{draft.dbId}</p> : <p>No database</p>}
        </aside>
      </form>
    </div>
  );
}

function Accordion({ title, hint, open = false, children }: { title: string; hint: string; open?: boolean; children: ReactNode }) {
  const [expanded, setExpanded] = useState(open);
  return (
    <section className="editor-section">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
        <Icon name="chevron" />
        <span>
          <strong>{title}</strong>
          <small>{hint}</small>
        </span>
      </button>
      {expanded ? <div className="editor-fields">{children}</div> : null}
    </section>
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

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="switch-row">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

function mergeRows(left: unknown, right: unknown): Record<string, unknown>[] {
  const rows = (body: unknown) => (isRecord(body) && Array.isArray(body.data) ? body.data.filter(isRecord) : Array.isArray(body) ? body.filter(isRecord) : []);
  return [...rows(left), ...rows(right)];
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
