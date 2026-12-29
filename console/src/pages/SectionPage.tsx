import { useEffect, useState, type FormEvent } from "react";
import { AgentOsError, type AgentOsClient } from "../agentos";
import { sectionById, type SectionId } from "../catalog";
import type { Discovery } from "../discovery";
import { Icon } from "../icons";
import { CompanyHome } from "./CompanyHome";
import { MetricsBoard, dailyMetrics } from "./MetricsBoard";
import { RegistryBoard } from "./RegistryBoard";
import { UserMetrics } from "./UserMetrics";
import { collectStrings, isRecord, listRecords, recordId, recordTitle } from "../records";

type Load =
  | { state: "loading" }
  | { state: "ready"; records: Record<string, unknown>[] }
  | { state: "error" };

type Mode = "default" | "readonly";

function statusText(record: Record<string, unknown>, section: SectionId, mode: Mode): string | null {
  if (mode === "readonly") {
    return null;
  }
  if ((section === "company" || section === "schedules") && typeof record.enabled === "boolean") {
    return record.enabled ? "Enabled" : "Disabled";
  }
  if (section === "approvals" && typeof record.status === "string") {
    if (record.status === "pending") return "Pending";
    if (record.status === "approved") return "Approved";
    if (record.status === "rejected") return "Rejected";
    return record.status;
  }
  if (typeof record.status === "string") {
    return record.status;
  }
  return null;
}

type Column = {
  label: string;
  mono?: boolean;
  value: (record: Record<string, unknown>) => string;
};

function formatCell(value: unknown): string {
  if (value == null || value === "") {
    return "—";
  }
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (typeof value === "number") {
    if (value > 1_000_000_000 && value < 10_000_000_000) {
      return new Date(value * 1000).toISOString().replace("T", " ").slice(0, 16);
    }
    return String(value);
  }
  if (typeof value === "string") {
    return value;
  }
  return "—";
}

function field(record: Record<string, unknown>, key: string): string {
  return formatCell(record[key]);
}

function sectionRecordId(section: SectionId, record: Record<string, unknown>): string {
  const preferred =
    section === "sessions" ? "session_id" : section === "traces" ? "trace_id" : section === "memory" ? "memory_id" : "";
  const value = preferred ? record[preferred] : "";
  if (typeof value === "string" && value) {
    return value;
  }
  return recordId(record);
}

function notes(record: Record<string, unknown>): string {
  for (const key of ["description", "memory", "content", "purpose", "input", "text_content"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim() && value !== recordTitle(record)) {
      return value;
    }
  }
  return "—";
}

function messageText(item: Record<string, unknown>): string {
  if (typeof item.content === "string" && item.content.trim()) {
    return item.content;
  }
  if (!Array.isArray(item.tool_calls)) {
    return collectStrings(item.content).join(" ");
  }
  return item.tool_calls
    .flatMap((call) => {
      if (!isRecord(call)) {
        return [];
      }
      const fn = isRecord(call.function) ? call.function : call;
      const name = typeof fn.name === "string" ? fn.name : "";
      const args = typeof fn.arguments === "string" ? fn.arguments : "";
      return name ? [`tool ${name}${args ? ` ${args.slice(0, 180)}` : ""}`] : [];
    })
    .join("\n");
}

function sessionTranscript(body: unknown): string {
  if (!isRecord(body) || !Array.isArray(body.chat_history)) {
    return collectStrings(body).join("\n");
  }
  const lines = body.chat_history.flatMap((item) => {
    if (!isRecord(item)) {
      return [];
    }
    const role = typeof item.role === "string" ? item.role : "message";
    const content = messageText(item);
    return content ? [`${role}: ${content}`] : [];
  });
  return lines.join("\n") || collectStrings(body).join("\n");
}

function spanLines(node: unknown, depth: number): string[] {
  if (!isRecord(node) || depth > 6) {
    return [];
  }
  const name = typeof node.name === "string" ? node.name : "span";
  const status = typeof node.status === "string" ? node.status : "";
  const duration = typeof node.duration === "string" ? node.duration : "";
  const line = `${"  ".repeat(depth)}${name} ${status} ${duration}`.trimEnd();
  const children = Array.isArray(node.spans) ? node.spans : Array.isArray(node.children) ? node.children : [];
  return [line, ...children.flatMap((child) => spanLines(child, depth + 1))];
}

function traceText(body: unknown): string {
  if (!isRecord(body)) {
    return collectStrings(body).join("\n");
  }
  const head = [body.name, body.status, body.error].filter((item) => typeof item === "string") as string[];
  const tree = Array.isArray(body.tree) ? body.tree.flatMap((node) => spanLines(node, 0)) : [];
  return [...head, ...tree].join("\n") || collectStrings(body).join("\n");
}

