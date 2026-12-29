import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import type { AgentOsClient } from "./agentos";
import type { SectionId } from "./catalog";
import { discover, type Discovery } from "./discovery";
import { Icon, type IconName } from "./icons";
import { collectLinks, groupHasPath, NAV, pageTitle, type NavGroupItem, type NavItem } from "./nav";
import { AgentEditorPage } from "./pages/AgentEditorPage";
import { AgentsPage } from "./pages/AgentsPage";
import { ChatPage } from "./pages/ChatPage";
import { HomePage } from "./pages/HomePage";
import { PrimitivesPage } from "./pages/PrimitivesPage";
import { RegistryPage } from "./pages/RegistryPage";
import { RuntimePage } from "./pages/RuntimePage";
import { TeamEditorPage } from "./pages/TeamEditorPage";
import { TeamsPage } from "./pages/TeamsPage";
import { WorkflowEditorPage } from "./pages/WorkflowEditorPage";
import { WorkflowsPage } from "./pages/WorkflowsPage";
import { SectionPage } from "./pages/SectionPage";
import { SourcesPage, TasksPage, ProductsPage, ProjectsPage } from "./pages/CompanyBoards";
import { StaticPage } from "./pages/StaticPage";

function chromeName(name: string | undefined): string {
  if (!name) return "AgentOS";
  if (/^[0-9a-f]{8}-[0-9a-f-]{20,}$/i.test(name)) return "AgentOS";
  return name;
}

const HOSTED_GAPS: Record<string, { title: string; body: string }> = {
  organization: {
    title: "Organization",
    body: "This runtime has no organization record. The org name, member invites, and org switcher belong to the hosted Agno account, and the local API has no route for them.",
  },
  roles: {
    title: "Roles",
    body: "This runtime has no role-management route. Organization roles belong to the hosted Agno account. Local users are listed under User Management and stay read-only.",
  },
  audit: {
    title: "Audit Logs",
    body: "This runtime has no audit-log route. The hosted control plane stores those events.",
  },
  billing: {
    title: "Billing",
    body: "This runtime has no billing route. Plans, invoices, and upgrade checkout belong to the hosted Agno account.",
  },
};

const DEFAULT_RECENTS = ["/sessions", "/chat", "/primitives", "/queue"];

type PaletteRow = {
  id: string;
  label: string;
  icon: IconName;
  hint?: string;
  run: () => void;
};

function utcStamp(date = new Date()): string {
  const hours = String(date.getUTCHours()).padStart(2, "0");
  const minutes = String(date.getUTCMinutes()).padStart(2, "0");
  return `${hours}:${minutes} UTC`;
}

