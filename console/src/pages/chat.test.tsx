import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { pathname, recordingClient, type Call } from "../test/client";
import { currentConfig, currentInfo, currentPaths, LOCAL_BASE, openApi } from "../test/fixtures";
import { renderConsole } from "../test/render";

function chatClient(replies: { content: string; session_id: string }[]) {
  let sent = 0;
  const { client, calls } = recordingClient(LOCAL_BASE, (call: Call) => {
    const path = pathname(call.url);
    if (path === "/config") {
      return {
        ...currentConfig(),
        agents: [
          { id: "company-manager-internal", name: "Company Manager" },
          { id: "ghost-agent", name: "Ghost Agent" },
        ].slice(0, 1),
        teams: [{ id: "os-manager-internal", name: "OS Manager" }],
      };
    }
    if (path === "/openapi.json") return openApi(currentPaths);
    if (path === "/info") return currentInfo();
    if (path === "/workflows") return { data: [] };
    if (path === "/sessions" && call.method === "GET") return { data: [] };
    if (call.method === "POST") {
      const reply = replies[sent] ?? replies[replies.length - 1];
      sent += 1;
      return reply;
    }
    throw new Error(`unexpected ${call.method} ${path}`);
  });
  return { client, calls };
}

async function send(text: string) {
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox", { name: "Message" }), text);
  await user.click(screen.getByRole("button", { name: "Send" }));
}