function shortDate(value: unknown): string {
  const date = typeof value === "number"
    ? new Date(value < 10_000_000_000 ? value * 1000 : value)
    : typeof value === "string" && value
      ? new Date(value)
      : null;
  if (!date || Number.isNaN(date.getTime())) return formatCell(value);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  }).format(date);
}

function groupedTraces(records: Record<string, unknown>[]): Record<string, unknown>[] {
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const record of records) {
    const key = typeof record.session_id === "string" && record.session_id ? record.session_id : recordTitle(record);
    groups.set(key, [...(groups.get(key) ?? []), record]);
  }
  return [...groups].map(([key, items]) => {
    const times = items
      .map((item) => Date.parse(String(item.start_time ?? item.end_time ?? item.created_at ?? "")))
      .filter((time) => !Number.isNaN(time));
    return {
      ...items[0],
      session_id: key,
      name: key,
      trace_count: items.length,
      first_trace: times.length > 0 ? new Date(Math.min(...times)).toISOString() : "",
      last_trace: times.length > 0 ? new Date(Math.max(...times)).toISOString() : "",
    };
  });
}

function primitiveName(record: Record<string, unknown>, names: Map<string, string>): string {
  const id = typeof record.agent_id === "string" ? record.agent_id : typeof record.team_id === "string" ? record.team_id : "";
  if (!id) return "—";
  return names.get(id) ?? id;
}

function firstField(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = formatCell(record[key]);
    if (value !== "—") return value;
  }
  return "—";
}

function metadataLabel(record: Record<string, unknown>): string {
  const metadata = record.metadata;
  if (!isRecord(metadata)) return "—";
  const pairs = Object.entries(metadata).flatMap(([key, value]) => {
    if (typeof value === "string" || typeof value === "number") return [`${key} = ${value}`];
    return [];
  });
  if (pairs.length === 0) return "—";
  return pairs.length > 1 ? `${pairs[0]} +${pairs.length - 1}` : pairs[0];
}

function topicsLabel(record: Record<string, unknown>): string {
  const topics = record.topics;
  if (!Array.isArray(topics) || topics.length === 0) return "—";
  const names = topics.flatMap((topic) => {
    if (typeof topic === "string" && topic.trim()) return [topic];
    if (isRecord(topic)) {
      const name = topic.name ?? topic.topic ?? topic.label;
      return typeof name === "string" && name.trim() ? [name] : [];
    }
    return [];
  });
  if (names.length === 0) return "—";
  return names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0];
}

