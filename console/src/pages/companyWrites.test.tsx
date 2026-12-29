import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { pathname, recordingClient, type Call } from "../test/client";
import { currentConfig, currentInfo, currentPaths, LOCAL_BASE, openApi } from "../test/fixtures";
import { renderConsole } from "../test/render";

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

describe("company and manage OS writes", () => {
  it("creates a product through the local API", async () => {
    const { client, calls } = studioClient((call) => {
      const path = pathname(call.url);
      if (path === "/company/products" && call.method === "GET") return { data: [], meta: { total_pages: 1 } };
      if (path === "/company/products" && call.method === "POST") {
        return { id: "notes", name: "Notes", purpose: "Turn notes into decisions." };
      }
      throw new Error(`unexpected ${call.method} ${path}`);
    });
    renderConsole(client, "/company/products");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /new product/i }));
    await user.type(screen.getByRole("textbox", { name: "PRODUCT NAME" }), "Notes");
    await user.type(screen.getByRole("textbox", { name: "PURPOSE" }), "Turn notes into decisions.");
    await user.click(screen.getByRole("button", { name: "Create" }));
    const created = calls.find((call) => call.method === "POST" && pathname(call.url) === "/company/products");
    expect(created?.json).toEqual({ name: "Notes", purpose: "Turn notes into decisions." });
  });

  it("creates a project for a product", async () => {
    const { client, calls } = studioClient((call) => {
      const path = pathname(call.url);
      if (path === "/company/products") return { data: [{ id: "agentos", name: "AgentOS" }] };
      if (path === "/company/projects" && call.method === "GET") return { data: [] };
      if (path === "/company/projects" && call.method === "POST") return { id: "q4", name: "Q4 release" };
      throw new Error(`unexpected ${call.method} ${path}`);
    });
    renderConsole(client, "/company/projects");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /new project/i }));
    await user.type(screen.getByRole("textbox", { name: "PROJECT NAME" }), "Q4 release");
    await user.type(screen.getByRole("textbox", { name: "OUTCOME" }), "Ship the memory API");
    await user.click(screen.getByRole("button", { name: "Create" }));
    const created = calls.find((call) => call.method === "POST" && pathname(call.url) === "/company/projects");
    expect(created?.json).toMatchObject({ product_id: "agentos", name: "Q4 release", outcome: "Ship the memory API" });
  });

  it("adds a local user", async () => {
    const users = [{ id: "user-1", name: "用户甲", status: "active" }];
    const { client, calls } = studioClient((call) => {
      const path = pathname(call.url);
      if (path === "/users" && call.method === "GET") return { data: users };
      if (path === "/users" && call.method === "POST") {
        users.push({ id: "ops", name: "Ops", status: "active" });
        return { id: "ops", name: "Ops", status: "active" };
      }
      throw new Error(`unexpected ${call.method} ${path}`);
    });
    renderConsole(client, "/manage-os/users");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /add user/i }));
    await user.type(screen.getByRole("textbox", { name: "USER ID" }), "ops");
    await user.type(screen.getByRole("textbox", { name: "USER NAME" }), "Ops");
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(calls.some((call) => call.method === "POST" && pathname(call.url) === "/users" && (call.json as { id?: string }).id === "ops")).toBe(true);
    expect(await screen.findByText("Ops")).toBeInTheDocument();
  });

  it("shows user registrations for the month that has them", async () => {
    const { client } = studioClient((call) => {
      if (pathname(call.url) === "/users/metrics") {
        return { total: 1, active: 1, disabled: 0, created_per_day: [{ date: "2026-10-30", count: 1 }] };
      }
      throw new Error(`unexpected ${call.method} ${pathname(call.url)}`);
    });
    renderConsole(client, "/metrics/user-metrics");
    expect(await screen.findByRole("heading", { name: "User Management Metrics" })).toBeInTheDocument();
    expect(screen.getByText(/no data available yet/i)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Select previous month" }));
    expect(screen.getByLabelText("Registrations")).toBeInTheDocument();
  });
});