describe("chat", () => {
  it("lists only declared agents and teams, with OS Manager as a team and Company Manager as an agent", async () => {
    const user = userEvent.setup();
    const { client } = chatClient([{ content: "不会用到", session_id: "unused" }]);
    renderConsole(client, "/chat");

    expect(await screen.findByRole("option", { name: "OS Manager" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "OS Manager" }).closest("optgroup")).toHaveAttribute("label", "Teams");
    expect(screen.getByRole("option", { name: "Company Manager" }).closest("optgroup")).toHaveAttribute("label", "Agents");
    expect(screen.queryByRole("option", { name: "Ghost Agent" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Ghost Team" })).not.toBeInTheDocument();
    const select = screen.getByRole("combobox", { name: "Agent" });
    await user.selectOptions(select, "team:os-manager-internal");
    await user.selectOptions(select, "agent:company-manager-internal");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "OS Manager",
      "Company Manager",
    ]);
  });

  it("sends a team follow-up with the session id from the first reply", async () => {
    const { client, calls } = chatClient([
      { content: "团队回复", session_id: "team-session" },
      { content: "团队继续", session_id: "team-session" },
    ]);
    renderConsole(client, "/chat");
    expect(await screen.findByRole("option", { name: "OS Manager" })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Agent" }), "team:os-manager-internal");
    await send("第一条");
    expect(await screen.findByText("团队回复")).toBeInTheDocument();
    await send("第二条");
    expect(await screen.findByText("团队继续")).toBeInTheDocument();

    const posts = calls.filter((call) => call.method === "POST");
    expect(posts.map((call) => call.url)).toEqual([
      "http://127.0.0.1:8000/teams/os-manager-internal/runs",
      "http://127.0.0.1:8000/teams/os-manager-internal/runs",
    ]);
    expect(posts[0]?.form?.session_id).toBeUndefined();
    expect(posts[1]?.form?.session_id).toBe("team-session");
    expect(posts[1]?.form?.message).toBe("第二条");
  });

  it("polls a background team run with the session id returned at acceptance", async () => {
    const { client, calls } = recordingClient(LOCAL_BASE, (call) => {
      const path = pathname(call.url);
      if (path === "/config") return currentConfig();
      if (path === "/openapi.json") return openApi(currentPaths);
      if (path === "/info") return currentInfo();
      if (path === "/workflows") return { data: [] };
      if (path === "/sessions" && call.method === "GET") return { data: [] };
      if (call.method === "POST" && path === "/teams/os-manager-internal/runs") {
        return { run_id: "run-1", session_id: "sess-1", status: "PENDING" };
      }
      if (call.method === "GET" && path === "/teams/os-manager-internal/runs/run-1") {
        return { run_id: "run-1", session_id: "sess-1", status: "COMPLETED", content: "后台回复" };
      }
      throw new Error(`unexpected ${call.method} ${path}`);
    });
    renderConsole(client, "/chat");
    expect(await screen.findByRole("option", { name: "OS Manager" })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Agent" }), "team:os-manager-internal");
    await send("你好");
    expect(await screen.findByText("后台回复", {}, { timeout: 4000 })).toBeInTheDocument();
    const poll = calls.find((call) => call.method === "GET" && call.url.includes("/runs/run-1"));
    expect(new URL(poll?.url ?? "http://127.0.0.1:8000/").searchParams.get("session_id")).toBe("sess-1");
  });

  it("sends an agent follow-up with the session id from the first reply", async () => {
    const { client, calls } = chatClient([
      { content: "代理回复", session_id: "agent-session" },
      { content: "代理继续", session_id: "agent-session" },
    ]);
    renderConsole(client, "/chat");
    expect(await screen.findByRole("option", { name: "Company Manager" })).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Agent" }), "agent:company-manager-internal");
    await send("问代理");
    expect(await screen.findByText("代理回复")).toBeInTheDocument();
    await send("再问");
    expect(await screen.findByText("代理继续")).toBeInTheDocument();

    const posts = calls.filter((call) => call.method === "POST");
    expect(posts.map((call) => call.url)).toEqual([
      "http://127.0.0.1:8000/agents/company-manager-internal/runs",
      "http://127.0.0.1:8000/agents/company-manager-internal/runs",
    ]);
    expect(posts[0]?.form?.session_id).toBeUndefined();
    expect(posts[1]?.form?.session_id).toBe("agent-session");
  });

  it("continues a saved session and forks it on the local API", async () => {
    const user = userEvent.setup();
    const { client, calls } = recordingClient(LOCAL_BASE, (call) => {
      const path = pathname(call.url);
      if (path === "/config") {
        return {
          ...currentConfig(),
          agents: [{ id: "company-manager-internal", name: "Company Manager" }],
          teams: [{ id: "os-manager-internal", name: "OS Manager" }],
        };
      }
      if (path === "/openapi.json") return openApi(currentPaths);
      if (path === "/info") return currentInfo();
      if (path === "/workflows") return { data: [] };
      if (path === "/sessions" && call.method === "GET") {
        return { data: [{ session_id: "saved-1", session_name: "已有会话", session_type: "team" }] };
      }
      if (path === "/sessions/saved-1") {
        return {
          session_id: "saved-1",
          chat_history: [
            { role: "user", content: "历史消息" },
            { role: "assistant", content: "历史回复" },
          ],
        };
      }
      if (path === "/teams/os-manager-internal/sessions/saved-1/fork" && call.method === "POST") {
        return { session_id: "forked-1" };
      }
      if (call.method === "POST" && path.endsWith("/runs")) {
        return { content: "继续回复", session_id: "forked-1" };
      }
      throw new Error(`unexpected ${call.method} ${path}`);
    });
    renderConsole(client, "/chat");
    await user.click(await screen.findByRole("button", { name: "Sessions" }));
    await user.click(await screen.findByRole("button", { name: "已有会话" }));
    expect(await screen.findByText("历史回复")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Fork session" }));
    await send("下一条");
    expect(await screen.findByText("继续回复")).toBeInTheDocument();
    expect(calls.some((call) => call.method === "POST" && call.url.endsWith("/teams/os-manager-internal/sessions/saved-1/fork"))).toBe(true);
    const run = calls.find((call) => call.method === "POST" && call.url.endsWith("/runs"));
    expect(run?.form?.session_id).toBe("forked-1");
  });
});