function columnsFor(section: SectionId, path: string | undefined, names: Map<string, string>, grouped = false): Column[] {
  const name: Column = { label: "Name", value: (record) => recordTitle(record) };
  if (path === "/users/metrics") {
    return [
      { label: "Total", value: (record) => field(record, "total") },
      { label: "Active", value: (record) => field(record, "active") },
      { label: "Disabled", value: (record) => field(record, "disabled") },
    ];
  }
  if (section === "sessions") {
    return [
      { label: "Session name", value: (record) => recordTitle(record) },
      { label: "User id", value: (record) => field(record, "user_id") },
      { label: "Primitive", value: (record) => primitiveName(record, names) },
      { label: "Updated at", value: (record) => shortDate(record.updated_at) },
    ];
  }
  if (section === "knowledge") {
    return [
      name,
      { label: "Content type", value: (record) => firstField(record, ["content_type", "type"]) },
      { label: "Metadata", value: (record) => {
        const meta = metadataLabel(record);
        return meta !== "—" ? meta : field(record, "description");
      } },
      { label: "Status", value: (record) => field(record, "status") },
      { label: "Updated at", value: (record) => shortDate(record.updated_at) },
    ];
  }
  if (section === "memory") {
    return [
      { label: "Content", value: (record) => recordTitle(record) },
      { label: "Topics", value: (record) => topicsLabel(record) },
      { label: "Updated at", value: (record) => shortDate(record.updated_at) },
    ];
  }
  if (section === "traces" && grouped) {
    return [
      { label: "Session id", value: (record) => field(record, "session_id") },
      { label: "User", value: (record) => field(record, "user_id") },
      { label: "Primitive", value: (record) => primitiveName(record, names) },
      { label: "Traces", value: (record) => field(record, "trace_count") },
      { label: "First trace", value: (record) => shortDate(record.first_trace) },
      { label: "Last trace", value: (record) => shortDate(record.last_trace) },
    ];
  }
  if (section === "traces") {
    return [
      name,
      { label: "Status", value: (record) => field(record, "status") },
      { label: "Duration", value: (record) => field(record, "duration") },
      { label: "Input", value: (record) => field(record, "input") },
      { label: "Started", value: (record) => shortDate(record.start_time) },
    ];
  }
  if (section === "metrics") {
    return [
      name,
      { label: "Date", value: (record) => field(record, "date") },
      { label: "Agent runs", value: (record) => field(record, "agent_runs_count") },
      { label: "Team runs", value: (record) => field(record, "team_runs_count") },
      { label: "Users", value: (record) => field(record, "users_count") },
    ];
  }
  if (path === "/company/products") {
    return [name, { label: "Purpose", value: (record) => field(record, "purpose") }];
  }
  if (path === "/company/sources") {
    return [
      { label: "Reference", mono: true, value: (record) => field(record, "reference") },
      { label: "Type", value: (record) => field(record, "type") },
      { label: "Product", value: (record) => field(record, "product_id") },
    ];
  }
  if (path === "/company/projects" || path === "/company/tasks") {
    return [
      name,
      { label: "Updated", value: (record) => field(record, "updated_at") },
    ];
  }
  if (section === "schedules") {
    return [
      name,
      { label: "Cron", mono: true, value: (record) => field(record, "cron_expr") },
      { label: "Endpoint", mono: true, value: (record) => field(record, "endpoint") },
      { label: "Next run", value: (record) => shortDate(record.next_run_at) },
      { label: "Updated at", value: (record) => shortDate(record.updated_at) },
    ];
  }
  if (section === "company") {
    return [
      name,
      { label: "Cron", mono: true, value: (record) => field(record, "cron_expr") },
      { label: "Timezone", value: (record) => field(record, "timezone") },
      { label: "Endpoint", mono: true, value: (record) => field(record, "endpoint") },
    ];
  }
  if (section === "queue") {
    return [
      { label: "Run id", value: (record) => recordTitle(record) },
      { label: "Component", value: (record) => firstField(record, ["component", "component_id"]) },
      { label: "Status", value: (record) => field(record, "status") },
      { label: "Attempt", value: (record) => attemptLabel(record) },
      { label: "User id", value: (record) => field(record, "user_id") },
      { label: "Error", value: (record) => field(record, "error") },
      { label: "Updated", value: (record) => shortDate(record.updated_at) },
    ];
  }
  if (section === "users") {
    return [
      { label: "User id", mono: true, value: (record) => field(record, "id") },
      { label: "Name", value: (record) => recordTitle(record) },
      { label: "Role", value: (record) => firstField(record, ["role_name", "role_slug"]) },
      { label: "Created at", value: (record) => shortDate(record.created_at) },
      { label: "Updated at", value: (record) => shortDate(record.updated_at) },
    ];
  }
  if (section === "registry") {
    return [
      name,
      { label: "Type", value: (record) => field(record, "type") },
      { label: "Sandboxed", value: (record) => field(record, "sandboxed") },
    ];
  }
  if (section === "filesystem") {
    return [
      name,
      { label: "User", value: (record) => field(record, "user_id") },
      { label: "Path", mono: true, value: (record) => field(record, "path") },
      { label: "Type", value: (record) => field(record, "type") },
      { label: "Size", value: (record) => fileSize(record.size) },
      { label: "Updated at", value: (record) => shortDate(record.updated_at) },
    ];
  }
  if (section === "evals") {
    return [
      { label: "Evaluation name", value: (record) => recordTitle(record) },
      { label: "Agent/Team", value: (record) => firstField(record, ["agent_name", "team_name", "agent_id", "team_id"]) },
      { label: "Model", value: (record) => firstField(record, ["model", "model_id"]) },
      { label: "Type", value: (record) => firstField(record, ["eval_type", "type"]) },
      { label: "Updated at", value: (record) => shortDate(record.updated_at) },
    ];
  }
  return [name, { label: "Id", mono: true, value: (record) => recordId(record) || "—" }];
}

function attemptLabel(record: Record<string, unknown>): string {
  const attempt = field(record, "attempt");
  const max = firstField(record, ["max_attempts", "max_retries"]);
  return attempt !== "—" && max !== "—" ? `${attempt}/${max}` : attempt;
}

