import { describe, expect, it } from "vitest";
import { buildTeamConfig, draftFromTeamConfig, emptyTeamDraft } from "./studioTeams";
import { buildWorkflowConfig, draftFromWorkflowConfig } from "./studioWorkflows";
import type { RegistryItem } from "./studioAgents";

const registry: RegistryItem[] = [
  { name: "agentos-db", type: "db" },
  { name: "gpt-6.1-sol", type: "model", metadata: { provider: "OpenAI", model_id: "gpt-6.1-sol" } },
];

describe("studio teams and workflows", () => {
  it("builds a team with members and a database id only", () => {
    const draft = emptyTeamDraft("agentos-db");
    draft.name = "Growth Team";
    draft.members = ["agent:studio-check"];
    draft.mode = "route";
    draft.respondDirectly = true;
    const built = buildTeamConfig(draft, registry, "growth-team");
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.config.members).toEqual([{ type: "agent", agent_id: "studio-check" }]);
    expect(built.config.mode).toBe("route");
    expect(built.config.respond_directly).toBe(true);
    expect(built.config.db).toEqual({ id: "agentos-db" });
    const roundTrip = draftFromTeamConfig(built.config, "agentos-db");
    expect(roundTrip.members).toEqual(["agent:studio-check"]);
    expect(roundTrip.mode).toBe("route");
  });

  it("builds workflow steps for an agent and a function", () => {
    const built = buildWorkflowConfig(
      {
        name: "Content Workflow",
        description: "Publish a file",
        dbId: "agentos-db",
        steps: [
          { key: "reply", name: "Reply", kind: "agent", ref: "studio-check" },
          { key: "file", name: "File", kind: "function", ref: "content_to_file" },
        ],
      },
      "content-workflow",
    );
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.config.steps).toEqual([
      { type: "Step", name: "Reply", step_id: "reply", agent_id: "studio-check" },
      { type: "Step", name: "File", step_id: "file", executor_ref: "content_to_file" },
    ]);
    expect(built.config.db).toEqual({ id: "agentos-db" });
    const roundTrip = draftFromWorkflowConfig(built.config);
    expect(roundTrip.steps.map((step) => step.ref)).toEqual(["studio-check", "content_to_file"]);
  });
});
