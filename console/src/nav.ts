import type { IconName } from "./icons";

export type NavLinkItem = {
  kind: "link";
  label: string;
  to: string;
  icon: IconName;
  end?: boolean;
};

export type NavGroupItem = {
  kind: "group";
  label: string;
  icon: IconName;
  open?: boolean;
  section?: boolean;
  children: NavItem[];
};

export type NavItem = NavLinkItem | NavGroupItem;

export const NAV: NavItem[] = [
  { kind: "link", label: "Home", to: "/", icon: "home", end: true },
  { kind: "link", label: "Primitives", to: "/primitives", icon: "primitives" },
  { kind: "link", label: "Chat", to: "/chat", icon: "chat" },
  {
    kind: "group",
    label: "Studio",
    icon: "studio",
    children: [
      { kind: "link", label: "Agents", to: "/studio/agents", icon: "primitives" },
      { kind: "link", label: "Teams", to: "/studio/teams", icon: "company" },
      { kind: "link", label: "Workflows", to: "/studio/workflows", icon: "traces" },
      { kind: "link", label: "Registry", to: "/studio/registry", icon: "files" },
    ],
  },
  {
    kind: "group",
    label: "Company",
    icon: "company",
    children: [
      { kind: "link", label: "Overview", to: "/company/overview", icon: "home" },
      { kind: "link", label: "Products", to: "/company/products", icon: "primitives" },
      { kind: "link", label: "Projects", to: "/company/projects", icon: "files" },
      { kind: "link", label: "Tasks", to: "/company/tasks", icon: "queue" },
      { kind: "link", label: "Sources", to: "/company/sources", icon: "knowledge" },
    ],
  },
  {
    kind: "group",
    label: "Manage OS",
    icon: "manage",
    children: [
      { kind: "link", label: "MCP", to: "/manage-os/mcp", icon: "manage" },
      { kind: "link", label: "User Management", to: "/manage-os/users", icon: "user" },
      { kind: "link", label: "Service Accounts", to: "/manage-os/service-accounts", icon: "settings" },
      { kind: "link", label: "Roles", to: "/manage-os/roles", icon: "approvals" },
      { kind: "link", label: "Audit Logs", to: "/manage-os/audit", icon: "traces" },
    ],
  },
  {
    kind: "group",
    label: "Observability",
    icon: "observability",
    open: true,
    section: true,
    children: [
      { kind: "link", label: "Sessions", to: "/sessions", icon: "sessions" },
      { kind: "link", label: "Traces", to: "/traces", icon: "traces" },
      {
        kind: "group",
        label: "Metrics",
        icon: "metrics",
        children: [
          { kind: "link", label: "Run", to: "/metrics/run-metrics", icon: "metrics" },
          { kind: "link", label: "Users", to: "/metrics/user-metrics", icon: "user" },
        ],
      },
    ],
  },
  {
    kind: "group",
    label: "Features",
    icon: "features",
    open: true,
    section: true,
    children: [
      {
        kind: "group",
        label: "Learning",
        icon: "learning",
        children: [
          { kind: "link", label: "User Memories", to: "/learning/user_memory", icon: "memory" },
          { kind: "link", label: "User Profiles", to: "/learning/user_profile", icon: "user" },
          { kind: "link", label: "Entity Memories", to: "/learning/entity_memory", icon: "memory" },
          { kind: "link", label: "Session Context", to: "/learning/session_context", icon: "sessions" },
          { kind: "link", label: "Decision Logs", to: "/learning/decision_log", icon: "traces" },
        ],
      },
      { kind: "link", label: "Memory", to: "/memory", icon: "memory" },
      { kind: "link", label: "Evaluation", to: "/evaluation", icon: "evaluation" },
      { kind: "link", label: "Knowledge", to: "/knowledge", icon: "knowledge" },
      { kind: "link", label: "File System", to: "/filesystem", icon: "files" },
      { kind: "link", label: "Approvals", to: "/approvals", icon: "approvals" },
      { kind: "link", label: "Scheduler", to: "/scheduler", icon: "scheduler" },
      { kind: "link", label: "Queue", to: "/queue", icon: "queue" },
    ],
  },
  {
    kind: "group",
    label: "Settings",
    icon: "settings",
    children: [
      { kind: "link", label: "Profile", to: "/settings/profile", icon: "user" },
      { kind: "link", label: "Organization", to: "/settings/organization", icon: "company" },
      { kind: "link", label: "OS Settings", to: "/settings/os", icon: "settings" },
      { kind: "link", label: "OS Security", to: "/settings/security", icon: "approvals" },
      { kind: "link", label: "Roles", to: "/settings/roles", icon: "approvals" },
      { kind: "link", label: "Billing", to: "/settings/billing", icon: "metrics" },
    ],
  },
];

const TITLES: Record<string, string> = {
  "/": "Home",
  "/primitives": "Primitives",
  "/chat": "Chat",
  "/studio/agents": "Agents",
  "/studio/teams": "Teams",
  "/studio/workflows": "Workflows",
  "/studio/registry": "Registry",
  "/registry": "Registry",
  "/company": "Company",
  "/company/overview": "Overview",
  "/company/products": "Products",
  "/company/projects": "Projects",
  "/company/tasks": "Tasks",
  "/company/sources": "Sources",
  "/manage-os/mcp": "MCP",
  "/mcp": "MCP",
  "/manage-os/users": "User Management",
  "/users": "User Management",
  "/manage-os/service-accounts": "Service Accounts",
  "/service-accounts": "Service Accounts",
  "/manage-os/roles": "Roles",
  "/manage-os/audit": "Audit Logs",
  "/sessions": "Sessions",
  "/traces": "Traces",
  "/metrics": "Run",
  "/metrics/run-metrics": "Run",
  "/metrics/user-metrics": "Users",
  "/learning": "Learning",
  "/learning/user_memory": "User Memories",
  "/learning/user_profile": "User Profiles",
  "/learning/entity_memory": "Entity Memories",
  "/learning/session_context": "Session Context",
  "/learning/decision_log": "Decision Logs",
  "/memory": "Memory",
  "/evaluation": "Evaluation",
  "/evals": "Evaluation",
  "/knowledge": "Knowledge",
  "/filesystem": "File System",
  "/approvals": "Approvals",
  "/scheduler": "Scheduler",
  "/schedules": "Scheduler",
  "/queue": "Queue",
  "/settings/profile": "Profile",
  "/settings/organization": "Organization",
  "/settings/os": "OS Settings",
  "/settings/security": "OS Security",
  "/settings/roles": "Roles",
  "/settings/billing": "Billing",
};

export function pageTitle(pathname: string): string {
  if (pathname === "/studio/agents" || pathname.startsWith("/studio/agents/")) return "Agents";
  if (pathname === "/studio/teams" || pathname.startsWith("/studio/teams/")) return "Teams";
  if (pathname === "/studio/workflows" || pathname.startsWith("/studio/workflows/")) return "Workflows";
  if (pathname === "/studio/registry" || pathname.startsWith("/studio/registry/")) return "Registry";
  return TITLES[pathname] ?? "AgentOS";
}

export function collectLinks(items: NavItem[] = NAV): NavLinkItem[] {
  return items.flatMap((item) => (item.kind === "link" ? [item] : collectLinks(item.children)));
}

export function groupHasPath(item: NavGroupItem, pathname: string): boolean {
  return item.children.some((child) =>
    child.kind === "link" ? child.to === pathname : groupHasPath(child, pathname),
  );
}