function fileSize(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return formatCell(value);
  if (value < 1024) return `${value} B`;
  const kb = value / 1024;
  if (kb < 1024) return `${kb.toFixed(2)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function SectionPage({
  client,
  section,
  discovery,
  label,
  listPath,
  mode = "default",
}: {
  client: AgentOsClient;
  section: SectionId;
  discovery: Discovery;
  label?: string;
  listPath?: string;
  mode?: Mode;
}) {
  const spec = sectionById(section);
  const path = listPath ?? spec.listPath;
  const title = label ?? spec.label;
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [detail, setDetail] = useState("");
  const [detailError, setDetailError] = useState(false);
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [view, setView] = useState("all");
  const [fileAgent, setFileAgent] = useState("all");
  const [span, setSpan] = useState("all");
  const [traceGroup, setTraceGroup] = useState<"sessions" | "runs">("sessions");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  async function reload() {
    if (!path) {
      setLoad({ state: "ready", records: [] });
      return;
    }
    setLoad({ state: "loading" });
    try {
      const body = await client.get(path);
      setLoad({ state: "ready", records: listRecords(body) });
    } catch {
      setLoad({ state: "error" });
    }
  }

  useEffect(() => {
    setDetail("");
    setDetailError(false);
    setNote("");
  }, [path]);

  useEffect(() => {
    let cancelled = false;
    if (!path) {
      return;
    }
    setLoad({ state: "loading" });
    client
      .get(path)
      .then((body) => {
        if (!cancelled) {
          setLoad({ state: "ready", records: listRecords(body) });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoad({ state: "error" });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [client, path]);

  useEffect(() => {
    if (section !== "filesystem" || fileAgent === "all") {
      setNote("");
      return;
    }
    let cancelled = false;
    client.get(`/filesystem/entries?agent_id=${encodeURIComponent(fileAgent)}`).then(
      () => {
        if (!cancelled) setNote("");
      },
      (error: unknown) => {
        if (!cancelled && error instanceof AgentOsError && error.status === 404) {
          setNote("This agent does not have a filesystem.");
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [client, fileAgent, section]);

  async function openRecord(id: string) {
    if (!spec.detailPath) {
      return;
    }
    setDetailError(false);
    try {
      const body = await client.get(spec.detailPath(id));
      const text = section === "sessions" ? sessionTranscript(body) : section === "traces" ? traceText(body) : collectStrings(body).join("\n");
      setDetail(text);
    } catch {
      setDetail("");
      setDetailError(true);
    }
  }

  function replaceRecord(id: string, next: unknown) {
    if (!isRecord(next)) {
      return;
    }
    setLoad((current) => {
      if (current.state !== "ready") {
        return current;
      }
      return {
        state: "ready",
        records: current.records.map((record) => (recordId(record) === id ? { ...record, ...next } : record)),
      };
    });
  }

  async function toggleRoutine(record: Record<string, unknown>) {
    const id = sectionRecordId(section, record);
    const actionPath = record.enabled === true ? `/company/routines/${id}/pause` : `/company/routines/${id}/resume`;
    setBusy(true);
    try {
      const updated = await client.post(actionPath);
      replaceRecord(id, updated);
    } catch {
      setLoad({ state: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function toggleSchedule(record: Record<string, unknown>) {
    const id = sectionRecordId(section, record);
    const actionPath = record.enabled === true ? `/schedules/${id}/disable` : `/schedules/${id}/enable`;
    setBusy(true);
    try {
      const updated = await client.post(actionPath);
      replaceRecord(id, updated);
    } catch {
      setLoad({ state: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function resolveApproval(id: string, status: "approved" | "rejected") {
    setBusy(true);
    try {
      const updated = await client.postJson(`/approvals/${id}/resolve`, { status });
      replaceRecord(id, updated);
    } catch {
      setLoad({ state: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function triggerSchedule(record: Record<string, unknown>) {
    const id = sectionRecordId(section, record);
    setBusy(true);
    try {
      await client.post(`/schedules/${id}/trigger`);
      await reload();
    } catch {
      setLoad({ state: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function removeKnowledge(id: string) {
    setBusy(true);
    try {
      await client.delete(`/knowledge/content/${id}`);
      await reload();
    } catch {
      setLoad({ state: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function removeUser(id: string) {
    if (!window.confirm("Delete this user?")) return;
    setBusy(true);
    try {
      await client.delete(`/users/${encodeURIComponent(id)}`);
      await reload();
    } catch {
      setLoad({ state: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function removeAccount(id: string) {
    if (!window.confirm("Delete this service account?")) return;
    setBusy(true);
    try {
      await client.delete(`/service-accounts/${encodeURIComponent(id)}`);
      await reload();
    } catch {
      setLoad({ state: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function removeSessions() {
    if (picked.length === 0 || !window.confirm(`Delete ${picked.length} session${picked.length === 1 ? "" : "s"}?`)) return;
    setBusy(true);
    try {
      for (const id of picked) await client.delete(`/sessions/${encodeURIComponent(id)}`);
      setPicked([]);
      await reload();
    } catch {
      setLoad({ state: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function addKnowledge(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) {
      return;
    }
    const form = new FormData();
    form.set("name", text.slice(0, 80));
    form.set("text_content", text);
    setBusy(true);
    try {
      await client.postForm("/knowledge/content", form);
      setDraft("");
      await reload();
    } catch {
      setLoad({ state: "error" });
    } finally {
      setBusy(false);
    }
  }

  if (section === "metrics" && path === "/metrics" && load.state === "ready" && dailyMetrics(load.records)) {
    return <MetricsBoard records={load.records} database={discovery.osDatabase} />;
  }

  if (section === "registry" && load.state === "ready" && load.records.some((record) => typeof record.type === "string")) {
    return <RegistryBoard records={load.records} />;
  }

  if (section === "company" && path === "/company/routines" && load.state === "ready") {
    return <CompanyHome client={client} routines={load.records} busy={busy} onToggle={(record) => void toggleRoutine(record)} />;
  }

  if (path === "/users/metrics" && load.state === "ready") {
    return <UserMetrics record={load.records[0] ?? {}} />;
  }

  if (section === "approvals" && load.state === "ready") {
    return <ApprovalList records={load.records} busy={busy} onResolve={(id, status) => void resolveApproval(id, status)} />;
  }

  if (section === "schedules" && load.state === "ready") {
    return (
      <ScheduleList
        records={load.records}
        busy={busy}
        onToggle={(record) => void toggleSchedule(record)}
        onRun={(record) => void triggerSchedule(record)}
      />
    );
  }

  if (section === "mcp") {
    return (
      <section className="data-page" aria-label="MCP">
        <p className="kicker">Endpoint</p>
        <p className="endpoint" aria-label="MCP address">
          {discovery.mcpUrl ?? "MCP is off"}
        </p>
        <p className="muted">This page shows the endpoint. It does not open an MCP session.</p>
      </section>
    );
  }

  const listMode = section === "sessions" || section === "traces";
  const memoryMode = section === "memory";
  const evalMode = section === "evals";
  const headed = section === "filesystem" || section === "queue" || section === "schedules";
  const selectable = listMode || memoryMode || evalMode;
  const grouped = section === "traces" && traceGroup === "sessions";
  const needle = query.trim().toLowerCase();
  const records =
    load.state === "ready"
      ? load.records.filter((record) => {
          const haystack = `${recordTitle(record)} ${collectStrings(record).join(" ")}`.toLowerCase();
          if (needle && !haystack.includes(needle)) return false;
          if (section === "filesystem" && fileAgent !== "all" && firstField(record, ["agent_id", "component_id"]) !== fileAgent) return false;
          if (evalMode && view !== "all" && firstField(record, ["eval_type", "type"]).toLowerCase() !== view) return false;
          if (listMode && view !== "all") {
            const kind = typeof record.workflow_id === "string" && record.workflow_id
              ? "workflow"
              : typeof record.team_id === "string" && record.team_id
                ? "team"
                : typeof record.agent_id === "string" && record.agent_id
                  ? "agent"
                  : "other";
            if (kind !== view) return false;
          }
          if (listMode && span !== "all") {
            const raw = record.updated_at ?? record.start_time ?? record.created_at;
            const time = typeof raw === "number" ? raw * (raw < 10_000_000_000 ? 1000 : 1) : Date.parse(String(raw ?? ""));
            const days = Number(span);
            if (!Number.isNaN(time) && time < Date.now() - days * 86400000) return false;
          }
          return true;
        })
      : [];
  const names = new Map([...discovery.agents, ...discovery.teams].map((item) => [item.id, item.name]));
  const shown = grouped ? groupedTraces(records) : records;
  const columns = columnsFor(section, path, names, grouped);
  const showNotes = section !== "knowledge" && records.some((record) => notes(record) !== "—");
  const showStatus = section !== "schedules" && section !== "queue" && records.some((record) => statusText(record, section, mode));
  const showOpen = mode !== "readonly" && Boolean(spec.detailPath);
  const showCompany = mode !== "readonly" && section === "company";
  const showSchedule = mode !== "readonly" && section === "schedules";
  const showApproval = mode !== "readonly" && section === "approvals";
  const showKnowledge = mode !== "readonly" && section === "knowledge";

  const tableName = section === "sessions" ? "agno_sessions" : section === "traces" ? "agno_traces" : section === "memory" ? "agno_memories" : section === "evals" ? "agno_eval_runs" : "";
  const visibleIds = shown.map((record) => sectionRecordId(section, record)).filter(Boolean);
  const allPicked = visibleIds.length > 0 && visibleIds.every((id) => picked.includes(id));

  function exportRows() {
    const source = picked.length > 0 ? shown.filter((record) => picked.includes(sectionRecordId(section, record))) : shown;
    const lines = [
      columns.map((column) => column.label),
      ...source.map((record) => columns.map((column) => column.value(record))),
    ];
    const csv = lines.map((line) => line.map((cell) => `"${cell.replaceAll("\"", "\"\"")}"`).join(",")).join("\n");
    const file = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${tableName || section}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="data-page" aria-label={title}>
      {section === "traces" && discovery.osDatabase ? (
        <div className="list-head">
          <div className="db-pair">
            <p><span>Database</span><strong>{discovery.osDatabase}</strong></p>
            <p><span>Table</span><strong>agno_traces</strong></p>
          </div>
          <div className="segmented" role="tablist" aria-label="Group traces">
            <button type="button" role="tab" aria-selected={traceGroup === "sessions"} onClick={() => setTraceGroup("sessions")}>Sessions</button>
            <button type="button" role="tab" aria-selected={traceGroup === "runs"} onClick={() => setTraceGroup("runs")}>Runs</button>
          </div>
        </div>
      ) : null}
      {memoryMode && discovery.osDatabase ? (
        <div className="list-head">
          <div className="db-pair">
            <p><span>Database</span><strong>{discovery.osDatabase}</strong></p>
            <p><span>Table</span><strong>{tableName}</strong></p>
          </div>
        </div>
      ) : null}
      {section === "sessions" && discovery.osDatabase ? (
        <div className="list-head">
          <div className="db-pair">
            <p><span>Database</span><strong>{discovery.osDatabase}</strong></p>
            <p><span>Table</span><strong>{tableName}</strong></p>
          </div>
          <label className="view-select">
            <span>View:</span>
            <select aria-label="View" value={view} onChange={(event) => setView(event.target.value)}>
              <option value="all">All</option>
              <option value="agent">Agents</option>
              <option value="team">Teams</option>
              <option value="workflow">Workflows</option>
            </select>
          </label>
        </div>
      ) : null}
      {evalMode && discovery.osDatabase ? (
        <div className="list-head">
          <div className="db-pair">
            <p><span>Database</span><strong>{discovery.osDatabase}</strong></p>
            <p><span>Table</span><strong>{tableName}</strong></p>
          </div>
          <label className="view-select">
            <span>View:</span>
            <select aria-label="View" value={view} onChange={(event) => setView(event.target.value)}>
              <option value="all">All</option>
              <option value="accuracy">Accuracy</option>
              <option value="reliability">Reliability</option>
              <option value="performance">Performance</option>
            </select>
          </label>
        </div>
      ) : null}
      {section === "filesystem" ? (
        <div className="fs-tools">
          <label>
            Agent
            <select aria-label="File agent" value={fileAgent} onChange={(event) => setFileAgent(event.target.value)}>
              <option value="all">All agents</option>
              {discovery.agents.map((agent) => (
                <option key={agent.id} value={agent.id}>{agent.name}</option>
              ))}
            </select>
          </label>
          <label>
            Namespace
            <select aria-label="Namespace" value="all" disabled={fileAgent === "all"}>
              <option value="all">{fileAgent === "all" ? "Select an agent first" : "All agent files"}</option>
            </select>
          </label>
        </div>
      ) : null}
      {load.state === "loading" ? <p className="muted">Loading</p> : null}
      {load.state === "error" || detailError ? <p role="alert">Failed to load</p> : null}
      {load.state === "ready" && shown.length === 0 && !selectable && !headed ? <p className="muted">No records</p> : null}
      {note ? <p className="muted">{note}</p> : null}
      {section === "users" && load.state === "ready" ? (
        <div className="user-stats">
          <p>Users by status</p>
          <strong>{load.records.length} {load.records.length === 1 ? "user" : "users"}</strong>
          <span>{load.records.filter((record) => record.status === "active" || record.disabled !== true).length} Active</span>
        </div>
      ) : null}
      {section === "users" ? <UserCreator client={client} busy={busy} onCreated={reload} /> : null}
      {section === "service-accounts" ? (
        <>
          <p className="muted">Create service accounts with access tokens for services to call this OS.</p>
          <AccountCreator client={client} busy={busy} onCreated={reload} />
        </>
      ) : null}
      {!selectable && path && section !== "schedules" && section !== "queue" ? (
        <input
          className="filter"
          aria-label="Filter"
          placeholder={section === "filesystem" ? "Search file contents" : "Enter filter query"}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      ) : null}
      {load.state === "ready" && (shown.length > 0 || selectable || headed) ? (
        <div className={selectable ? "table-card" : "table-frame"}>
        {listMode ? (
          <div className="table-tools">
            <button type="button" className="export-button" aria-label="Export" onClick={exportRows}>
              <svg className="icon" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 11.5V3M5.2 5.5 8 2.8 10.8 5.5M3 13.2h10" /></svg>
            </button>
            {section === "sessions" && picked.length > 0 ? (
              <button type="button" disabled={busy} onClick={() => void removeSessions()}>Delete</button>
            ) : null}
            <input
              className="filter"
              aria-label="Filter"
              placeholder="Enter filter query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <select aria-label="Time range" value={span} onChange={(event) => setSpan(event.target.value)}>
              <option value="all">All time</option>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </select>
          </div>
        ) : null}
        <table className="grid">
          <thead>
            <tr>
              {selectable ? (
                <th className="check">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={allPicked}
                    onChange={() => setPicked(allPicked ? [] : visibleIds)}
                  />
                </th>
              ) : null}
              {columns.map((column) => (
                <th key={column.label}>{column.label}</th>
              ))}
              {showNotes ? <th>Notes</th> : null}
              {showStatus ? <th>Status</th> : null}
              {selectable ? null : <th />}
            </tr>
          </thead>
          <tbody>
            {shown.map((record) => {
              const id = sectionRecordId(section, record);
              const status = statusText(record, section, mode);
              return (
                <tr key={id || recordTitle(record)} onClick={() => { if (selectable && showOpen && id) openRecord(id); }}>
                  {selectable ? (
                    <td className="check" onClick={(event) => event.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={`Select ${recordTitle(record)}`}
                        checked={id ? picked.includes(id) : false}
                        onChange={() => {
                          if (!id) return;
                          setPicked((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
                        }}
                      />
                    </td>
                  ) : null}
                  {columns.map((column, index) => (
                    <td key={column.label} className={column.mono ? "mono" : undefined}>
                      {index === 0 && selectable && showOpen && id ? (
                        <button type="button" className="sr-only" aria-label="Open" onClick={(event) => { event.stopPropagation(); openRecord(id); }}>Open</button>
                      ) : null}
                      {column.label === "Primitive" ? <span className="primitive"><i aria-hidden="true" />{column.value(record)}</span> : column.value(record)}
                    </td>
                  ))}
                  {showNotes ? <td className="details">{notes(record)}</td> : null}
                  {showStatus ? <td>{status ? <em className="pill">{status}</em> : "—"}</td> : null}
                  {selectable ? null : (
                  <td className="row-actions">
                    {showOpen && id ? (
                      <button type="button" className="open-icon" aria-label="Open" onClick={() => openRecord(id)}>
                        <Icon name="chevron" />
                      </button>
                    ) : null}
                    {showCompany && id ? (
                      <button type="button" disabled={busy} onClick={() => toggleRoutine(record)}>
                        {record.enabled === true ? "Disable" : "Enable"}
                      </button>
                    ) : null}
                    {showSchedule && id ? (
                      <>
                        <button type="button" disabled={busy} onClick={() => toggleSchedule(record)}>
                          {record.enabled === true ? "Disable" : "Enable"}
                        </button>
                        <button type="button" disabled={busy} onClick={() => triggerSchedule(record)}>
                          Run now
                        </button>
                      </>
                    ) : null}
                    {showKnowledge && id ? (
                      <button type="button" disabled={busy} onClick={() => removeKnowledge(id)}>
                        Delete
                      </button>
                    ) : null}
                    {section === "users" && id ? (
                      <button type="button" disabled={busy} onClick={() => void removeUser(id)}>Delete</button>
                    ) : null}
                    {section === "service-accounts" && id ? (
                      <button type="button" disabled={busy} onClick={() => void removeAccount(id)}>Delete</button>
                    ) : null}
                    {showApproval && id && record.status === "pending" ? (
                      <>
                        <button type="button" disabled={busy} onClick={() => resolveApproval(id, "approved")}>
                          Approve
                        </button>
                        <button type="button" disabled={busy} onClick={() => resolveApproval(id, "rejected")}>
                          Reject
                        </button>
                      </>
                    ) : null}
                  </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {shown.length === 0 ? <p className="muted empty-row">No records</p> : null}
        </div>
      ) : null}
      {detail ? <pre className="detail">{detail}</pre> : null}
      {showKnowledge ? (
        <form onSubmit={addKnowledge} className="stack add-form">
          <label>
            Content
            <textarea aria-label="Content" value={draft} onChange={(event) => setDraft(event.target.value)} rows={3} />
          </label>
          <button type="submit" disabled={busy}>
            Add content
          </button>
        </form>
      ) : null}
    </section>
  );
}

function ApprovalList({
  records,
  busy,
  onResolve,
}: {
  records: Record<string, unknown>[];
  busy: boolean;
  onResolve: (id: string, status: "approved" | "rejected") => void;
}) {
  return (
    <section className="data-page" aria-label="Approvals">
      <div className="list-head">
        <h2>Approvals</h2>
        <label className="view-select">
          <span>View:</span>
          <select aria-label="View" defaultValue="all">
            <option value="all">All</option>
          </select>
        </label>
      </div>
      {records.length === 0 ? <p className="muted">No records</p> : (
        <ul className="approval-list">
          {records.map((record) => {
            const id = recordId(record);
            const pending = record.status === "pending";
            const status = statusText(record, "approvals", "default");
            return (
              <li key={id || recordTitle(record)}>
                <div>
                  <strong>{recordTitle(record)}</strong>
                  {status ? <em className="pill">{status}</em> : null}
                </div>
                {pending && id ? (
                  <div className="row-actions">
                    <button type="button" disabled={busy} onClick={() => onResolve(id, "rejected")}>Reject</button>
                    <button type="button" disabled={busy} onClick={() => onResolve(id, "approved")}>Approve</button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ScheduleList({
  records,
  busy,
  onToggle,
  onRun,
}: {
  records: Record<string, unknown>[];
  busy: boolean;
  onToggle: (record: Record<string, unknown>) => void;
  onRun: (record: Record<string, unknown>) => void;
}) {
  return (
    <section className="data-page" aria-label="Scheduler">
      {records.length === 0 ? <p className="muted">No records</p> : (
        <>
          <div className="schedule-head">
            <span>Name</span>
            <span>Cron</span>
            <span>Endpoint</span>
            <span />
          </div>
          <ul className="schedule-list">
            {records.map((record) => {
              const id = recordId(record);
              return (
                <li key={id || recordTitle(record)}>
                  <strong>{recordTitle(record)}</strong>
                  <code>{field(record, "cron_expr")}</code>
                  <code>{field(record, "endpoint")}</code>
                  <div className="row-actions">
                    <button type="button" disabled={busy || !id} onClick={() => onToggle(record)}>
                      {record.enabled === true ? "Disable" : "Enable"}
                    </button>
                    <button type="button" disabled={busy || !id} onClick={() => onRun(record)}>Run now</button>
                  </div>
                  <p className="meta">Next run {shortDate(record.next_run_at)} · Updated {shortDate(record.updated_at)}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function UserCreator({ client, busy, onCreated }: { client: AgentOsClient; busy: boolean; onCreated: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const id = String(data.get("id") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    if (!id) return;
    setFailed(false);
    try {
      await client.postJson("/users", { id, name: name || null, email: email || null });
      setOpen(false);
      await onCreated();
    } catch {
      setFailed(true);
    }
  }

  if (!open) return <button type="button" className="btn-dark" onClick={() => setOpen(true)}>Add user</button>;
  return (
    <form className="inline-create" onSubmit={(event) => void submit(event)}>
      <input name="id" aria-label="USER ID" placeholder="User id" required />
      <input name="name" aria-label="USER NAME" placeholder="Name" />
      <input name="email" aria-label="USER EMAIL" placeholder="Email" />
      <button type="submit" className="btn-dark" disabled={busy}>Create</button>
      <button type="button" className="btn-soft" onClick={() => setOpen(false)}>Cancel</button>
      {failed ? <p role="alert">Save failed</p> : null}
    </form>
  );
}

function AccountCreator({ client, busy, onCreated }: { client: AgentOsClient; busy: boolean; onCreated: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    if (!name) return;
    setFailed(false);
    try {
      const created = await client.postJson("/service-accounts", { name });
      setToken(isRecord(created) && typeof created.token === "string" ? created.token : "");
      setOpen(false);
      await onCreated();
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className="inline-create">
      {open ? (
        <form onSubmit={(event) => void submit(event)}>
          <input name="name" aria-label="ACCOUNT NAME" placeholder="Account name" required />
          <button type="submit" className="btn-dark" disabled={busy}>Create</button>
          <button type="button" className="btn-soft" onClick={() => setOpen(false)}>Cancel</button>
        </form>
      ) : (
        <button type="button" className="btn-dark" onClick={() => setOpen(true)}>Add account</button>
      )}
      {token ? <p role="status">Token {token}</p> : null}
      {failed ? <p role="alert">Save failed</p> : null}
    </div>
  );
}
