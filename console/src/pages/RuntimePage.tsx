import { useEffect, useState } from "react";
import type { AgentOsClient } from "../agentos";
import { isRecord, listRecords } from "../records";

type Kind = "profile" | "os" | "security";

const TITLES: Record<Kind, string> = {
  profile: "Profile",
  os: "OS Settings",
  security: "OS Security",
};

function cell(value: unknown): string {
  if (typeof value === "string" && value.trim()) return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return "—";
}

function profileRows(body: unknown): { label: string; value: string }[] {
  const user = listRecords(body)[0];
  if (!user) return [];
  return [
    { label: "Name", value: cell(user.name) },
    { label: "User name", value: cell(user.id) },
    { label: "Email", value: cell(user.email) },
  ];
}

function osRows(body: unknown, endpoint: string): { label: string; value: string }[] {
  const config = isRecord(body) ? body : {};
  return [
    { label: "AgentOS name", value: cell(config.name) },
    { label: "AgentOS id", value: cell(config.os_id) },
    { label: "Endpoint URL", value: endpoint },
    { label: "Description", value: cell(config.description) },
  ];
}

function securityRows(body: unknown): { label: string; value: string }[] {
  const info = isRecord(body) ? body : {};
  return [
    { label: "Auth mode", value: cell(info.auth_mode) },
    { label: "User isolation", value: cell(info.user_isolation) },
    { label: "Public key", value: "Set on the server" },
  ];
}

export function RuntimePage({ client, kind }: { client: AgentOsClient; kind: Kind }) {
  const [rows, setRows] = useState<{ label: string; value: string }[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const path = kind === "profile" ? "/users" : kind === "security" ? "/info" : "/config";
    client
      .get(path)
      .then((body) => {
        if (cancelled) return;
        setRows(kind === "profile" ? profileRows(body) : kind === "security" ? securityRows(body) : osRows(body, client.base));
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [client, kind]);

  const note = kind === "security"
    ? "JWT and the runtime environment are set on the server. This page does not change them."
    : kind === "os"
      ? "The local runtime exposes this configuration as read-only. There is no settings update route."
      : "This page does not change the local user.";

  return (
    <section className="settings-page" aria-label={TITLES[kind]}>
      <h2>{TITLES[kind]}</h2>
      {error ? <p role="alert">Failed to load</p> : null}
      {rows && rows.length === 0 ? <p className="muted">No local user is stored on this runtime.</p> : null}
      {rows && rows.length > 0 ? (
        <dl className="settings-fields">
          {rows.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {kind === "profile" ? <button type="button" disabled>Save</button> : null}
      <p className="muted">{note}</p>
    </section>
  );
}
