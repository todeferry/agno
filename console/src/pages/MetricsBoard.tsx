import { useMemo, useState } from "react";
import { isRecord } from "../records";

type Point = {
  month: string;
  day: number;
  tokens: number;
  users: number;
  agentRuns: number;
  agentSessions: number;
  teamRuns: number;
  teamSessions: number;
  workflowRuns: number;
  workflowSessions: number;
  models: { id: string; count: number }[];
  updatedAt: string;
};

type SeriesKey = "tokens" | "users" | "agentRuns" | "agentSessions" | "teamRuns" | "teamSessions" | "workflowRuns" | "workflowSessions";

const CARDS: { key: SeriesKey; title: string; compact: boolean }[] = [
  { key: "tokens", title: "Total tokens", compact: true },
  { key: "users", title: "Users", compact: false },
  { key: "agentRuns", title: "Agent Runs", compact: false },
  { key: "agentSessions", title: "Agent Sessions", compact: false },
  { key: "teamRuns", title: "Team Runs", compact: false },
  { key: "teamSessions", title: "Team Sessions", compact: false },
  { key: "workflowRuns", title: "Workflow Runs", compact: false },
  { key: "workflowSessions", title: "Workflow Sessions", compact: false },
];

function num(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function dailyMetrics(records: Record<string, unknown>[]): boolean {
  return records.some((record) => typeof record.date === "string" && (typeof record.agent_runs_count === "number" || isRecord(record.token_metrics)));
}

function parsePoints(records: Record<string, unknown>[]): Point[] {
  return records.flatMap((record) => {
    if (typeof record.date !== "string") return [];
    const date = new Date(record.date);
    if (Number.isNaN(date.getTime())) return [];
    const models = Array.isArray(record.model_metrics)
      ? record.model_metrics.flatMap((item) => {
          if (!isRecord(item) || typeof item.model_id !== "string") return [];
          return [{ id: item.model_id, count: num(item.count) }];
        })
      : [];
    return [{
      month: record.date.slice(0, 7),
      day: date.getUTCDate(),
      tokens: isRecord(record.token_metrics) ? num(record.token_metrics.total_tokens) : 0,
      users: num(record.users_count),
      agentRuns: num(record.agent_runs_count),
      agentSessions: num(record.agent_sessions_count),
      teamRuns: num(record.team_runs_count),
      teamSessions: num(record.team_sessions_count),
      workflowRuns: num(record.workflow_runs_count),
      workflowSessions: num(record.workflow_sessions_count),
      models,
      updatedAt: typeof record.updated_at === "string" ? record.updated_at : "",
    }];
  });
}

function daysInMonth(month: string): number {
  const [year, mon] = month.split("-").map(Number);
  return new Date(Date.UTC(year, mon, 0)).getUTCDate();
}

function series(points: Point[], month: string, key: SeriesKey): number[] {
  const values = Array.from({ length: daysInMonth(month) }, () => 0);
  for (const point of points) {
    if (point.month === month && point.day >= 1 && point.day <= values.length) values[point.day - 1] += point[key];
  }
  return values;
}

function modelTotals(points: Point[], month: string): { id: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const point of points) {
    if (point.month !== month) continue;
    for (const model of point.models) counts.set(model.id, (counts.get(model.id) ?? 0) + model.count);
  }
  return [...counts.entries()].sort((left, right) => right[1] - left[1]).map(([id, count]) => ({ id, count }));
}

function compact(value: number): string {
  const abs = Math.abs(value);
  if (abs < 1000) return Number.isInteger(value) ? String(value) : String(Math.round(value));
  const digits = abs >= 10000 ? 0 : 1;
  return `${(value / 1000).toFixed(digits).replace(/\.0$/, "")}K`;
}

function niceCeil(value: number): number {
  if (value <= 0) return 4;
  const exp = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 4, 5, 10].find((item) => item * exp >= value) ?? 10;
  return step * exp;
}

function ago(iso: string): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "just now";
  const minutes = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function monthLabel(month: string): string {
  const [year, mon] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(year, mon - 1, 1)))
    .toUpperCase();
}

