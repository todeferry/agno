import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { AgentOsError } from "../agentos";
import { pathname, recordingClient, type Call } from "../test/client";
import { currentConfig, currentInfo, currentPaths, LOCAL_BASE, openApi } from "../test/fixtures";
import { renderConsole } from "../test/render";

const lists: Record<string, unknown> = {
  "/sessions": { data: [{ session_id: "s-1", session_name: "会话甲" }] },
  "/traces": { data: [{ trace_id: "t-1", name: "追踪甲" }] },
  "/metrics": { data: [{ id: "m-1", name: "本机指标" }] },
  "/memories": { data: [{ memory_id: "mem-1", memory: "记忆甲" }] },
  "/learnings": { data: [{ id: "learn-1", name: "学习甲" }] },
  "/knowledge/content": { data: [{ id: "know-1", name: "知识甲", description: "知识正文" }] },
  "/eval-runs": { data: [{ id: "eval-1", name: "评估甲" }] },
  "/approvals": { data: [{ id: "ap-1", name: "审批甲", status: "pending" }] },
  "/schedules": { data: [{ id: "sch-1", name: "调度甲" }] },
  "/queue/jobs": { data: [{ id: "job-1", name: "队列甲" }] },
  "/company/routines": { data: [{ id: "r-1", name: "agentos-maintenance", enabled: false }] },
  "/filesystem/files": { data: [{ id: "file-1", name: "文件甲" }] },
  "/registry": { data: [{ id: "reg-1", name: "注册项甲" }] },
  "/users": { data: [{ id: "user-1", name: "用户甲" }] },
  "/service-accounts": { data: [{ id: "sa-1", name: "服务账号甲" }] },
};

function pageClient(mutate?: (call: Call, lists: Record<string, unknown>) => unknown) {
  return recordingClient(LOCAL_BASE, (call) => {
    const path = pathname(call.url);
    if (path === "/mcp" || path.startsWith("/mcp/")) {
      throw new Error("browser GET /mcp");
    }
    if (path === "/config") return currentConfig();
    if (path === "/openapi.json") return openApi(currentPaths);
    if (path === "/info") return currentInfo();
    if (path === "/workflows") return { data: [] };
    const custom = mutate?.(call, lists);
    if (custom !== undefined) return custom;
    if (path in lists && call.method === "GET") return lists[path];
    throw new Error(`unexpected ${call.method} ${path}`);
  });
}

async function shows(path: string, text: string) {
  const { client } = pageClient();
  renderConsole(client, path);
  expect(await screen.findByText(text)).toBeInTheDocument();
}

