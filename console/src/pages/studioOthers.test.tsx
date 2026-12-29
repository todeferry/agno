import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { pathname, recordingClient, type Call } from "../test/client";
import { currentConfig, currentInfo, currentPaths, LOCAL_BASE, openApi } from "../test/fixtures";
import { renderConsole } from "../test/render";

const registry = {
  data: [
    { name: "gpt-6.1-sol", type: "model", metadata: { provider: "OpenAI", model_id: "gpt-6.1-sol" } },
    { name: "agentos-db", type: "db", metadata: { class_path: "agno.db.postgres.PostgresDb", db_id: "agentos-db" } },
    { name: "calculator", type: "tool", metadata: { functions: [{ name: "add" }, { name: "subtract" }] } },
    { name: "file_generation", type: "tool", metadata: { functions: [{ name: "generate_json_file" }] } },
    { name: "filesystem", type: "tool", metadata: { functions: [{ name: "read_file" }] } },
    { name: "parallel_tools", type: "tool", metadata: { functions: [{ name: "search" }] } },
    { name: "content_to_file", type: "function", description: "Write the previous step to a file." },
    { name: "shared-knowledge", type: "knowledge" },
  ],
  meta: { page: 1, limit: 100, total_pages: 1, total_count: 8 },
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

describe("studio teams, workflows, and registry", () => {
  it("shows the team empty state", async () => {
    const { client } = studioClient((call) => {
      if (pathname(call.url) === "/components") return { data: [], meta: { total_pages: 1 } };
      throw new Error(`unexpected ${call.method} ${call.url}`);
    });
    renderConsole(client, "/studio/teams");
    expect(await screen.findByRole("heading", { name: "AgentOS Studio" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /new team/i })).toHaveAttribute("href", "/studio/teams/create");
  });

  it("publishes a team with a real member", async () => {
    const { client, calls } = studioClient((call) => {
      const path = pathname(call.url);
      if (path === "/registry") return registry;
      if (path === "/agents") return { data: [{ id: "studio-check", name: "Studio Check" }] };
      if (path === "/components" && call.method === "POST") return { component_id: "growth-team", name: "Growth Team", current_version: 1 };
      if (path === "/components") return { data: [], meta: { total_pages: 1 } };
      throw new Error(`unexpected ${call.method} ${call.url}`);
    });
    renderConsole(client, "/studio/teams/create");
    const user = userEvent.setup();
    await user.type(await screen.findByRole("textbox", { name: "TEAM NAME" }), "Growth Team");
    await user.click(screen.getByText("Select agents or teams"));
    await user.click(screen.getByRole("checkbox", { name: "Studio Check" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "TEAM MODE" }), "route");
    await user.click(screen.getByRole("button", { name: /publish/i }));
    const created = calls.find((call) => call.method === "POST" && pathname(call.url) === "/components");
    expect(created?.json).toMatchObject({
      component_id: "growth-team",
      component_type: "team",
      stage: "published",
      config: {
        id: "growth-team",
        members: [{ type: "agent", agent_id: "studio-check" }],
        mode: "route",
        db: { id: "agentos-db" },
      },
    });
  });

  it("publishes a workflow step that points at an agent", async () => {
    const { client, calls } = studioClient((call) => {
      const path = pathname(call.url);
      if (path === "/registry") return registry;
      if (path === "/agents") return { data: [{ id: "studio-check", name: "Studio Check" }] };
      if (path === "/components" && call.method === "POST") return { component_id: "content-workflow", name: "Content Workflow", current_version: 1 };
      throw new Error(`unexpected ${call.method} ${call.url}`);
    });
    renderConsole(client, "/studio/workflows/create");
    const user = userEvent.setup();
    await user.type(await screen.findByRole("textbox", { name: "WORKFLOW NAME" }), "Content Workflow");
    await user.click(screen.getByRole("button", { name: "Add step" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "STEP TARGET" }), "agent:studio-check");
    await user.click(screen.getByRole("button", { name: /publish/i }));
    const created = calls.find((call) => call.method === "POST" && pathname(call.url) === "/components");
    expect(created?.json).toMatchObject({
      component_id: "content-workflow",
      component_type: "workflow",
      stage: "published",
      config: {
        steps: [{ type: "Step", step_id: "step-1", agent_id: "studio-check" }],
        db: { id: "agentos-db" },
      },
    });
  });

  it("renders registry cards from the local registry", async () => {
    const { client } = studioClient((call) => {
      if (pathname(call.url) === "/registry") return registry;
      throw new Error(`unexpected ${call.method} ${call.url}`);
    });
    renderConsole(client, "/studio/registry");
    expect(await screen.findByRole("heading", { name: "Registry" })).toBeInTheDocument();
    expect(screen.getByText("GPT-6.1-SOL")).toBeInTheDocument();
    expect(screen.getByText("ADD")).toBeInTheDocument();
    expect(screen.getByText("No memory managers found")).toBeInTheDocument();
    expect(screen.getByText("No session summary managers found")).toBeInTheDocument();
    expect(screen.queryByText("parallel_tools")).not.toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: /show all/i }));
    expect(screen.getByText("parallel_tools")).toBeInTheDocument();
  });
});