export function ConsoleShell({ client }: { client: AgentOsClient }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [discovery, setDiscovery] = useState<Discovery | null>(null);
  const [failed, setFailed] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [palette, setPalette] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteView, setPaletteView] = useState<"root" | "pages" | "os" | "org">("root");
  const [activeIndex, setActiveIndex] = useState(0);
  const [recents, setRecents] = useState<string[]>(DEFAULT_RECENTS);
  const [clock, setClock] = useState(utcStamp);

  useEffect(() => {
    let cancelled = false;
    discover(client)
      .then((next) => {
        if (!cancelled) setDiscovery(next);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [client]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette(true);
      }
      if (event.key === "Escape") {
        setPalette(false);
        setPaletteQuery("");
        setPaletteView("root");
        setActiveIndex(0);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const title = pageTitle(location.pathname);
  const osLabel = chromeName(discovery?.osName);
  const links = useMemo(() => collectLinks(), []);

  function closePalette() {
    setPalette(false);
    setPaletteQuery("");
    setPaletteView("root");
    setActiveIndex(0);
  }

  function openPage(to: string) {
    navigate(to);
    closePalette();
  }

  function toggleTheme() {
    const next = document.documentElement.dataset.theme === "dark" ? "" : "dark";
    if (next) document.documentElement.dataset.theme = next;
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem("local-operator-theme", next || "light");
    } catch {
      /* the page still toggles for this visit */
    }
    closePalette();
  }

  useEffect(() => {
    try {
      const saved = localStorage.getItem("local-operator-theme");
      if (saved === "dark") document.documentElement.dataset.theme = "dark";
      const stored = sessionStorage.getItem("local-operator-recents");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.every((item) => typeof item === "string")) setRecents(parsed);
      }
    } catch {
      /* keep the default recents */
    }
  }, []);

  useEffect(() => {
    const known = links.some((item) => item.to === location.pathname);
    if (!known) return;
    setRecents((current) => {
      const next = [location.pathname, ...current.filter((path) => path !== location.pathname)].slice(0, 4);
      try {
        sessionStorage.setItem("local-operator-recents", JSON.stringify(next));
      } catch {
        /* recents stay in memory */
      }
      return next;
    });
  }, [links, location.pathname]);

  useEffect(() => {
    if (!palette) return;
    const timer = window.setInterval(() => setClock(utcStamp()), 30_000);
    return () => window.clearInterval(timer);
  }, [palette]);

  const paletteRows = useMemo((): PaletteRow[] => {
    const needle = paletteQuery.trim().toLowerCase();
    const pageRows = links
      .filter((item) => item.label.toLowerCase().includes(needle))
      .map((item) => ({ id: item.to, label: item.label, icon: item.icon, run: () => openPage(item.to) }));
    const recentRows = recents.flatMap((path) => {
      const item = links.find((link) => link.to === path);
      if (!item || (needle && !item.label.toLowerCase().includes(needle))) return [];
      return [{ id: `recent:${item.to}`, label: item.label, icon: item.icon, run: () => openPage(item.to) }];
    });
    const commands: PaletteRow[] = [
      { id: "navigate", label: "Navigate to page", icon: "primitives", hint: "drill", run: () => { setPaletteView("pages"); setActiveIndex(0); } },
      { id: "os", label: "Switch AgentOS", icon: "home", hint: "drill", run: () => { setPaletteView("os"); setActiveIndex(0); } },
      { id: "org", label: "Switch organization", icon: "company", hint: "drill", run: () => { setPaletteView("org"); setActiveIndex(0); } },
      { id: "theme", label: "Change theme", icon: "settings", run: toggleTheme },
    ].filter((item) => !needle || item.label.toLowerCase().includes(needle)) as PaletteRow[];
    if (paletteView === "pages") return pageRows;
    if (paletteView === "os") {
      return [{ id: "only-os", label: osLabel, icon: "home" as IconName, run: closePalette }];
    }
    if (paletteView === "org") return [];
    if (needle) return [...commands, ...pageRows];
    return [...recentRows, ...commands];
  }, [links, osLabel, paletteQuery, paletteView, recents]);

  return (
    <div className={collapsed ? "app is-collapsed" : "app"}>
      <aside className="sidebar">
        <div className="sidebar-top">
          <button type="button" className="org" aria-label="Current OS">
            <span className="avatar">{osLabel.slice(0, 1)}</span>
            <span className="nav-label">{osLabel}</span>
          </button>
          <button type="button" aria-label="Collapse sidebar" onClick={() => setCollapsed((value) => !value)}>
            <Icon name="chevron" />
          </button>
        </div>
        <button type="button" className="search-button" onClick={() => { setPaletteView("root"); setPaletteQuery(""); setActiveIndex(0); setPalette(true); }}>
          <Icon name="search" />
          <span className="nav-label">Search</span>
          <kbd className="nav-label">Ctrl+K</kbd>
        </button>
        <nav className="nav" aria-label="Primary" data-region="nav">
          {NAV.map((item) => (
            <NavNode key={item.label} item={item} pathname={location.pathname} />
          ))}
        </nav>
        <div className="sidebar-foot">
          <Link to="/chat" className="nav-link">
            <Icon name="ask" />
            <span className="nav-label">Ask your OS</span>
          </Link>
          <a className="nav-link" href="mailto:support@agno.com">
            <Icon name="help" />
            <span className="nav-label">Get help</span>
          </a>
          <p className="user-row">
            <span className="avatar">L</span>
            <span className="nav-label">Local operator</span>
          </p>
        </div>
      </aside>
      <div className="stage">
        <header className="topbar" data-region="os">
          <p className="crumb">
            <strong>
              <span className="os-dot" />
              <span>{osLabel}</span>
              <Icon name="chevron" />
            </strong>
            <span className="sep">/</span>
            <span>{title}</span>
          </p>
          <div className="top-actions">
            <button type="button"><Icon name="help" /> Learn more</button>
            <button type="button" onClick={() => window.location.reload()}>
              <Icon name="refresh" />
              Refresh
            </button>
          </div>
        </header>
        <main className="content" data-region="content">
          {failed ? <p role="alert">Failed to load</p> : null}
          {!failed && discovery == null ? <p className="muted">Loading</p> : null}
          {discovery ? (
            <Routes>
              <Route path="/" element={<HomePage client={client} discovery={discovery} />} />
              <Route path="/chat" element={<ChatPage client={client} discovery={discovery} />} />
              <Route path="/primitives" element={<PrimitivesPage discovery={discovery} kind="all" />} />
              <Route path="/studio/agents" element={<AgentsPage client={client} />} />
              <Route path="/studio/agents/create" element={<AgentEditorPage client={client} mode="create" />} />
              <Route path="/studio/agents/edit" element={<AgentEditorPage client={client} mode="edit" />} />
              <Route path="/studio/teams" element={<TeamsPage client={client} />} />
              <Route path="/studio/teams/create" element={<TeamEditorPage client={client} mode="create" />} />
              <Route path="/studio/teams/edit" element={<TeamEditorPage client={client} mode="edit" />} />
              <Route path="/studio/workflows" element={<WorkflowsPage client={client} />} />
              <Route path="/studio/workflows/create" element={<WorkflowEditorPage client={client} mode="create" />} />
              <Route path="/studio/workflows/edit" element={<WorkflowEditorPage client={client} mode="edit" />} />
              <Route path="/studio/registry" element={<RegistryPage client={client} />} />
              {dataRoute("/sessions", "sessions", client, discovery)}
              {dataRoute("/traces", "traces", client, discovery)}
              {dataRoute("/metrics", "metrics", client, discovery, "Run")}
              {dataRoute("/metrics/run-metrics", "metrics", client, discovery, "Run")}
              {dataRoute("/metrics/user-metrics", "metrics", client, discovery, "Users", "/users/metrics")}
              {dataRoute("/memory", "memory", client, discovery)}
              {dataRoute("/learning", "learning", client, discovery)}
              {dataRoute("/learning/user_memory", "learning", client, discovery, "User Memories", "/learnings?learning_type=user_memory")}
              {dataRoute("/learning/user_profile", "learning", client, discovery, "User Profiles", "/learnings?learning_type=user_profile")}
              {dataRoute("/learning/entity_memory", "learning", client, discovery, "Entity Memories", "/learnings?learning_type=entity_memory")}
              {dataRoute("/learning/session_context", "learning", client, discovery, "Session Context", "/learnings?learning_type=session_context")}
              {dataRoute("/learning/decision_log", "learning", client, discovery, "Decision Logs", "/learnings?learning_type=decision_log")}
              {dataRoute("/knowledge", "knowledge", client, discovery)}
              {dataRoute("/evaluation", "evals", client, discovery, "Evaluation")}
              {dataRoute("/evals", "evals", client, discovery, "Evaluation")}
              {dataRoute("/approvals", "approvals", client, discovery)}
              {dataRoute("/scheduler", "schedules", client, discovery, "Scheduler")}
              {dataRoute("/schedules", "schedules", client, discovery, "Scheduler")}
              {dataRoute("/queue", "queue", client, discovery)}
              {dataRoute("/company", "company", client, discovery, "Overview")}
              {dataRoute("/company/overview", "company", client, discovery, "Overview")}
              <Route path="/company/products" element={<ProductsPage client={client} />} />
              <Route path="/company/projects" element={<ProjectsPage client={client} />} />
              <Route path="/company/tasks" element={<TasksPage client={client} />} />
              <Route path="/company/sources" element={<SourcesPage client={client} />} />
              {dataRoute("/filesystem", "filesystem", client, discovery, "File System")}
              {dataRoute("/registry", "registry", client, discovery)}
              {dataRoute("/users", "users", client, discovery, "User Management")}
              {dataRoute("/manage-os/users", "users", client, discovery, "User Management")}
              {dataRoute("/service-accounts", "service-accounts", client, discovery, "Service Accounts")}
              {dataRoute("/manage-os/service-accounts", "service-accounts", client, discovery, "Service Accounts")}
              {dataRoute("/mcp", "mcp", client, discovery)}
              {dataRoute("/manage-os/mcp", "mcp", client, discovery)}
              <Route path="/manage-os/roles" element={<StaticPage title={HOSTED_GAPS.roles.title} body={HOSTED_GAPS.roles.body} />} />
              <Route path="/manage-os/audit" element={<StaticPage title={HOSTED_GAPS.audit.title} body={HOSTED_GAPS.audit.body} />} />
              <Route path="/settings/profile" element={<RuntimePage client={client} kind="profile" />} />
              <Route path="/settings/organization" element={<StaticPage title={HOSTED_GAPS.organization.title} body={HOSTED_GAPS.organization.body} />} />
              <Route path="/settings/os" element={<RuntimePage client={client} kind="os" />} />
              <Route path="/settings/security" element={<RuntimePage client={client} kind="security" />} />
              <Route path="/settings/roles" element={<StaticPage title={HOSTED_GAPS.roles.title} body={HOSTED_GAPS.roles.body} />} />
              <Route path="/settings/billing" element={<StaticPage title={HOSTED_GAPS.billing.title} body={HOSTED_GAPS.billing.body} />} />
              <Route path="*" element={<p>This page does not exist.</p>} />
            </Routes>
          ) : null}
        </main>
      </div>
      {palette ? (
        <div className="palette-backdrop" onClick={closePalette}>
          <div
            className="palette"
            role="dialog"
            aria-label="Search"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveIndex((index) => Math.min(index + 1, Math.max(paletteRows.length - 1, 0)));
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex((index) => Math.max(index - 1, 0));
              }
              if (event.key === "Enter" && paletteRows[activeIndex]) {
                event.preventDefault();
                paletteRows[activeIndex].run();
              }
            }}
          >
            <input
              autoFocus
              aria-label="Search pages"
              placeholder="Type a command or search..."
              value={paletteQuery}
              onChange={(event) => {
                setPaletteQuery(event.target.value);
                setPaletteView("root");
                setActiveIndex(0);
              }}
            />
            <div className="palette-body">
              {paletteView === "root" && !paletteQuery.trim() ? <p className="palette-label">Recents</p> : null}
              {paletteRows.map((row, index) => {
                const showCommands = paletteView === "root" && !paletteQuery.trim() && row.id === "navigate";
                return (
                  <div key={row.id}>
                    {showCommands ? <p className="palette-label">Commands</p> : null}
                    <button
                      type="button"
                      className={index === activeIndex ? "palette-row is-active" : "palette-row"}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={row.run}
                    >
                      <Icon name={row.icon} />
                      <span>{row.label}</span>
                      {row.hint === "drill" ? <Icon name="chevron" /> : null}
                    </button>
                  </div>
                );
              })}
              {paletteView === "org" ? (
                <p className="muted palette-label">{HOSTED_GAPS.organization.body}</p>
              ) : null}
              {paletteView === "os" ? (
                <p className="muted palette-label">This runtime has one OS.</p>
              ) : null}
            </div>
            <div className="palette-foot">
              <span className="mark" aria-hidden="true" />
              <span className="mono-quiet">{clock}</span>
              <span className="palette-select">
                <kbd>↵</kbd> Select
              </span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function dataRoute(
  path: string,
  section: SectionId,
  client: AgentOsClient,
  discovery: Discovery,
  label?: string,
  listPath?: string,
  mode?: "readonly",
) {
  return (
    <Route
      key={path}
      path={path}
      element={
        <SectionPage
          client={client}
          discovery={discovery}
          section={section}
          label={label}
          listPath={listPath}
          mode={mode}
        />
      }
    />
  );
}

function NavNode({ item, pathname }: { item: NavItem; pathname: string }) {
  if (item.kind === "link") {
    return (
      <NavLink className="nav-link" to={item.to} end={item.end}>
        <Icon name={item.icon} />
        <span className="nav-label">{item.label}</span>
      </NavLink>
    );
  }
  return <NavGroup item={item} pathname={pathname} />;
}

function NavGroup({ item, pathname }: { item: NavGroupItem; pathname: string }) {
  const active = groupHasPath(item, pathname);
  const [open, setOpen] = useState(Boolean(item.open) || active);

  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);

  return (
    <div className={["nav-group", active ? "is-current" : "", item.section ? "is-section" : ""].filter(Boolean).join(" ")}>
      <button type="button" className="nav-link nav-group-button" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {item.section ? null : <Icon name={item.icon} />}
        <span className="nav-label">{item.label}</span>
        <Icon name="chevron" />
      </button>
      {open ? (
        <div className="nav-children">
          {item.children.map((child) => (
            <NavNode key={child.label + ("to" in child ? child.to : "")} item={child} pathname={pathname} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