describe("local records", () => {
  it("renders sessions, traces, and metrics from the local API", async () => {
    await shows("/sessions", "会话甲");
    await shows("/traces", "追踪甲");
    await shows("/metrics", "本机指标");
  });

  it("requests each learning store from the local API", async () => {
    const { client, calls } = pageClient();
    renderConsole(client, "/learning/user_memory");
    expect(await screen.findByText("学习甲")).toBeInTheDocument();
    expect(calls.some((call) => call.url.includes("/learnings?learning_type=user_memory"))).toBe(true);
  });

  it("renders memory, learning, knowledge, and evals from the local API", async () => {
    await shows("/memory", "记忆甲");
    await shows("/learning", "学习甲");
    await shows("/knowledge", "知识甲");
    await shows("/evals", "评估甲");
  });

  it("renders approvals, schedules, and queue jobs from the local API", async () => {
    await shows("/approvals", "审批甲");
    await shows("/schedules", "调度甲");
    await shows("/queue", "队列甲");
  });

  it("renders company, filesystem, and registry records from the local API", async () => {
    await shows("/company", "agentos-maintenance");
    await shows("/filesystem", "文件甲");
    await shows("/registry", "注册项甲");
  });

  it("renders users, service accounts, and the local MCP address", async () => {
    const { client, calls } = pageClient();
    renderConsole(client, "/users");
    expect(await screen.findByText("用户甲")).toBeInTheDocument();
    renderConsole(client, "/service-accounts");
    expect(await screen.findByText("服务账号甲")).toBeInTheDocument();
    renderConsole(client, "/mcp");
    expect(await screen.findByLabelText("MCP address")).toHaveTextContent("http://127.0.0.1:8000/mcp");
    expect(calls.some((call) => pathname(call.url) === "/mcp" || pathname(call.url).startsWith("/mcp/"))).toBe(false);
  });

  it("shows a failure without linking to the hosted console", async () => {
    const { client } = recordingClient(LOCAL_BASE, (call) => {
      const path = pathname(call.url);
      if (path === "/config") return currentConfig();
      if (path === "/openapi.json") return openApi(currentPaths);
      if (path === "/info") return currentInfo();
      if (path === "/workflows") return { data: [] };
      if (path === "/sessions") throw new AgentOsError(500);
      throw new Error(`unexpected ${path}`);
    });
    renderConsole(client, "/sessions");
    expect(await screen.findByRole("alert")).toHaveTextContent("Failed to load");
    for (const anchor of document.querySelectorAll("a")) {
      expect(anchor.getAttribute("href") ?? "").not.toMatch(/os\.agno\.com|os-api\.agno\.com/);
    }
    expect(document.body.innerHTML).not.toContain("https://os.agno.com");
    expect(document.body.innerHTML).not.toContain("https://os-api.agno.com");
  });

  it("opens one session from the local session API", async () => {
    const user = userEvent.setup();
    const { client, calls } = pageClient((call) => {
      if (pathname(call.url) === "/sessions/s-1") {
        return { session_id: "s-1", chat_history: [{ content: "会话正文来自本机" }] };
      }
      return undefined;
    });
    renderConsole(client, "/sessions");
    await user.click(await screen.findByRole("button", { name: "Open" }));
    expect(await screen.findByText(/会话正文来自本机/)).toBeInTheDocument();
    expect(calls.some((call) => call.url === "http://127.0.0.1:8000/sessions/s-1")).toBe(true);
  });

  it("opens one trace from the local trace API", async () => {
    const user = userEvent.setup();
    const { client, calls } = pageClient((call) => {
      if (pathname(call.url) === "/traces/t-1") {
        return { trace_id: "t-1", name: "追踪正文来自本机" };
      }
      return undefined;
    });
    renderConsole(client, "/traces");
    await user.click(await screen.findByRole("button", { name: "Open" }));
    expect(await screen.findByText(/追踪正文来自本机/)).toBeInTheDocument();
    expect(calls.some((call) => call.url === "http://127.0.0.1:8000/traces/t-1")).toBe(true);
  });

  it("enables and disables a company routine on the local API", async () => {
    const user = userEvent.setup();
    let enabled = false;
    const { client, calls } = pageClient((call) => {
      const path = pathname(call.url);
      if (path === "/company/routines/r-1/resume" && call.method === "POST") {
        enabled = true;
        return { id: "r-1", name: "agentos-maintenance", enabled: true };
      }
      if (path === "/company/routines/r-1/pause" && call.method === "POST") {
        enabled = false;
        return { id: "r-1", name: "agentos-maintenance", enabled: false };
      }
      if (path === "/company/routines" && call.method === "GET") {
        return { data: [{ id: "r-1", name: "agentos-maintenance", enabled }] };
      }
      return undefined;
    });
    renderConsole(client, "/company");
    await user.click(await screen.findByRole("button", { name: "Enable" }));
    expect(await screen.findByText("Enabled")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Disable" }));
    expect(await screen.findByText("Disabled")).toBeInTheDocument();
    expect(calls.map((call) => call.url)).toContain("http://127.0.0.1:8000/company/routines/r-1/resume");
    expect(calls.map((call) => call.url)).toContain("http://127.0.0.1:8000/company/routines/r-1/pause");
  });

  it("submits approval decisions to the local API", async () => {
    const user = userEvent.setup();
    const rows = [
      { id: "ap-1", name: "审批甲", status: "pending" },
      { id: "ap-2", name: "审批乙", status: "pending" },
    ];
    const { client, calls } = pageClient((call) => {
      const path = pathname(call.url);
      if (path === "/approvals" && call.method === "GET") return { data: rows };
      if (path === "/approvals/ap-1/resolve") {
        rows[0] = { ...rows[0], status: "approved" };
        return { id: "ap-1", name: "审批甲", status: "approved" };
      }
      if (path === "/approvals/ap-2/resolve") {
        rows[1] = { ...rows[1], status: "rejected" };
        return { id: "ap-2", name: "审批乙", status: "rejected" };
      }
      return undefined;
    });
    renderConsole(client, "/approvals");
    await user.click((await screen.findAllByRole("button", { name: "Approve" }))[0]);
    expect(await screen.findByText("Approved")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Reject" })[0]);
    expect(await screen.findByText("Rejected")).toBeInTheDocument();
    expect(calls.find((call) => call.url.endsWith("/approvals/ap-1/resolve"))?.json).toEqual({ status: "approved" });
    expect(calls.find((call) => call.url.endsWith("/approvals/ap-2/resolve"))?.json).toEqual({ status: "rejected" });
    expect(calls.filter((call) => call.url.includes("/approvals/")).every((call) => call.url.startsWith(LOCAL_BASE))).toBe(
      true,
    );
  });

  it("runs a schedule on the local API", async () => {
    const user = userEvent.setup();
    const { client, calls } = pageClient((call) => {
      if (pathname(call.url) === "/schedules/sch-1/trigger" && call.method === "POST") return {};
      return undefined;
    });
    renderConsole(client, "/schedules");
    await user.click(await screen.findByRole("button", { name: "Run now" }));
    expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/schedules/sch-1/trigger"))).toBe(true);
  });

  it("deletes knowledge on the local API", async () => {
    const user = userEvent.setup();
    const contents = [{ id: "know-1", name: "知识甲", description: "知识正文" }];
    const { client, calls } = pageClient((call) => {
      const path = pathname(call.url);
      if (path === "/knowledge/content" && call.method === "GET") return { data: contents };
      if (path === "/knowledge/content/know-1" && call.method === "DELETE") {
        contents.splice(0, 1);
        return {};
      }
      return undefined;
    });
    renderConsole(client, "/knowledge");
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    expect(calls.some((call) => call.method === "DELETE" && call.url.endsWith("/knowledge/content/know-1"))).toBe(true);
    expect(await screen.findByText("No records")).toBeInTheDocument();
  });

  it("adds knowledge locally and keeps accounts and MCP read-only", async () => {
    const user = userEvent.setup();
    const contents = [{ id: "know-1", name: "知识甲", description: "知识正文" }];
    const { client, calls } = pageClient((call) => {
      const path = pathname(call.url);
      if (path === "/knowledge/content" && call.method === "GET") return { data: contents };
      if (path === "/knowledge/content" && call.method === "POST") {
        contents.push({ id: "know-2", name: "新笔记", description: call.form?.text_content ?? "" });
        return { id: "know-2", status: "processing" };
      }
      return undefined;
    });
    renderConsole(client, "/knowledge");
    expect(await screen.findByText("知识甲")).toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: "Content" }), "一条本地内容");
    await user.click(screen.getByRole("button", { name: "Add content" }));
    expect(await screen.findByText(/一条本地内容/)).toBeInTheDocument();
    expect(calls.some((call) => call.url === "http://127.0.0.1:8000/knowledge/content" && call.form?.text_content === "一条本地内容")).toBe(true);

    renderConsole(client, "/users");
    expect(await screen.findByText("用户甲")).toBeInTheDocument();
    renderConsole(client, "/service-accounts");
    expect(await screen.findByText("服务账号甲")).toBeInTheDocument();
    renderConsole(client, "/mcp");
    expect(await screen.findByLabelText("MCP address")).toHaveTextContent("http://127.0.0.1:8000/mcp");

    expect(screen.getByRole("region", { name: "User Management" }).querySelector("button")).not.toBeNull();
    expect(screen.getByRole("region", { name: "Service Accounts" }).querySelector("button")).not.toBeNull();
    expect(screen.getByRole("region", { name: "MCP" }).querySelector("button")).toBeNull();
    expect(calls.some((call) => pathname(call.url) === "/mcp" || pathname(call.url).startsWith("/mcp/"))).toBe(false);
  });
});
