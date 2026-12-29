import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { AgentOsClient } from "../agentos";
import { Icon } from "../icons";
import type { Discovery } from "../discovery";
import { NAV, type NavItem, type NavLinkItem } from "../nav";
import { isRecord, listRecords, recordTitle } from "../records";

const FALLBACK_PROMPTS = [
  "What can you help me do?",
  "What agents and workflows can I run?",
  "Run diagnostics and explain any issues",
];

function Section({ title, kicker = false, children }: { title: string; kicker?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className={open ? "block is-open" : "block"} aria-label={title}>
      <h2 className={kicker ? "kicker-head" : undefined}>
        <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          <Icon name="chevron" />
          {title}
        </button>
      </h2>
      {open ? children : null}
    </section>
  );
}

const RANGES = [
  { days: 7, label: "Last 7 days", short: "7 days" },
  { days: 30, label: "Last 30 days", short: "30 days" },
  { days: 90, label: "Last 90 days", short: "90 days" },
  { days: 365, label: "Last year", short: "Last year" },
];

type HomeRange = { kind: "days"; days: number } | { kind: "custom"; from: string; to: string };

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function rangeLabel(range: HomeRange): string {
  if (range.kind === "days") return RANGES.find((item) => item.days === range.days)?.short ?? "30 days";
  const dateOf = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const format = (iso: string, withYear: boolean) => {
    const date = dateOf(iso);
    if (Number.isNaN(date.getTime())) return iso;
    const month = date.toLocaleString("en-GB", { month: "short", timeZone: "UTC" });
    const day = `${date.getUTCDate()} ${month}`;
    return withYear ? `${day} ${String(date.getUTCFullYear()).slice(2)}` : day;
  };
  const sameYear = dateOf(range.from).getUTCFullYear() === dateOf(range.to).getUTCFullYear();
  return `${format(range.from, !sameYear)} - ${format(range.to, true)}`;
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function monthCells(year: number, month: number): { iso: string; day: number; outside: boolean }[] {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = first.getUTCDay();
  const count = lead + new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const total = Math.ceil(count / 7) * 7;
  return Array.from({ length: total }, (_, index) => {
    const date = new Date(Date.UTC(year, month, 1 - lead + index));
    return { iso: date.toISOString().slice(0, 10), day: date.getUTCDate(), outside: date.getUTCMonth() !== month };
  });
}

function inRange(date: string, range: HomeRange): boolean {
  const time = Date.parse(date);
  if (Number.isNaN(time)) return true;
  if (range.kind === "days") return time >= Date.now() - range.days * 86400000;
  const start = Date.parse(`${range.from}T00:00:00Z`);
  const end = Date.parse(`${range.to}T00:00:00Z`);
  return time >= (Number.isNaN(start) ? -Infinity : start) && time <= (Number.isNaN(end) ? Infinity : end + 86400000 - 1);
}

type Daily = { date: string; runs: number; sessions: number; models: { id: string; count: number }[] };

function countOf(value: unknown): number {
  return typeof value === "number" ? value : 0;
}

function dailyFrom(body: unknown): Daily[] {
  return listRecords(body).map((row) => ({
    date: typeof row.date === "string" ? row.date : "",
    runs: countOf(row.agent_runs_count) + countOf(row.team_runs_count),
    sessions: countOf(row.agent_sessions_count) + countOf(row.team_sessions_count),
    models: Array.isArray(row.model_metrics)
      ? row.model_metrics.flatMap((item) => {
          if (!isRecord(item) || typeof item.model_id !== "string") return [];
          return [{ id: item.model_id, count: countOf(item.count) }];
        })
      : [],
  }));
}

function collectLinks(items: NavItem[], into: NavLinkItem[] = []): NavLinkItem[] {
  for (const item of items) {
    if (item.kind === "link") into.push(item);
    else collectLinks(item.children, into);
  }
  return into;
}

const PAGES = collectLinks(NAV);

function recentPages(): NavLinkItem[] {
  let paths = ["/sessions", "/chat", "/primitives"];
  try {
    const parsed = JSON.parse(sessionStorage.getItem("local-operator-recents") || "");
    if (Array.isArray(parsed)) {
      const stored = parsed.filter((item): item is string => typeof item === "string" && item !== "/");
      if (stored.length > 0) paths = stored;
    }
  } catch {
    /* keep the default pages */
  }
  return paths.flatMap((path) => PAGES.find((page) => page.to === path) ?? []).slice(0, 3);
}

function osLabel(name: string): string {
  if (!name.trim() || /^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(name)) return "AgentOS";
  return name;
}

function promptList(body: unknown): string[] {
  if (!isRecord(body) || !isRecord(body.manifest) || !isRecord(body.manifest["os-manager-internal"])) return [];
  const prompts = body.manifest["os-manager-internal"].quick_prompts;
  if (!Array.isArray(prompts)) return [];
  return prompts.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function HomePage({ client, discovery }: { client: AgentOsClient; discovery: Discovery }) {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const draftRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [files, setFiles] = useState<string[]>([]);
  const [prompts, setPrompts] = useState(FALLBACK_PROMPTS);
  const [promptIndex, setPromptIndex] = useState(0);
  const [focused, setFocused] = useState(false);
  const [sessions, setSessions] = useState<number | null>(null);
  const [traces, setTraces] = useState<number | null>(null);
  const [traceNames, setTraceNames] = useState<string[]>([]);
  const [daily, setDaily] = useState<Daily[]>([]);
  const [range, setRange] = useState<HomeRange>({ kind: "days", days: 30 });
  const [rangeOpen, setRangeOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(() => isoDay(new Date(Date.now() - 29 * 86400000)));
  const [draftTo, setDraftTo] = useState(() => isoDay(new Date()));
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() };
  });
  const rangeRef = useRef<HTMLDivElement>(null);
  const [recents, setRecents] = useState<NavLinkItem[]>(() => recentPages());

  useEffect(() => {
    let cancelled = false;
    function count(body: unknown): number {
      if (isRecord(body) && isRecord(body.meta) && typeof body.meta.total_count === "number") {
        return body.meta.total_count;
      }
      return listRecords(body).length;
    }
    client
      .get("/sessions")
      .then((body) => {
        if (!cancelled) setSessions(count(body));
      })
      .catch(() => {
        if (!cancelled) setSessions(null);
      });
    client
      .get("/traces")
      .then((body) => {
        if (cancelled) return;
        setTraces(count(body));
        setTraceNames(listRecords(body).map((row) => recordTitle(row)).filter((name) => name !== "Untitled").slice(0, 3));
      })
      .catch(() => {
        if (!cancelled) setTraces(null);
      });
    client
      .get("/metrics")
      .then((body) => {
        if (!cancelled) setDaily(dailyFrom(body));
      })
      .catch(() => {
        if (!cancelled) setDaily([]);
      });
    setRecents(recentPages());
    client
      .get("/config")
      .then((body) => {
        const next = promptList(body);
        if (!cancelled && next.length > 0) setPrompts(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client]);

  const suggestion = draft.trim() ? "" : prompts[promptIndex % prompts.length] ?? "";

  useEffect(() => {
    if (focused || suggestion === "" || prompts.length < 2) return;
    const timer = window.setInterval(() => {
      setPromptIndex((value) => (value + 1) % prompts.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [focused, suggestion, prompts.length]);

  useEffect(() => {
    const field = draftRef.current;
    if (!field) return;
    field.style.height = "21px";
    field.style.height = `${Math.min(field.scrollHeight, 213)}px`;
  }, [draft]);

  useEffect(() => {
    if (!rangeOpen) return;
    function onPointer(event: MouseEvent) {
      if (!rangeRef.current?.contains(event.target as Node)) {
        setRangeOpen(false);
        setCustomOpen(false);
      }
    }
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.key === "Escape") {
        setRangeOpen(false);
        setCustomOpen(false);
      }
    }
    window.addEventListener("mousedown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [rangeOpen]);

  const windowed = daily.filter((point) => inRange(point.date, range));
  const runSeries = windowed.map((point) => point.runs);
  const sessionSeries = windowed.map((point) => point.sessions);
  const runs = windowed.reduce((sum, point) => sum + point.runs, 0);
  const modelCounts = new Map<string, number>();
  for (const point of windowed) {
    for (const model of point.models) modelCounts.set(model.id, (modelCounts.get(model.id) ?? 0) + model.count);
  }
  const modelTotal = [...modelCounts.values()].reduce((sum, count) => sum + count, 0);
  const models = [...modelCounts.entries()].sort((left, right) => right[1] - left[1]);
  const topModel = models[0];

  function Spark({ values }: { values: number[] }) {
    if (values.length < 2) return null;
    const max = Math.max(...values, 1);
    const width = 220;
    const height = 72;
    const coords = values.map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - 8 - (value / max) * (height - 16);
      return `${x},${y}`;
    });
    return (
      <svg className="spark" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <polygon points={`0,${height} ${coords.join(" ")} ${width},${height}`} />
        <polyline points={coords.join(" ")} />
      </svg>
    );
  }

  function ask(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    navigate(`/chat?draft=${encodeURIComponent(text)}`);
  }

  function onDraftKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.key === "Tab" || event.key === "ArrowRight") && suggestion && !event.shiftKey && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      setDraft(suggestion);
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && draft.trim()) {
      event.preventDefault();
      navigate(`/chat?draft=${encodeURIComponent(draft.trim())}`);
    }
  }

  const primitives = [...discovery.teams, ...discovery.agents];

  return (
    <div className="home-shell">
    <div className="home">
      <div className="home-meta">
        <span>Last updated just now</span>
        <div className="range" ref={rangeRef}>
          <button
            type="button"
            className={range.kind === "custom" ? "range-button is-custom" : "range-button"}
            aria-haspopup="listbox"
            aria-expanded={rangeOpen}
            onClick={() => {
              setRangeOpen((open) => !open);
              setCustomOpen(false);
            }}
          >
            <svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M4.5 6.2 8 3.2l3.5 3M4.5 9.8 8 12.8l3.5-3" />
            </svg>
            <span>{rangeLabel(range)}</span>
            {range.kind === "days" ? <span className="quiet">Last:</span> : null}
          </button>
          {rangeOpen ? (
            <div className="range-pop">
              {customOpen ? (
                <div className="range-custom">
                  <div className="cal-head">
                    <button type="button" aria-label="Go to previous month" onClick={() => setCursor((current) => {
                      const date = new Date(Date.UTC(current.year, current.month - 1, 1));
                      return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
                    })}>
                      <Icon name="chevron" />
                    </button>
                    <strong>{new Date(Date.UTC(cursor.year, cursor.month, 1)).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}</strong>
                    <button type="button" aria-label="Go to next month" onClick={() => setCursor((current) => {
                      const date = new Date(Date.UTC(current.year, current.month + 1, 1));
                      return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
                    })}>
                      <Icon name="chevron" />
                    </button>
                  </div>
                  <div className="cal-week">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
                  <div className="cal-grid">
                    {monthCells(cursor.year, cursor.month).map((cell) => {
                      const end = draftFrom && draftTo && cell.iso >= draftFrom && cell.iso <= draftTo;
                      const edge = cell.iso === draftFrom || (draftTo !== "" && cell.iso === draftTo);
                      const tone = edge ? "is-edge" : end ? "is-range" : cell.outside ? "is-out" : "";
                      return (
                        <button
                          key={cell.iso}
                          type="button"
                          className={tone}
                          aria-pressed={edge}
                          onClick={() => {
                            if (!draftFrom || draftTo) {
                              setDraftFrom(cell.iso);
                              setDraftTo("");
                              return;
                            }
                            if (cell.iso < draftFrom) {
                              setDraftTo(draftFrom);
                              setDraftFrom(cell.iso);
                              return;
                            }
                            setDraftTo(cell.iso);
                          }}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>
                  <div className="cal-apply">
                    <button
                      type="button"
                      disabled={!draftFrom || !draftTo}
                      onClick={() => {
                        if (!draftFrom || !draftTo) return;
                        setRange({ kind: "custom", from: draftFrom, to: draftTo });
                        setRangeOpen(false);
                        setCustomOpen(false);
                      }}
                    >
                      Apply
                    </button>
                  </div>
                </div>
              ) : (
              <div className="range-menu" role="listbox" aria-label="Range">
                {RANGES.map((item) => {
                  const selected = range.kind === "days" && range.days === item.days;
                  return (
                    <button
                      key={item.days}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        setRange({ kind: "days", days: item.days });
                        setRangeOpen(false);
                        setCustomOpen(false);
                      }}
                    >
                      <span>{item.label}</span>
                      {selected ? <Icon name="evaluation" /> : null}
                    </button>
                  );
                })}
                <button type="button" role="option" aria-selected={range.kind === "custom"} onClick={() => {
                  const start = new Date(`${draftFrom}T00:00:00Z`);
                  if (!Number.isNaN(start.getTime())) setCursor({ year: start.getUTCFullYear(), month: start.getUTCMonth() });
                  setCustomOpen(true);
                }}>
                  <span>Custom date range</span>
                  <Icon name="chevron" />
                </button>
              </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      <Section title="Recents">
        <div className="recent-list">
          {recents.map((page) => (
            <Link key={page.to} to={page.to}><Icon name={page.icon} /> {page.label} <Icon name="chevron" /></Link>
          ))}
        </div>
      </Section>

      <Section title="Snapshots">
        <div className="snapshot-grid">
          <article className="snapshot">
            <Link to="/primitives"><span>Primitives <Icon name="chevron" /></span></Link>
            <strong>{primitives.length}</strong>
            <ul>
              {primitives.slice(0, 4).map((item) => (
                <li key={`${item.kind}:${item.id}`}>
                  <Link to={`/chat?target=${item.kind}:${item.id}`}>
                    <Icon name={item.kind === "team" ? "company" : "primitives"} />
                    {item.name}
                  </Link>
                </li>
              ))}
            </ul>
          </article>
          <Link className="snapshot" to="/sessions">
            <span>Sessions <Icon name="chevron" /></span>
            <strong>{sessions ?? "–"}</strong>
            <Spark values={sessionSeries} />
          </Link>
          <Link className="snapshot" to="/metrics/run-metrics">
            <span>Runs <Icon name="chevron" /></span>
            <strong>{daily.length > 0 ? runs : "–"}</strong>
            <Spark values={runSeries} />
          </Link>
          <article className="snapshot">
            <Link to="/traces"><span>Traces <Icon name="chevron" /></span></Link>
            <strong>{traces ?? "–"}</strong>
            <ul>
              {traceNames.map((name, index) => (
                <li key={`${name}-${index}`}><Link to="/traces">{name}</Link></li>
              ))}
            </ul>
          </article>
        </div>
      </Section>

      <section className="upgrade" aria-label="Upgrade to Pro">
        <div>
          <h2>Upgrade to Pro</h2>
          <p>Shared live AgentOS, multi-user access, and role control are not part of this local runtime.</p>
        </div>
        <Link to="/settings/billing">Get started</Link>
      </section>

      <section className="usage" aria-label="Model usage by runs">
        <h2>Model usage by runs</h2>
        <p>Top model: <strong>{topModel && modelTotal > 0 ? `${topModel[0]} (${Math.round((topModel[1] / modelTotal) * 100)}%)` : "–"}</strong></p>
        <div className="usage-bar" aria-hidden="true">
          {models.map(([id, count]) => (
            <i key={id} style={{ width: `${modelTotal > 0 ? (count / modelTotal) * 100 : 0}%` }} />
          ))}
        </div>
        <ul className="usage-legend">
          {models.map(([id, count]) => (
            <li key={id}><i /> {modelTotal > 0 ? Math.round((count / modelTotal) * 100) : 0}% {id}</li>
          ))}
        </ul>
      </section>

      <Section title="All OSes" kicker>
        <article className="os-card">
          <div className="os-name">
            <span className="os-dot" />
            <strong>{osLabel(discovery.osName)}</strong>
          </div>
          <p>{discovery.agents.length} agents · {discovery.teams.length} teams</p>
          <div className="os-actions">
            <Link to="/settings/os">Edit</Link>
            <span>Current OS</span>
          </div>
        </article>
      </Section>

    </div>
    <form className="home-dock" onSubmit={ask}>
      <div className="home-dock-inner">
        <div className="home-composer">
          {files.length > 0 ? (
            <ul className="home-files">
              {files.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          ) : null}
          <textarea
            ref={draftRef}
            aria-label="Message"
            aria-keyshortcuts={suggestion ? "Tab ArrowRight" : undefined}
            placeholder={suggestion}
            rows={1}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={onDraftKey}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
          <div className="home-composer-bar">
            {suggestion ? (
              <p className="home-hint">
                <kbd>Tab</kbd>
                to use suggestion
              </p>
            ) : (
              <span />
            )}
            <div className="home-composer-actions">
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                onChange={(event) => setFiles([...(event.target.files ?? [])].map((file) => file.name))}
              />
              <button type="button" aria-label="Attach files" onClick={() => fileRef.current?.click()}>
                <Icon name="paperclip" />
              </button>
              <button className="is-send" type="submit" aria-label="Send" disabled={!draft.trim()}>
                <Icon name="send" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
    </div>
  );
}
