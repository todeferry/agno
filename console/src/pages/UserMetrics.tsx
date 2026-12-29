import { useMemo, useState } from "react";

type Day = { date: string; count: number };

export function UserMetrics({ record }: { record: Record<string, unknown> }) {
  const days = useMemo(() => readDays(record), [record]);
  const months = useMemo(() => {
    const found = [...new Set(days.map((day) => day.date.slice(0, 7)))];
    const now = new Date();
    const current = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    if (!found.includes(current)) found.push(current);
    return found.sort();
  }, [days]);
  const [month, setMonth] = useState(months[months.length - 1] ?? "");
  const index = Math.max(0, months.indexOf(month));
  const selected = months[index] ?? month;
  const counts = barsFor(days, selected);
  const total = counts.reduce((sum, value) => sum + value, 0);

  function exportMonth() {
    const lines = ["date,count", ...counts.map((count, day) => `${selected}-${String(day + 1).padStart(2, "0")},${count}`)];
    const file = new Blob([lines.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `user-registrations-${selected}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="data-page" aria-label="User metrics">
      <div className="list-head">
        <h2>User Management Metrics</h2>
        <div className="month-nav">
          <button type="button" aria-label="Select previous month" disabled={index <= 0} onClick={() => setMonth(months[index - 1] ?? selected)}>‹</button>
          <strong>{monthLabel(selected)}</strong>
          <button type="button" aria-label="Select next month" disabled={index >= months.length - 1} onClick={() => setMonth(months[index + 1] ?? selected)}>›</button>
        </div>
        <button type="button" className="btn-soft" onClick={exportMonth}>Export</button>
      </div>
      <article className="metric-panel">
        <header>
          <h3>User Registrations</h3>
          <span>{total > 0 ? total : "—"}</span>
        </header>
        {total === 0 ? <p className="metric-empty">No data available yet</p> : (
          <div className="metric-bars" aria-label="Registrations">
            {counts.map((count, day) => (
              <span key={day} style={{ height: `${Math.max(4, (count / Math.max(...counts, 1)) * 100)}%` }} title={`${day + 1}: ${count}`} />
            ))}
          </div>
        )}
      </article>
    </section>
  );
}

function readDays(record: Record<string, unknown>): Day[] {
  const rows = record.created_per_day;
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const date = "date" in row && typeof row.date === "string" ? row.date : "";
    const count = "count" in row && typeof row.count === "number" ? row.count : 0;
    return date ? [{ date, count }] : [];
  });
}

function barsFor(days: Day[], month: string): number[] {
  const [year, mon] = month.split("-").map(Number);
  if (!year || !mon) return [];
  const length = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const values = Array.from({ length }, () => 0);
  for (const day of days) {
    if (!day.date.startsWith(month)) continue;
    const index = Number(day.date.slice(8, 10)) - 1;
    if (index >= 0 && index < values.length) values[index] += day.count;
  }
  return values;
}

function monthLabel(month: string): string {
  const [year, mon] = month.split("-").map(Number);
  if (!year || !mon) return month;
  return new Date(Date.UTC(year, mon - 1, 1)).toLocaleString("en", { month: "short", year: "numeric", timeZone: "UTC" }).toUpperCase();
}