function download(name: string, rows: string[][]) {
  const csv = rows.map((line) => line.map((cell) => `"${cell.replaceAll("\"", "\"\"")}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

function BarChart({ values }: { values: number[] }) {
  const width = 640;
  const height = 220;
  const left = 44;
  const right = 8;
  const top = 12;
  const bottom = 28;
  const max = niceCeil(Math.max(...values, 0));
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const slot = plotW / Math.max(values.length, 1);
  const barW = Math.min(16, slot * 0.45);
  const ticks = [0, 1, 2, 3, 4].map((step) => (max / 4) * step);
  const labels = [1, 8, 15, 22, 29].filter((day) => day <= values.length);
  return (
    <svg className="metric-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Daily values">
      {ticks.map((tick) => {
        const y = top + plotH - (max === 0 ? 0 : (tick / max) * plotH);
        return (
          <g key={tick}>
            <line x1={left} x2={width - right} y1={y} y2={y} className={tick === 0 ? "axis" : "grid"} />
            <text x={left - 8} y={y + 4} textAnchor="end">{compact(tick)}</text>
          </g>
        );
      })}
      {values.map((value, index) => {
        const barH = max === 0 ? 0 : (value / max) * plotH;
        const x = left + slot * index + (slot - barW) / 2;
        return <rect key={index} x={x} y={top + plotH - barH} width={barW} height={barH} rx="2" />;
      })}
      {labels.map((day) => (
        <text key={day} x={left + slot * (day - 0.5)} y={height - 6} textAnchor="middle">{day}</text>
      ))}
    </svg>
  );
}

function Gauge({ total, parts }: { total: number; parts: { id: string; count: number }[] }) {
  const radius = 78;
  const cx = 160;
  const cy = 108;
  const length = Math.PI * radius;
  const path = `M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`;
  let offset = 0;
  return (
    <div className="gauge-wrap">
      <svg viewBox="0 0 320 130" role="img" aria-label="Model runs">
        <path d={path} className="gauge-track" />
        {parts.map((part, index) => {
          const span = total === 0 ? 0 : (part.count / total) * length;
          const dash = `${span} ${length}`;
          const node = (
            <path key={part.id} d={path} className="gauge-value" stroke={index === 0 ? "#18181b" : "#a1a1aa"} strokeDasharray={dash} strokeDashoffset={-offset} />
          );
          offset += span;
          return node;
        })}
        <text x={cx} y={cy - 10} textAnchor="middle" className="gauge-total">{total}</text>
      </svg>
      <ul className="model-legend">
        {parts.map((part) => (
          <li key={part.id}>
            <i />
            <span>{part.id.length > 11 ? `${part.id.slice(0, 8)}...` : part.id}</span>
            <strong>{total === 0 ? "0%" : `${Math.round((part.count / total) * 100)}%`}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

function uploadIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 11.2V3.4M5 6.2 8 3.2l3 3M3.2 13h9.6" />
    </svg>
  );
}

export function MetricsBoard({ records, database }: { records: Record<string, unknown>[]; database: string }) {
  const points = useMemo(() => parsePoints(records), [records]);
  const months = useMemo(() => [...new Set(points.map((point) => point.month))].sort(), [points]);
  const [index, setIndex] = useState(Math.max(months.length - 1, 0));
  const month = months[index] ?? "";
  const updated = points.map((point) => point.updatedAt).filter(Boolean).sort().at(-1) ?? "";

  function exportMonth() {
    if (!month) return;
    download("agno_metrics.csv", [
      ["Date", "Total tokens", "Users", "Agent runs", "Agent sessions", "Team runs", "Team sessions", "Workflow runs", "Workflow sessions"],
      ...CARDS[0] ? series(points, month, "tokens").map((_, day) => [
        `${month}-${String(day + 1).padStart(2, "0")}`,
        ...CARDS.map((card) => String(series(points, month, card.key)[day] ?? 0)),
      ]) : [],
    ]);
  }

  function exportSeries(title: string, values: number[]) {
    download(`${title.toLowerCase().replaceAll(" ", "-")}.csv`, [
      ["Day", title],
      ...values.map((value, day) => [String(day + 1), String(value)]),
    ]);
  }

  const models = month ? modelTotals(points, month) : [];
  const modelTotal = models.reduce((sum, model) => sum + model.count, 0);

  return (
    <section className="metric-board" aria-label="Run">
      <div className="metric-head">
        <div className="db-pair">
          <p><span>Database</span><strong>{database || "—"}</strong></p>
          <p><span>Table</span><strong>agno_metrics</strong></p>
        </div>
        <p className="metric-updated">Updated {ago(updated)}</p>
        <div className="month-switch">
          <button type="button" aria-label="Previous month" disabled={index <= 0} onClick={() => setIndex((current) => Math.max(current - 1, 0))}>‹</button>
          <span>{month ? monthLabel(month) : "—"}</span>
          <button type="button" aria-label="Next month" disabled={index >= months.length - 1} onClick={() => setIndex((current) => Math.min(current + 1, months.length - 1))}>›</button>
        </div>
        <button type="button" className="metric-export" onClick={exportMonth}>{uploadIcon()}Export</button>
      </div>
      {[CARDS[0], { key: "models" as const, title: "Model runs", compact: false }, ...CARDS.slice(1)].map((card) => {
        if (card.key === "models") {
          return (
            <article key="models" className="metric-card">
              <header>
                <h2>Model runs</h2>
                {modelTotal > 0 ? <strong className="figure">{modelTotal}</strong> : null}
                <button type="button" aria-label="Export Model runs" onClick={() => download("model-runs.csv", [["Model", "Runs"], ...models.map((model) => [model.id, String(model.count)])])}>{uploadIcon()}</button>
              </header>
              {modelTotal === 0 ? <p className="metric-empty">No data available yet</p> : <Gauge total={modelTotal} parts={models} />}
            </article>
          );
        }
        const values = month ? series(points, month, card.key) : [];
        const total = values.reduce((sum, value) => sum + value, 0);
        return (
          <article key={card.key} className="metric-card">
            <header>
              <h2>{card.title}</h2>
              {total > 0 ? <strong className="figure">{card.compact ? compact(total) : String(total)}</strong> : null}
              <button type="button" aria-label={`Export ${card.title}`} onClick={() => exportSeries(card.title, values)}>{uploadIcon()}</button>
            </header>
            {total === 0 ? <p className="metric-empty">No data available yet</p> : <BarChart values={values} />}
          </article>
        );
      })}
    </section>
  );
}
