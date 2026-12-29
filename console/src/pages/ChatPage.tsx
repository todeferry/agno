import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import type { AgentOsClient } from "../agentos";
import { knownTarget, type Discovery } from "../discovery";
import { Icon } from "../icons";
import { isRecord, listRecords, recordId, recordTitle, type Target } from "../records";

const FALLBACK_PROMPTS = [
  "Check platform health and explain anything that needs attention.",
  "Review the configured sources and explain what changed.",
  "Propose up to three improvements, with evidence and acceptance criteria.",
];

type SpanLine = { kind: "start" | "tool" | "error" | "time"; title: string; detail?: string; duration?: string; body?: string };
type RunFigures = { input?: number; output?: number; total?: number; firstToken?: string; duration?: string };
type Turn = { role: "user" | "assistant"; text: string; spans?: SpanLine[]; toolCount?: number; headline?: string; figures?: RunFigures; failed?: boolean; pending?: boolean };

function TraceIcon({ kind }: { kind: SpanLine["kind"] | "chevron" }) {
  const paths: Record<string, string[]> = {
    start: ["M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z", "m3.3 7 8.7 5 8.7-5", "M12 22V12"],
    tool: ["m15 12-8.373 8.373a1 1 0 1 1-3-3L12 9", "m18 15 4-4", "m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172V7l-2.26-2.26a6 6 0 0 0-4.202-1.756L9 2.96l.92.82A6 6 0 0 1 12 8.4z"],
    error: ["M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z", "m3.3 7 8.7 5 8.7-5", "M12 22V12"],
    time: ["M12 6v6l4 2", "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20"],
    chevron: ["m6 9 6 6 6-6"],
  };
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {(paths[kind] ?? []).map((path) => <path key={path} d={path} />)}
    </svg>
  );
}

function ActionIcon({ kind }: { kind: "copy" | "check" | "refresh" | "continue" | "metrics" }) {
  if (kind === "copy") {
    return (
      <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
        <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
        <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
      </svg>
    );
  }
  const paths: Record<string, string[]> = {
    check: ["M20 6 9 17l-5-5"],
    refresh: ["M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5", "M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16", "M16 16h5v5"],
    continue: ["M16 12H3", "M16 6H3", "M10 18H3", "M21 6v10a2 2 0 0 1-2 2h-5", "m16 16-2 2 2 2"],
    metrics: ["M13 17V9", "M18 17V5", "M3 3v16a2 2 0 0 0 2 2h16", "M8 17v-3"],
  };
  return (
    <svg className={kind === "refresh" ? "icon is-refresh" : "icon"} viewBox="0 0 24 24" aria-hidden="true">
      {(paths[kind] ?? []).map((path) => <path key={path} d={path} />)}
    </svg>
  );
}

function HoverTip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <span className="tip">
      {children}
      <span className="tip-bubble" role="tooltip">{label}</span>
    </span>
  );
}

function RichText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((part, index) => (
        part.startsWith("**") && part.endsWith("**") ? <strong key={index}>{part.slice(2, -2)}</strong> : <span key={index}>{part}</span>
      ))}
    </>
  );
}

