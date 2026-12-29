import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { pathname, recordingClient, type Call } from "../test/client";
import { currentConfig, currentInfo, currentPaths, LOCAL_BASE, openApi } from "../test/fixtures";
import { renderConsole } from "../test/render";

const registry = {
  data: [
    { name: "gpt-6.1-sol", type: "model", metadata: { provider: "OpenAI", model_id: "gpt-6.1-sol" } },
    { name: "agentos-db", type: "db", metadata: { db_id: "agentos-db" } },
    {
      name: "calculator",
      type: "tool",
      metadata: { functions: [{ name: "add", description: "Add two numbers.", parameters: { type: "object", properties: {}, required: [] } }] },
    },
  ],
  meta: { page: 1, limit: 100, total_pages: 1, total_count: 3 },
};

function studioClient(handler: (call: Call) => unknown) {
  return recordingClient(LOCAL_BASE, (call) => {
    const path = pathname(call.url);
    if (path === "/config") return currentConfig();
    if (path === "/openapi.json") return openApi(currentPaths);
    if (path === "/info") return currentInfo();
    if (path === "/workflows") return { data: [] };
    return handler(call);
  });
}

describe("studio agents", () => {
  it("shows the studio empty state and a real create link", async () => {
    const { client } = studioClient((call) => {
      if (pathname(call.url) === "/components") return { data: [], meta: { total_pages: 1 } };
      throw new Error(`unexpected ${call.method} ${call.url}`);
    });
    renderConsole(client, "/studio/agents");
    expect(await screen.findByRole("heading", { name: "AgentOS Studio" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /new agent/i })).toHaveAttribute("href", "/studio/agents/create");
  });

  it("lists saved agents with draft and published states", async () => {
    const { client } = studioClient((call) => {
      if (pathname(call.url) === "/components") {
        return {
          data: [
            { component_id: "research-agent", name: "Research Agent", description: "Finds sources", current_version: 2 },
            { component_id: "draft-agent", name: "Draft Agent", description: "Still private", current_version: null },
          ],
          meta: { total_pages: 1 },
        };
      }
      throw new Error(`unexpected ${call.method} ${call.url}`);
    });
    renderConsole(client, "/studio/agents");
    expect(await screen.findByRole("heading", { name: "Research Agent" })).toBeInTheDocument();
    expect(screen.getByText("this agent is not published yet")).toBeInTheDocument();
    const chat = screen.getAllByRole("link", { name: "Chat" }).find((link) => link.getAttribute("href")?.includes("research-agent"));
    expect(chat).toHaveAttribute("href", "/chat?target=agent:research-agent");
    expect(screen.getByRole("link", { name: "Open Research Agent" })).toHaveAttribute("href", "/studio/agents/edit?id=research-agent");
  });

  it("publishes a new agent through the components API", async () => {
    const { client, calls } = studioClient((call) => {
      const path = pathname(call.url);
      if (path === "/registry") return registry;
      if (path === "/components" && call.method === "POST") {
        return { component_id: "research-agent", name: "Research Agent", current_version: 1 };
      }
      throw new Error(`unexpected ${call.method} ${call.url}`);
    });
    renderConsole(client, "/studio/agents/create");
    const user = userEvent.setup();
    await user.type(await screen.findByRole("textbox", { name: "AGENT NAME" }), "Research Agent");
    await user.selectOptions(screen.getByRole("combobox", { name: "MODEL" }), "gpt-6.1-sol");
    await user.click(screen.getByText("Select tools"));
    await user.click(screen.getByRole("checkbox", { name: "calculator" }));
    await user.click(screen.getByRole("button", { name: /publish/i }));
    const created = calls.find((call) => call.method === "POST" && pathname(call.url) === "/components");
    expect(created?.json).toMatchObject({
      component_id: "research-agent",
      component_type: "agent",
      name: "Research Agent",
      stage: "published",
      config: {
        id: "research-agent",
        model: { id: "gpt-6.1-sol", provider: "OpenAI" },
        db: { id: "agentos-db" },
        tools: [expect.objectContaining({ name: "add", toolkit: "calculator", parameters: expect.any(Object) })],
      },
    });
  });
});
