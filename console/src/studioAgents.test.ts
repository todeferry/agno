import { describe, expect, it } from "vitest";
import { buildAgentConfig, draftFromConfig, emptyDraft, type RegistryItem } from "./studioAgents";

const registry: RegistryItem[] = [
  { name: "gpt-6.1-sol", type: "model", metadata: { provider: "OpenAI", model_id: "gpt-6.1-sol" } },
  { name: "agentos-db", type: "db" },
  {
    name: "calculator",
    type: "tool",
    metadata: {
      functions: [{ name: "add", description: "Add two numbers.", parameters: { type: "object", properties: {}, required: [] } }],
    },
  },
  { name: "shared-learning", type: "learning" },
];

describe("studio agent config", () => {
  it("builds a runnable component config from registry resources", () => {
    const draft = emptyDraft("agentos-db");
    draft.name = "Research Agent";
    draft.modelId = "gpt-6.1-sol";
    draft.instructions = "Find the source.\nCite it.";
    draft.toolkits = ["calculator"];
    draft.addHistory = true;
    draft.historyRuns = "3";
    draft.learning = "shared-learning";
    const built = buildAgentConfig(draft, registry, "research-agent");
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.config).toMatchObject({
      id: "research-agent",
      name: "Research Agent",
      model: { id: "gpt-6.1-sol", provider: "OpenAI" },
      db: { id: "agentos-db" },
      num_history_runs: 3,
      add_history_to_context: true,
      learning: { name: "shared-learning" },
    });
    expect(built.config.tools).toEqual([
      {
        name: "add",
        toolkit: "calculator",
        description: "Add two numbers.",
        parameters: { type: "object", properties: {}, required: [] },
      },
    ]);
    expect(JSON.stringify(built.config.db)).not.toContain("db_url");
  });

  it("reads a stored config back without keeping the expanded database url", () => {
    const draft = draftFromConfig({
      name: "Research Agent",
      model: { id: "gpt-6.1-sol", provider: "OpenAI" },
      instructions: "Find the source.",
      tools: [{ name: "add", toolkit: "calculator", parameters: { type: "object", properties: {} } }],
      db: { id: "agentos-db", db_url: "postgresql://secret", type: "postgres" },
      learning: { name: "shared-learning" },
      markdown: true,
    });
    expect(draft.dbId).toBe("agentos-db");
    expect(draft.toolkits).toEqual(["calculator"]);
    expect(draft.learning).toBe("shared-learning");
    expect(draft.advanced).toContain("markdown");
    expect(draft.advanced).not.toContain("db_url");
  });
});