function promptsFor(body: unknown, id: string): string[] {
  if (!isRecord(body) || !isRecord(body.manifest) || !isRecord(body.manifest[id])) return [];
  const prompts = body.manifest[id].quick_prompts;
  if (!Array.isArray(prompts)) return [];
  return prompts.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function targetValue(kind: string, id: string): string {
  return `${kind}:${id}`;
}

function parseTarget(value: string): { kind: "agent" | "team" | "workflow"; id: string } | null {
  const splitAt = value.indexOf(":");
  if (splitAt <= 0) {
    return null;
  }
  const kind = value.slice(0, splitAt);
  const id = value.slice(splitAt + 1);
  if ((kind !== "agent" && kind !== "team" && kind !== "workflow") || !id) {
    return null;
  }
  return { kind, id };
}

function apiRoot(kind: "agent" | "team" | "workflow"): string {
  if (kind === "team") return "teams";
  if (kind === "workflow") return "workflows";
  return "agents";
}

export function ChatPage({ client, discovery }: { client: AgentOsClient; discovery: Discovery }) {
  const [params] = useSearchParams();
  const selectable = [
    ...discovery.teams.map((team) => ({ ...team, kind: "team" as const })),
    ...discovery.agents.map((agent) => ({ ...agent, kind: "agent" as const })),
    ...discovery.engineers.map((engineer) => ({ ...engineer, kind: "agent" as const })),
  ];
  const requested = params.get("target");
  const initial = selectable.some((item) => targetValue(item.kind, item.id) === requested)
    ? requested ?? ""
    : selectable[0]
      ? targetValue(selectable[0].kind, selectable[0].id)
      : "";
  const [selected, setSelected] = useState(initial);
  const [extraTarget, setExtraTarget] = useState<Target | null>(null);
  const [draft, setDraft] = useState(params.get("draft") ?? "");
  const [sessionByTarget, setSessionByTarget] = useState<Record<string, string>>({});
  const [turns, setTurns] = useState<Turn[]>([]);
  const [sessionTitle, setSessionTitle] = useState("");
  const generation = useRef(0);
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [memories, setMemories] = useState<Record<string, unknown>[]>([]);
  const [memoryUser, setMemoryUser] = useState("");
  const [modelOpen, setModelOpen] = useState(false);
  const [modelLabel, setModelLabel] = useState("");
  const [savedSessions, setSavedSessions] = useState<Record<string, unknown>[]>([]);
  const [prompts, setPrompts] = useState<Record<string, string[]>>({});
  const [showAll, setShowAll] = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [background, setBackground] = useState(true);
  const [metricsOpen, setMetricsOpen] = useState<number | null>(null);
  const [copiedAt, setCopiedAt] = useState<number | null>(null);
  const [regenFor, setRegenFor] = useState<number | null>(null);
  const [regenNote, setRegenNote] = useState("");
  const [preserveOriginal, setPreserveOriginal] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);

  const current = selectable.find((item) => targetValue(item.kind, item.id) === selected)
    ?? (extraTarget && targetValue(extraTarget.kind, extraTarget.id) === selected ? extraTarget : undefined);
  const sessionId = sessionByTarget[selected];
  const promptList = prompts[parseTarget(selected)?.id ?? ""] ?? FALLBACK_PROMPTS;

  useEffect(() => {
    const requestedTarget = params.get("target");
    const parsed = requestedTarget ? parseTarget(requestedTarget) : null;
    if (!parsed) return;
    const known =
      parsed.kind === "team"
        ? discovery.teams.some((item) => item.id === parsed.id)
        : parsed.kind === "workflow"
          ? discovery.workflows.some((item) => item.id === parsed.id)
          : [...discovery.agents, ...discovery.engineers].some((item) => item.id === parsed.id);
    if (known) return;
    let cancelled = false;
    client
      .get(`/${apiRoot(parsed.kind)}/${encodeURIComponent(parsed.id)}`)
      .then((body) => {
        if (cancelled || !isRecord(body) || typeof body.id !== "string") return;
        const name = typeof body.name === "string" && body.name.trim() ? body.name : body.id;
        setExtraTarget({ id: body.id, name, kind: parsed.kind });
        setSelected(targetValue(parsed.kind, body.id));
      })
      .catch(() => {
        /* an unpublished draft is not a chat target */
      });
    return () => {
      cancelled = true;
    };
  }, [client, discovery.agents, discovery.engineers, discovery.teams, discovery.workflows, params]);

  useEffect(() => {
    let cancelled = false;
    client
      .get("/config")
      .then((body) => {
        if (cancelled || !isRecord(body) || !isRecord(body.manifest)) return;
        const next: Record<string, string[]> = {};
        for (const [id, value] of Object.entries(body.manifest)) {
          const prompts = promptsFor({ manifest: { [id]: value } }, id);
          if (prompts.length > 0) next[id] = prompts;
        }
        if (!cancelled) setPrompts(next);
      })
      .catch(() => {
        if (!cancelled) setPrompts({});
      });
    return () => {
      cancelled = true;
    };
  }, [client]);

  useEffect(() => {
    const target = parseTarget(selected);
    if (!target) {
      return;
    }
    let cancelled = false;
    const query = `/sessions?type=${target.kind}&component_id=${encodeURIComponent(target.id)}&limit=20`;
    client
      .get(query)
      .then((body) => {
        if (!cancelled) setSavedSessions(listRecords(body));
      })
      .catch(() => {
        if (!cancelled) setSavedSessions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [client, selected]);

  useEffect(() => {
    if (!detailOpen) return;
    const target = parseTarget(selected);
    if (!target) return;
    let cancelled = false;
    const path = `/${apiRoot(target.kind)}/${target.id}`;
    client.get(path).then((body) => {
      if (!cancelled) setDetail(isRecord(body) ? body : null);
    }).catch(() => {
      if (!cancelled) setDetail(null);
    });
    return () => {
      cancelled = true;
    };
  }, [client, detailOpen, selected]);

  useEffect(() => {
    if (!memoryOpen) return;
    let cancelled = false;
    Promise.all([client.get("/users").catch(() => null), client.get("/memories?limit=20").catch(() => null)]).then(([users, body]) => {
      if (cancelled) return;
      const user = listRecords(users)[0];
      setMemoryUser(user ? recordId(user) : "");
      setMemories(listRecords(body));
    });
    return () => {
      cancelled = true;
    };
  }, [client, memoryOpen]);

  useEffect(() => {
    setModelOpen(false);
    setModelLabel("");
    setDetail(null);
  }, [selected]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    await sendMessage(draft.trim());
  }

  async function sendMessage(text: string, options?: { replaceAt?: number }) {
    const target = parseTarget(selected);
    if (!text || !target || sending) {
      return;
    }
    const pool =
      target.kind === "team"
        ? [...discovery.teams, ...(extraTarget?.kind === "team" ? [extraTarget] : [])]
        : target.kind === "workflow"
          ? [...discovery.workflows, ...(extraTarget?.kind === "workflow" ? [extraTarget] : [])]
          : [...discovery.agents, ...discovery.engineers, ...(extraTarget?.kind === "agent" ? [extraTarget] : [])];
    const allowed = knownTarget(pool, target.kind, target.id);
    if (!allowed) {
      return;
    }
    const ticket = generation.current + 1;
    generation.current = ticket;
    setSending(true);
    setError(false);
    if (options?.replaceAt == null) setDraft("");
    setSessionTitle((title) => title || text);
    const pending = { role: "assistant" as const, text: "", pending: true, headline: "Working...", spans: [{ kind: "start" as const, title: "Run Started" }] };
    setTurns((currentTurns) => (
      options?.replaceAt == null
        ? [...currentTurns, { role: "user" as const, text }, pending]
        : currentTurns.map((turn, turnIndex) => (turnIndex === options.replaceAt ? pending : turn))
    ));
    const form = new FormData();
    form.set("message", text);
    form.set("stream", "false");
    form.set("background", background ? "true" : "false");
    const sessionId = sessionByTarget[selected];
    if (sessionId) {
      form.set("session_id", sessionId);
    }
    const path = `/${apiRoot(target.kind)}/${target.id}/runs`;
    try {
      let body = await client.postForm(path, form);
      let activity = readActivity(body);
      let sessionForPoll = activity.sessionId || sessionId;
      for (let attempt = 0; activity.pending && activity.runId && sessionForPoll && attempt < 45; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        if (generation.current !== ticket) return;
        const runPath = `/${apiRoot(target.kind)}/${target.id}/runs/${activity.runId}?session_id=${encodeURIComponent(sessionForPoll)}`;
        body = await client.get(runPath);
        activity = readActivity(body);
        if (activity.sessionId) sessionForPoll = activity.sessionId;
      }
      if (generation.current !== ticket) return;
      if (activity.sessionId) {
        setSessionByTarget((currentSessions) => ({ ...currentSessions, [selected]: activity.sessionId as string }));
      }
      replacePending(setTurns, activity.turn);
    } catch {
      if (generation.current !== ticket) return;
      setError(true);
      if (options?.replaceAt == null) setDraft(text);
      replacePending(setTurns, { role: "assistant", text: "Failed to load", failed: true });
    } finally {
      if (generation.current === ticket) setSending(false);
    }
  }

  async function openSaved(session: Record<string, unknown>) {
    const id = recordId(session);
    const target = parseTarget(selected);
    if (!id || !target) {
      return;
    }
    setError(false);
    try {
      const body = await client.get(`/sessions/${id}`);
      setTurns(turnsFromHistory(body));
      setSessionTitle(isRecord(body) && typeof body.session_name === "string" ? body.session_name : recordTitle(session));
      setSessionByTarget((currentSessions) => ({ ...currentSessions, [selected]: id }));
      setSessionsOpen(false);
      try {
        const runs = await client.get(`/sessions/${id}/runs`);
        const fromRuns = turnsFromRuns(runs);
        if (fromRuns.length > 0) setTurns(fromRuns);
      } catch {
        // The session transcript is already visible. Run details are optional.
      }
    } catch {
      setError(true);
    }
  }

  async function forkSession() {
    const target = parseTarget(selected);
    if (!target || !sessionId || sending) {
      return;
    }
    const path = `/${apiRoot(target.kind)}/${target.id}/sessions/${sessionId}/fork`;
    setSending(true);
    setError(false);
    try {
      const body = await client.post(path);
      const forked = isRecord(body) && typeof body.session_id === "string" ? body.session_id : "";
      if (!forked) {
        setError(true);
        return;
      }
      setSessionByTarget((currentSessions) => ({ ...currentSessions, [selected]: forked }));
    } catch {
      setError(true);
    } finally {
      setSending(false);
    }
  }

  function onDraftKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return;
    }
    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  async function showModel() {
    if (modelOpen) {
      setModelOpen(false);
      return;
    }
    const target = parseTarget(selected);
    setModelOpen(true);
    if (!target || modelLabel) return;
    try {
      const body = await client.get(`/${apiRoot(target.kind)}/${target.id}`);
      if (isRecord(body) && isRecord(body.model)) {
        const provider = typeof body.model.provider === "string" ? body.model.provider : "";
        const name = typeof body.model.model === "string" ? body.model.model : "";
        setModelLabel([provider, name].filter(Boolean).join(" · "));
      }
    } catch {
      setModelLabel("");
    }
  }

  function newSession() {
    generation.current += 1;
    setTurns([]);
    setSessionTitle("");
    setSessionByTarget((currentSessions) => {
      const next = { ...currentSessions };
      delete next[selected];
      return next;
    });
  }

  return (
    <section className="chat" aria-label="Chat">
      <div className="chat-toolbar">
        <div className="chat-crumb">
        <div className="agent-switch">
          <span>Agents</span>
          <strong>{current?.name ?? "Select"}</strong>
          <Icon name="chevron" />
          <select
            aria-label="Agent"
            value={selected}
            onChange={(event) => {
              generation.current += 1;
              setSelected(event.target.value);
              setTurns([]);
              setSessionTitle("");
              setShowAll(false);
            }}
          >
            <optgroup label="Teams">
              {discovery.teams.map((team) => (
                <option key={team.id} value={targetValue("team", team.id)}>
                  {team.name}
                </option>
              ))}
              {extraTarget?.kind === "team" && !discovery.teams.some((team) => team.id === extraTarget.id) ? (
                <option value={targetValue("team", extraTarget.id)}>{extraTarget.name}</option>
              ) : null}
            </optgroup>
            <optgroup label="Agents">
              {discovery.agents.map((agent) => (
                <option key={agent.id} value={targetValue("agent", agent.id)}>
                  {agent.name}
                </option>
              ))}
              {extraTarget?.kind === "agent" && !discovery.agents.some((agent) => agent.id === extraTarget.id) ? (
                <option value={targetValue("agent", extraTarget.id)}>{extraTarget.name}</option>
              ) : null}
            </optgroup>
            {discovery.workflows.length > 0 || extraTarget?.kind === "workflow" ? (
              <optgroup label="Workflows">
                {discovery.workflows.map((workflow) => (
                  <option key={workflow.id} value={targetValue("workflow", workflow.id)}>
                    {workflow.name}
                  </option>
                ))}
                {extraTarget?.kind === "workflow" && !discovery.workflows.some((workflow) => workflow.id === extraTarget.id) ? (
                  <option value={targetValue("workflow", extraTarget.id)}>{extraTarget.name}</option>
                ) : null}
              </optgroup>
            ) : null}
            {discovery.engineers.length > 0 ? (
              <optgroup label="Engineers">
                {discovery.engineers.map((engineer) => (
                  <option key={engineer.id} value={targetValue("agent", engineer.id)}>
                    {engineer.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
        </div>
        {sessionTitle ? <span className="session-crumb">/ {sessionTitle}</span> : null}
        </div>
        <div className="chat-icons">
          <button type="button" aria-label="Memory" aria-expanded={memoryOpen} onClick={() => { setMemoryOpen((open) => !open); setDetailOpen(false); setSessionsOpen(false); }}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 19v-3" /><path d="M10 19v-3" /><path d="M14 19v-3" /><path d="M18 19v-3" />
              <path d="M8 11V9" /><path d="M16 11V9" /><path d="M12 11V9" /><path d="M2 15h20" />
              <path d="M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v1.1a2 2 0 0 0 0 3.8V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5.1a2 2 0 0 0 0-3.8Z" />
            </svg>
          </button>
          <button type="button" aria-label="Agent details" aria-expanded={detailOpen} onClick={() => { setDetailOpen((open) => !open); setMemoryOpen(false); setSessionsOpen(false); }}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" />
            </svg>
          </button>
          <button type="button" aria-label="Sessions" aria-expanded={sessionsOpen} onClick={() => { setSessionsOpen((open) => !open); setMemoryOpen(false); setDetailOpen(false); }}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v6h6" />
            </svg>
          </button>
          <button type="button" aria-label="Fork session" disabled={!sessionId || sending} onClick={() => void forkSession()}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 3v12" /><circle cx="18" cy="6" r="3" /><circle cx="6" cy="18" r="3" />
              <path d="M15 6a9 9 0 0 0-9 9" /><path d="M18 15v6" /><path d="M21 18h-6" />
            </svg>
          </button>
          <button type="button" className="is-plus" aria-label="New session" onClick={newSession} disabled={turns.length === 0 && !sessionId}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" /><path d="M12 5v14" /></svg>
          </button>
        </div>
      </div>
      {memoryOpen ? (
        <aside className="chat-drawer" aria-label="Memory">
          <header>
            <h2>Memory</h2>
            <button type="button" aria-label="Close" onClick={() => setMemoryOpen(false)}>Close</button>
          </header>
          <p><span>User ID</span><strong>{memoryUser || "—"}</strong></p>
          {memories.length === 0 ? (
            <p className="muted">You do not have any memories yet. Start chatting to your agent and your memories will be logged here.</p>
          ) : (
            <ul>
              {memories.map((record) => <li key={recordId(record) || recordTitle(record)}>{memoryLine(record)}</li>)}
            </ul>
          )}
        </aside>
      ) : null}
      {detailOpen ? <DetailDrawer record={detail} name={current?.name ?? ""} onClose={() => setDetailOpen(false)} /> : null}
      {sessionsOpen ? (
        <aside className="chat-drawer" aria-label="Sessions">
          <header>
            <h2>Sessions</h2>
            <button type="button" aria-label="Close" onClick={() => setSessionsOpen(false)}>Close</button>
          </header>
          {savedSessions.length === 0 ? <p className="muted">No sessions</p> : (
            <ul>
              {savedSessions.map((session) => (
                <li key={recordId(session) || recordTitle(session)}>
                  <button type="button" onClick={() => void openSaved(session)}>{recordTitle(session)}</button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      ) : null}

      <div className="chat-stream">
        {turns.length === 0 ? (
          <div className="chat-empty">
            <h2>New Session</h2>
            <p>Enter your input to get started with your agent.</p>
          </div>
        ) : (
          <div className="transcript" aria-live="polite">
            {turns.map((turn, index) => (
              <div key={`${turn.role}-${index}`} className={turn.role === "user" ? "turn is-user" : "turn"}>
                {turn.role === "user" ? <i className="mark" aria-hidden="true" /> : null}
                {turn.role === "assistant" && turn.toolCount ? (
                  <p className="tool-pill">
                    <TraceIcon kind="tool" />
                    <span>{turn.toolCount} {turn.toolCount === 1 ? "TOOL" : "TOOLS"} CALLED</span>
                    <TraceIcon kind="chevron" />
                  </p>
                ) : null}
                {turn.role === "assistant" && (turn.pending || (turn.spans && turn.spans.length > 0)) ? (
                  <details className="work" open>
                    <summary>
                      <i className="mark" aria-hidden="true" />
                      <TraceIcon kind="chevron" />
                      <span><RichText text={turn.headline || turn.text || "Run"} /></span>
                    </summary>
                    <ol>
                      {(turn.spans ?? []).filter((span) => span.kind !== "time").map((span, spanIndex) => (
                        <li key={`${span.kind}-${span.title}-${spanIndex}`}>
                          {span.kind === "tool" ? (
                            <details>
                              <summary>
                                <TraceIcon kind="tool" />
                                <span className="span-name">{span.title}</span>
                                {span.detail ? <span className="span-detail">{span.detail}</span> : null}
                                {span.duration ? <span className="span-time">{span.duration}</span> : null}
                                <TraceIcon kind="chevron" />
                              </summary>
                              {span.body ? <pre>{span.body}</pre> : null}
                            </details>
                          ) : (
                            <>
                              <TraceIcon kind={span.kind} />
                              <span>{span.title}</span>
                            </>
                          )}
                        </li>
                      ))}
                    </ol>
                    {(turn.spans ?? []).filter((span) => span.kind === "time").map((span) => (
                      <p key={span.title} className="span-when"><TraceIcon kind="time" /><span>{span.title}</span></p>
                    ))}
                    {turn.pending ? null : (
                    <div className="run-actions">
                      <HoverTip label="Copy response">
                        <button
                          type="button"
                          aria-label="Copy response"
                          onClick={() => {
                            const value = turn.text || turn.headline || "";
                            void navigator.clipboard?.writeText(value).then(() => {
                              setCopiedAt(index);
                              window.setTimeout(() => setCopiedAt((current) => (current === index ? null : current)), 1000);
                            });
                          }}
                        >
                          <ActionIcon kind={copiedAt === index ? "check" : "copy"} />
                        </button>
                      </HoverTip>
                      <HoverTip label="Regenerate response">
                        <button
                          type="button"
                          aria-label="Regenerate"
                          aria-expanded={regenFor === index}
                          onClick={() => {
                            setMetricsOpen(null);
                            setRegenNote("");
                            setPreserveOriginal(false);
                            setRegenFor((current) => (current === index ? null : index));
                          }}
                        >
                          <ActionIcon kind="refresh" />
                        </button>
                        {regenFor === index ? (
                          <div className="regen-pop" role="dialog" aria-label="Regenerate output">
                            <strong>Regenerate output</strong>
                            <div className="regen-head"><span>Additional information</span><span>Optional</span></div>
                            <textarea
                              aria-label="Additional information"
                              placeholder="Provide additional instructions to steer the regenerated response..."
                              value={regenNote}
                              onChange={(event) => setRegenNote(event.target.value)}
                            />
                            <div className="regen-row">
                              <span>Preserve original</span>
                              <button type="button" className="switch" role="switch" aria-label="Preserve original" aria-checked={preserveOriginal} onClick={() => setPreserveOriginal((value) => !value)} />
                            </div>
                            <div className="regen-actions">
                              <button type="button" onClick={() => setRegenFor(null)}>Cancel</button>
                              <button
                                type="button"
                                className="is-confirm"
                                disabled={sending}
                                onClick={() => {
                                  const prior = [...turns.slice(0, index)].reverse().find((item) => item.role === "user");
                                  if (!prior?.text) return;
                                  const note = regenNote.trim();
                                  const message = note ? `${prior.text}\n\n${note}` : prior.text;
                                  setRegenFor(null);
                                  void sendMessage(message, preserveOriginal ? undefined : { replaceAt: index });
                                }}
                              >
                                Confirm
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </HoverTip>
                      <HoverTip label="Continue from this run output">
                        <button
                          type="button"
                          aria-label="Continue from Run end"
                          onClick={() => {
                            setContinuing(true);
                            messageRef.current?.focus();
                          }}
                        >
                          <ActionIcon kind="continue" />
                        </button>
                      </HoverTip>
                      <HoverTip label="View run metrics">
                        <button type="button" aria-label="View run metrics" aria-expanded={metricsOpen === index} onClick={() => { setRegenFor(null); setMetricsOpen((current) => current === index ? null : index); }}>
                          <ActionIcon kind="metrics" />
                        </button>
                        {metricsOpen === index ? (
                          <div className="metrics-pop" role="dialog" aria-label="Run metrics">
                            <strong>Run Metrics</strong>
                            <p><span>Input Tokens</span><b>{formatCount(turn.figures?.input)}</b></p>
                            <p><span>Output Tokens</span><b>{formatCount(turn.figures?.output)}</b></p>
                            <p><span>Total Tokens</span><b>{formatCount(turn.figures?.total)}</b></p>
                            <p><span>Time To First Token</span><b>{turn.figures?.firstToken || "—"}</b></p>
                            <p><span>Run Duration</span><b>{turn.figures?.duration || "—"}</b></p>
                          </div>
                        ) : null}
                      </HoverTip>
                    </div>
                    )}
                  </details>
                ) : null}
                {turn.text && !turn.failed && !(turn.spans && turn.spans.length > 0) ? <p className="reply"><RichText text={turn.text} /></p> : null}
              </div>
            ))}
          </div>
        )}
        {error ? <p role="alert">Failed to load</p> : null}
        {turns.length === 0 ? (
          <>
            {promptList.length > 3 ? (
              <button type="button" className="show-all" onClick={() => setShowAll((open) => !open)}>
                {showAll ? "Close" : "Show all"}
              </button>
            ) : null}
            <div className="suggestions">
              {(showAll ? promptList : promptList.slice(0, 3)).map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => setDraft(suggestion)}>
                  {suggestion}
                </button>
              ))}
            </div>
          </>
        ) : null}
      </div>

      <form className="composer" onSubmit={onSubmit}>
        {continuing ? (
          <p className="continue-chip">
            <span>Continue from Run end</span>
            <button type="button" aria-label="Clear continue" onClick={() => setContinuing(false)}>×</button>
          </p>
        ) : null}
        <textarea
          aria-label="Message"
          placeholder="Ask anything..."
          rows={2}
          ref={messageRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onDraftKeyDown}
        />
        {attachments.length > 0 ? <p className="attach-names">{attachments.join(", ")}</p> : null}
        <div className="composer-bar">
          <button type="button" aria-label="Attach files" onClick={() => fileRef.current?.click()}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M13.234 20.252 21 12.3" />
              <path d="m16 6-8.414 8.586a2 2 0 0 0 0 2.828 2 2 0 0 0 2.828 0l8.414-8.586a4 4 0 0 0 0-5.656 4 4 0 0 0-5.656 0l-8.415 8.585a6 6 0 1 0 8.486 8.486" />
            </svg>
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple
            hidden
            onChange={(event) => {
              setAttachments([...(event.target.files ?? [])].map((file) => file.name));
              event.target.value = "";
            }}
          />
          <button
            type="button"
            aria-label="Run options"
            aria-expanded={optionsOpen}
            onClick={() => setOptionsOpen((open) => !open)}
          >
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 7h-9" />
              <path d="M14 17H5" />
              <circle cx="17" cy="17" r="3" />
              <circle cx="7" cy="7" r="3" />
            </svg>
          </button>
          {optionsOpen ? (
            <div className="run-options">
              <div>
                <strong>Run in background</strong>
                <p>Survives disconnects. Pick up right where you left off.</p>
              </div>
              <button
                type="button"
                className="switch"
                role="switch"
                aria-label="Run in background"
                aria-checked={background}
                onClick={() => setBackground((value) => !value)}
              />
            </div>
          ) : null}
          <span className="composer-target">
            <span className="mono-quiet">{current?.name ?? ""}</span>
            <button type="button" className="model-badge" aria-label="Model" aria-expanded={modelOpen} onClick={() => void showModel()}>
              <svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="3.2" /><path d="M8 1.8v2.2M8 12v2.2M1.8 8h2.2M12 8h2.2" /></svg>
            </button>
            {modelOpen ? <span className="model-pop">{modelLabel || "Loading"}</span> : null}
          </span>
          <button type="submit" className="is-send" aria-label="Send" disabled={sending || !selected || !draft.trim()}>
            <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m5 9 7-7 7 7" />
              <path d="M12 16V2" />
              <circle cx="12" cy="21" r="1" />
            </svg>
          </button>
        </div>
      </form>
    </section>
  );
}

function memoryLine(record: Record<string, unknown>): string {
  for (const key of ["memory", "content", "text"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return recordTitle(record);
}

function detailText(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value;
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return String(value);
  return "";
}

function DetailDrawer({ record, name, onClose }: { record: Record<string, unknown> | null; name: string; onClose: () => void }) {
  const [open, setOpen] = useState<Record<string, boolean>>({ details: true, metadata: true });
  const model = record && isRecord(record.model) ? record.model : null;
  const modelName = model && typeof model.model === "string" ? model.model : "";
  const tools = record && isRecord(record.tools) && Array.isArray(record.tools.tools) ? record.tools.tools.filter(isRecord) : [];
  const sections = [
    { id: "model", title: modelName ? `Model ${modelName}` : "Model", body: model ? [["Provider", detailText(model.provider)], ["Model", modelName]] : [] },
    { id: "database", title: "Database", body: record ? [["Database", detailText(record.db_id)]] : [] },
    { id: "tools", title: `Tools ${tools.length}`, body: tools.map((tool) => [detailText(tool.name) || "Tool", ""]) },
    { id: "sessions", title: "Sessions", body: record && isRecord(record.sessions) ? Object.entries(record.sessions).map(([key, value]) => [key, detailText(value)]) : [] },
    { id: "reasoning", title: "Reasoning", body: record && isRecord(record.reasoning) ? Object.entries(record.reasoning).map(([key, value]) => [key, detailText(value)]) : [] },
    { id: "system", title: "System Message", body: record && isRecord(record.system_message) && typeof record.system_message.instructions === "string" ? [["Instructions", record.system_message.instructions]] : [] },
    { id: "metadata", title: "Metadata", body: metadataRows(record?.metadata) },
  ];
  return (
    <aside className="chat-drawer" aria-label="Agent details">
      <header>
        <h2>{name ? `${name}'s Configuration` : "Configuration"}</h2>
        <button type="button" aria-label="Close" onClick={onClose}>Close</button>
      </header>
      <button type="button" aria-expanded={open.details ?? false} onClick={() => setOpen((current) => ({ ...current, details: !current.details }))}>Agent Details</button>
      {open.details && record ? (
        <dl>
          <div><dt>Agent Id</dt><dd>{detailText(record.id) || "—"}</dd></div>
          <div><dt>Agent Name</dt><dd>{detailText(record.name) || name}</dd></div>
        </dl>
      ) : null}
      {sections.map((section) => (
        <div key={section.id}>
          <button type="button" aria-expanded={open[section.id] ?? false} onClick={() => setOpen((current) => ({ ...current, [section.id]: !current[section.id] }))}>{section.title}</button>
          {open[section.id] ? (
            <dl>
              {section.body.filter(([label]) => label).map(([label, value]) => (
                <div key={label}><dt>{label}</dt><dd>{value || "—"}</dd></div>
              ))}
            </dl>
          ) : null}
        </div>
      ))}
    </aside>
  );
}

const PENDING_STATUSES = new Set(["PENDING", "RUNNING", "STARTED", "PAUSED", "IN_PROGRESS"]);

function replacePending(setTurns: (value: Turn[] | ((current: Turn[]) => Turn[])) => void, next: Turn) {
  setTurns((current) => {
    const copy = [...current];
    for (let index = copy.length - 1; index >= 0; index -= 1) {
      if (copy[index]?.pending) {
        copy[index] = next;
        return copy;
      }
    }
    return [...copy, next];
  });
}

function preview(value: string): string {
  const flat = value.replace(/\s+/g, " ").trim();
  if (!flat) return "";
  return flat.length > 72 ? `${flat.slice(0, 72)}…` : flat;
}

function formatCount(value: number | undefined): string {
  return typeof value === "number" ? value.toLocaleString("en-US") : "—";
}

function figuresFrom(run: Record<string, unknown>): RunFigures | undefined {
  const metrics = isRecord(run.metrics) ? run.metrics : undefined;
  if (!metrics) return undefined;
  const count = (value: unknown) => (typeof value === "number" ? value : undefined);
  const seconds = (value: unknown) => (typeof value === "number" ? `${value.toFixed(3)} s` : undefined);
  const figures: RunFigures = {
    input: count(metrics.input_tokens),
    output: count(metrics.output_tokens),
    total: count(metrics.total_tokens),
    firstToken: seconds(metrics.time_to_first_token),
    duration: seconds(metrics.duration),
  };
  if (figures.input == null && figures.output == null && figures.total == null && !figures.firstToken && !figures.duration) return undefined;
  return figures;
}

function durationLabel(value: unknown): string {
  const seconds = typeof value === "number" ? value : Number.NaN;
  if (!Number.isFinite(seconds) || seconds < 0) return "";
  return `${seconds.toFixed(2)}s`;
}

function occurredAt(value: unknown): string {
  const date = typeof value === "number"
    ? new Date(value < 10_000_000_000 ? value * 1000 : value)
    : typeof value === "string" ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  const month = date.toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
  const hour = String(date.getUTCHours()).padStart(2, "0");
  const minute = String(date.getUTCMinutes()).padStart(2, "0");
  return `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}, ${hour}:${minute}`;
}

function assistantFromRun(run: Record<string, unknown>): Turn {
  const events = Array.isArray(run.events) ? run.events.filter(isRecord) : [];
  const tools = Array.isArray(run.tools) ? run.tools.filter(isRecord) : [];
  const errorEvent = [...events].reverse().find((event) => event.event === "RunError");
  const errorText = errorEvent && typeof errorEvent.content === "string" ? errorEvent.content.trim() : "";
  const content = typeof run.content === "string" ? run.content.trim() : "";
  const hasTrace = tools.length > 0 || Boolean(errorText) || events.length > 0;
  const spans: SpanLine[] = [];
  if (hasTrace) {
    spans.push({ kind: "start", title: "Run Started" });
    for (const tool of tools) {
      const name = typeof tool.tool_name === "string" ? tool.tool_name : "tool";
      const result = typeof tool.result === "string" ? tool.result : tool.result == null ? "" : JSON.stringify(tool.result);
      const args = tool.tool_args == null ? "" : typeof tool.tool_args === "string" ? tool.tool_args : JSON.stringify(tool.tool_args);
      const source = result || args;
      const metrics = isRecord(tool.metrics) ? tool.metrics : {};
      spans.push({ kind: "tool", title: name, detail: preview(source), duration: durationLabel(metrics.duration), body: source || undefined });
    }
    if (errorText) spans.push({ kind: "error", title: `Run Error: ${errorText}` });
    const when = occurredAt(run.created_at);
    if (when) spans.push({ kind: "time", title: `Occurred at: ${when}` });
  }
  return {
    role: "assistant",
    text: content || errorText,
    failed: !content && Boolean(errorText),
    headline: errorText ? `Run Error: ${errorText}` : content || undefined,
    figures: figuresFrom(run),
    toolCount: tools.length || undefined,
    spans: spans.length > 0 ? spans : undefined,
  };
}

function readActivity(body: unknown): { turn: Turn; sessionId?: string; runId?: string; pending: boolean } {
  if (!isRecord(body)) return { turn: { role: "assistant", text: "" }, pending: false };
  const status = typeof body.status === "string" ? body.status.toUpperCase() : "";
  const runId = typeof body.run_id === "string" ? body.run_id : undefined;
  const turn = assistantFromRun(body);
  const pending = PENDING_STATUSES.has(status);
  return {
    turn,
    sessionId: typeof body.session_id === "string" ? body.session_id : undefined,
    runId,
    pending,
  };
}

function turnsFromHistory(body: unknown): Turn[] {
  if (!isRecord(body) || !Array.isArray(body.chat_history)) return [];
  const turns: Turn[] = [];
  for (const item of body.chat_history) {
    if (!isRecord(item)) continue;
    const content = typeof item.content === "string" ? item.content.trim() : "";
    if (item.role === "user") {
      if (content) turns.push({ role: "user", text: content });
      continue;
    }
    const calls = Array.isArray(item.tool_calls) ? item.tool_calls.filter(isRecord) : [];
    const toolSpans = calls.flatMap((call) => {
      const fn = isRecord(call.function) ? call.function : call;
      const name = typeof fn.name === "string" ? fn.name : "";
      if (!name) return [];
      const args = typeof fn.arguments === "string" ? fn.arguments : "";
      return [{ kind: "tool" as const, title: name, detail: preview(args), body: args || undefined }];
    });
    if (!content && toolSpans.length === 0) continue;
    turns.push({ role: "assistant", text: content, toolCount: toolSpans.length || undefined, spans: toolSpans.length > 0 ? [{ kind: "start", title: "Run Started" }, ...toolSpans] : undefined });
  }
  return turns;
}

function turnsFromRuns(body: unknown): Turn[] {
  const runs = listRecords(body).slice().sort((left, right) => String(left.created_at ?? "").localeCompare(String(right.created_at ?? "")));
  return runs.flatMap((run) => {
    const input = typeof run.run_input === "string" ? run.run_input.trim() : "";
    const assistant = assistantFromRun(run);
    if (!input && !assistant.text && !assistant.spans) return [];
    return input ? [{ role: "user" as const, text: input }, assistant] : [assistant];
  });
}

function metadataRows(value: unknown): string[][] {
  if (!isRecord(value)) return [];
  const rows: string[][] = [];
  for (const [key, item] of Object.entries(value)) {
    if (isRecord(item)) {
      for (const [child, inner] of Object.entries(item)) rows.push([`${key}.${child}`, detailText(inner)]);
    } else {
      rows.push([key, detailText(item)]);
    }
  }
  return rows;
}
