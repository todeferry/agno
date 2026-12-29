export type SectionId =
  | "chat"
  | "sessions"
  | "traces"
  | "metrics"
  | "memory"
  | "learning"
  | "knowledge"
  | "evals"
  | "approvals"
  | "schedules"
  | "queue"
  | "company"
  | "filesystem"
  | "registry"
  | "users"
  | "service-accounts"
  | "mcp";

export type SectionSpec = {
  id: SectionId;
  label: string;
  path: string;
  listPath?: string;
  detailPath?: (id: string) => string;
  configKey?: string;
  configAny?: string[];
  routePrefix?: string;
  routeAny?: string[];
};

export const CATALOG: SectionSpec[] = [
  {
    id: "chat",
    label: "Chat",
    path: "/",
    configAny: ["agents", "teams"],
    routeAny: ["/agents", "/teams"],
  },
  { id: "sessions", label: "Sessions", path: "/sessions", listPath: "/sessions", detailPath: (id) => `/sessions/${id}`, configKey: "session", routePrefix: "/sessions" },
  { id: "traces", label: "Traces", path: "/traces", listPath: "/traces", detailPath: (id) => `/traces/${id}`, configKey: "traces", routePrefix: "/traces" },
  { id: "metrics", label: "Run", path: "/metrics", listPath: "/metrics", configKey: "metrics", routePrefix: "/metrics" },
  { id: "memory", label: "Memory", path: "/memory", listPath: "/memories", configKey: "memory", routePrefix: "/memories" },
  { id: "learning", label: "Learning", path: "/learning", listPath: "/learnings", configKey: "learning", routePrefix: "/learnings" },
  { id: "knowledge", label: "Knowledge", path: "/knowledge", listPath: "/knowledge/content", configKey: "knowledge", routePrefix: "/knowledge" },
  { id: "evals", label: "Evaluation", path: "/evals", listPath: "/eval-runs", configKey: "evals", routePrefix: "/eval-runs" },
  { id: "approvals", label: "Approvals", path: "/approvals", listPath: "/approvals", routePrefix: "/approvals" },
  { id: "schedules", label: "Scheduler", path: "/schedules", listPath: "/schedules", routePrefix: "/schedules" },
  { id: "queue", label: "Queue", path: "/queue", listPath: "/queue/jobs", detailPath: (id) => `/queue/jobs/${id}`, configKey: "queue", routePrefix: "/queue" },
  { id: "company", label: "Company", path: "/company", listPath: "/company/routines", configKey: "company", routePrefix: "/company" },
  { id: "filesystem", label: "File System", path: "/filesystem", listPath: "/filesystem/files", configKey: "filesystem", routePrefix: "/filesystem" },
  { id: "registry", label: "Registry", path: "/registry", listPath: "/registry", routePrefix: "/registry" },
  { id: "users", label: "User Management", path: "/users", listPath: "/users", routePrefix: "/users" },
  { id: "service-accounts", label: "Service Accounts", path: "/service-accounts", listPath: "/service-accounts", routePrefix: "/service-accounts" },
  { id: "mcp", label: "MCP", path: "/mcp" },
];

export const FORBIDDEN_PATHS = [
  "/login",
  "/signin",
  "/signup",
  "/register",
  "/reset-password",
  "/forgot-password",
  "/billing",
  "/plans",
  "/pricing",
  "/subscription",
  "/invite",
  "/members",
  "/live",
  "/live-os",
  "/upgrade",
];

export function sectionById(id: SectionId): SectionSpec {
  const section = CATALOG.find((item) => item.id === id);
  if (!section) {
    throw new Error(`unknown section ${id}`);
  }
  return section;
}

export function routeMounted(paths: string[], prefix: string): boolean {
  return paths.some((path) => path === prefix || path.startsWith(`${prefix}/`));
}
