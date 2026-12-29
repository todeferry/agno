export const LOCAL_BASE = "http://127.0.0.1:8000";

export const currentPaths = [
  "/sessions",
  "/traces",
  "/metrics",
  "/memories",
  "/learnings",
  "/knowledge/content",
  "/eval-runs",
  "/approvals",
  "/schedules",
  "/queue/jobs",
  "/company/routines",
  "/company/products",
  "/filesystem/files",
  "/registry",
  "/users",
  "/service-accounts",
  "/workflows",
  "/agents",
  "/agents/{agent_id}/runs",
  "/teams",
  "/teams/{team_id}/runs",
];

export function currentConfig(): Record<string, unknown> {
  return {
    os_id: "agentos",
    name: "Local AgentOS",
    session: {},
    metrics: {},
    memory: {},
    learning: {},
    knowledge: {},
    evals: {},
    traces: {},
    queue: { durable: true, queue_per_session: true },
    company: {},
    filesystem: { namespaces: [] },
    agents: [{ id: "company-manager-internal", name: "Company Manager" }],
    teams: [{ id: "os-manager-internal", name: "OS Manager" }],
    workflows: [],
    interfaces: [],
  };
}

export function currentInfo(): Record<string, unknown> {
  return {
    os_id: "agentos",
    name: "Local AgentOS",
    mcp: { enabled: true, path: "/ignored-by-console" },
  };
}

export function openApi(paths: string[]): { paths: Record<string, { get: Record<string, never> }> } {
  return { paths: Object.fromEntries(paths.map((path) => [path, { get: {} }])) };
}
