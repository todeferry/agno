import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { pathname, recordingClient, type Call } from "./test/client";
import { currentConfig, currentInfo, currentPaths, LOCAL_BASE, openApi } from "./test/fixtures";
import { renderConsole } from "./test/render";

const NAV_LABELS = [
  "Home",
  "Primitives",
  "Chat",
  "Sessions",
  "Traces",
  "Memory",
  "Evaluation",
  "Knowledge",
  "File System",
  "Approvals",
  "Scheduler",
  "Queue",
];

function templateHandler(options?: {
  config?: Record<string, unknown>;
  paths?: string[];
  workflows?: unknown;
  info?: Record<string, unknown>;
}) {
  const config = options?.config ?? currentConfig();
  const paths = options?.paths ?? currentPaths;
  const info = options?.info ?? currentInfo();
  return (call: Call) => {
    const path = pathname(call.url);
    if (path === "/mcp" || path.startsWith("/mcp/")) {
      throw new Error("browser GET /mcp");
    }
    if (path === "/config") return config;
    if (path === "/openapi.json") return openApi(paths);
    if (path === "/info") return info;
    if (path === "/workflows") return options?.workflows ?? { data: [] };
    if (path === "/engineers") return { data: [] };
    if (path === "/sessions" || path === "/traces" || path === "/metrics") return { data: [] };
    throw new Error(`unexpected ${call.method} ${path}`);
  };
}

describe("operator shell", () => {
  it("shows navigation, the current OS, and the content together", async () => {
    const { client } = recordingClient(LOCAL_BASE, templateHandler());
    renderConsole(client);

    expect(screen.getByRole("navigation", { name: "Primary" })).toBeVisible();
    expect(screen.getByRole("banner")).toBeVisible();
    expect(screen.getByRole("main")).toBeVisible();
    expect(await screen.findAllByText("Local AgentOS")).not.toHaveLength(0);
    expect(screen.getByRole("navigation", { name: "Primary" })).toBeVisible();
    expect(screen.getByRole("banner")).toBeVisible();
    expect(screen.getByRole("main")).toBeVisible();
  });

  it("shows the current template navigation without workflows, engineers, or a GET /mcp", async () => {
    const user = userEvent.setup();
    const { client, calls } = recordingClient(LOCAL_BASE, templateHandler());
    renderConsole(client, "/chat");

    for (const label of NAV_LABELS) {
      expect((await screen.findAllByRole("link", { name: label })).length).toBeGreaterThan(0);
    }
    const select = screen.getByRole("combobox", { name: "Agent" });
    expect(screen.getByRole("option", { name: "OS Manager" }).closest("optgroup")).toHaveAttribute("label", "Teams");
    expect(screen.getByRole("option", { name: "Company Manager" }).closest("optgroup")).toHaveAttribute("label", "Agents");
    await user.selectOptions(select, "team:os-manager-internal");
    expect(select).toHaveValue("team:os-manager-internal");
    await user.selectOptions(select, "agent:company-manager-internal");
    expect(select).toHaveValue("agent:company-manager-internal");
    expect(screen.queryByText("workflow ??")).not.toBeInTheDocument();
    expect(screen.queryByText("???")).not.toBeInTheDocument();
    expect(screen.queryByText("claude-engineer")).not.toBeInTheDocument();
    expect(screen.queryByText("codex-engineer")).not.toBeInTheDocument();
    expect(calls.some((call) => pathname(call.url) === "/mcp" || pathname(call.url).startsWith("/mcp/"))).toBe(false);
  });

  it("hides knowledge and does not request it when config and routes are both absent", async () => {
    const config = currentConfig();
    delete config.knowledge;
    const paths = currentPaths.filter((path) => !path.startsWith("/knowledge"));
    const { client, calls } = recordingClient(LOCAL_BASE, templateHandler({ config, paths }));
    renderConsole(client);

    expect((await screen.findAllByRole("link", { name: "Chat" })).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: "Knowledge" }).length).toBeGreaterThan(0);
    expect(calls.some((call) => pathname(call.url).startsWith("/knowledge"))).toBe(false);
  });

  it("keeps a section when its config field is missing but its route is mounted", async () => {
    const config = currentConfig();
    delete config.knowledge;
    const { client } = recordingClient(LOCAL_BASE, templateHandler({ config }));
    renderConsole(client);

    expect((await screen.findAllByRole("link", { name: "Knowledge" })).length).toBeGreaterThan(0);
  });

  it("does not offer workflow mode when the workflow directory is empty", async () => {
    const { client, calls } = recordingClient(
      LOCAL_BASE,
      templateHandler({ workflows: { data: [], meta: { total_count: 0 } } }),
    );
    renderConsole(client);

    expect((await screen.findAllByRole("link", { name: "Chat" })).length).toBeGreaterThan(0);
    expect(calls.some((call) => pathname(call.url) === "/workflows")).toBe(true);
    expect(screen.queryByText("workflow ??")).not.toBeInTheDocument();
  });
});
