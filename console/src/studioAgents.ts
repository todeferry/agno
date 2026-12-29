import { isRecord } from "./records";

export type RegistryItem = {
  name: string;
  type: string;
  description?: string;
  metadata?: Record<string, unknown>;
};

export type AgentDraft = {
  name: string;
  modelId: string;
  instructions: string;
  toolkits: string[];
  dbId: string;
  historyRuns: string;
  addHistory: boolean;
  enableSummaries: boolean;
  addSummary: boolean;
  sessionState: string;
  addSessionState: boolean;
  agenticState: boolean;
  knowledge: string;
  searchKnowledge: boolean;
  addKnowledge: boolean;
  agenticMemory: boolean;
  updateMemory: boolean;
  addMemories: boolean;
  learning: string;
  advanced: string;
};

export type StudioAgent = {
  id: string;
  name: string;
  description: string;
  currentVersion: number | null;
};

export type AgentVersion = {
  version: number;
  stage: string;
  label: string;
  config: Record<string, unknown>;
};

const MANAGED = new Set([
  "id",
  "name",
  "description",
  "model",
  "instructions",
  "tools",
  "db",
  "num_history_runs",
  "add_history_to_context",
  "enable_session_summaries",
  "add_session_summary_to_context",
  "session_state",
  "add_session_state_to_context",
  "enable_agentic_state",
  "knowledge",
  "search_knowledge",
  "add_knowledge_to_context",
  "enable_agentic_memory",
  "update_memory_on_run",
  "add_memories_to_context",
  "learning",
  "members",
  "mode",
  "respond_directly",
  "delegate_to_all_members",
  "steps",
]);

export function emptyDraft(dbId = ""): AgentDraft {
  return {
    name: "",
    modelId: "",
    instructions: "",
    toolkits: [],
    dbId,
    historyRuns: "",
    addHistory: false,
    enableSummaries: false,
    addSummary: false,
    sessionState: "",
    addSessionState: false,
    agenticState: false,
    knowledge: "",
    searchKnowledge: true,
    addKnowledge: false,
    agenticMemory: false,
    updateMemory: false,
    addMemories: false,
    learning: "",
    advanced: "",
  };
}

export function agentIdFromName(name: string, prefix = "agent"): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  if (slug) return slug;
  let hash = 0;
  for (const char of name.trim()) hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  return `${prefix}-${hash.toString(16)}`;
}

export function instructionSummary(instructions: string): string | undefined {
  const line = instructions
    .split("\n")
    .map((item) => item.trim())
    .find(Boolean);
  return line ? line.slice(0, 240) : undefined;
}

export function registryItems(body: unknown): RegistryItem[] {
  if (!isRecord(body) || !Array.isArray(body.data)) return [];
  return body.data.flatMap((item) => {
    if (!isRecord(item) || typeof item.name !== "string" || typeof item.type !== "string") return [];
    return [
      {
        name: item.name,
        type: item.type,
        description: typeof item.description === "string" ? item.description : undefined,
        metadata: isRecord(item.metadata) ? item.metadata : undefined,
      },
    ];
  });
}

export function studioAgents(body: unknown): StudioAgent[] {
  if (!isRecord(body) || !Array.isArray(body.data)) return [];
  return body.data.flatMap((item) => {
    if (!isRecord(item) || typeof item.component_id !== "string") return [];
    if (item.deleted_at != null) return [];
    return [
      {
        id: item.component_id,
        name: typeof item.name === "string" && item.name.trim() ? item.name : item.component_id,
        description: typeof item.description === "string" ? item.description : "",
        currentVersion: typeof item.current_version === "number" ? item.current_version : null,
      },
    ];
  });
}

export function agentVersions(body: unknown): AgentVersion[] {
  const rows = Array.isArray(body) ? body : isRecord(body) && Array.isArray(body.data) ? body.data : [];
  return rows
    .flatMap((item) => {
      if (!isRecord(item) || typeof item.version !== "number" || !isRecord(item.config)) return [];
      return [
        {
          version: item.version,
          stage: typeof item.stage === "string" ? item.stage : "draft",
          label: typeof item.label === "string" ? item.label : "",
          config: item.config,
        },
      ];
    })
    .sort((left, right) => right.version - left.version);
}

export function draftFromConfig(config: Record<string, unknown>, dbFallback = ""): AgentDraft {
  const draft = emptyDraft(dbFallback);
  if (typeof config.name === "string") draft.name = config.name;
  const model = config.model;
  if (isRecord(model)) {
    const id = typeof model.id === "string" ? model.id : typeof model.model === "string" ? model.model : "";
    draft.modelId = id;
  } else if (typeof model === "string") {
    draft.modelId = model;
  }
  if (typeof config.instructions === "string") draft.instructions = config.instructions;
  else if (Array.isArray(config.instructions)) {
    draft.instructions = config.instructions.filter((item) => typeof item === "string").join("\n");
  }
  if (Array.isArray(config.tools)) {
    const names = new Set<string>();
    for (const tool of config.tools) {
      if (!isRecord(tool)) continue;
      const toolkit = typeof tool.toolkit === "string" ? tool.toolkit : typeof tool.name === "string" ? tool.name : "";
      if (toolkit) names.add(toolkit);
    }
    draft.toolkits = [...names];
  }
  if (isRecord(config.db) && typeof config.db.id === "string") draft.dbId = config.db.id;
  else if (!("db" in config)) draft.dbId = dbFallback;
  else draft.dbId = "";
  if (typeof config.num_history_runs === "number") draft.historyRuns = String(config.num_history_runs);
  draft.addHistory = config.add_history_to_context === true;
  draft.enableSummaries = config.enable_session_summaries === true;
  draft.addSummary = config.add_session_summary_to_context === true;
  if (isRecord(config.session_state)) draft.sessionState = JSON.stringify(config.session_state, null, 2);
  draft.addSessionState = config.add_session_state_to_context === true;
  draft.agenticState = config.enable_agentic_state === true;
  if (isRecord(config.knowledge) && typeof config.knowledge.name === "string") draft.knowledge = config.knowledge.name;
  draft.searchKnowledge = config.search_knowledge !== false;
  draft.addKnowledge = config.add_knowledge_to_context === true;
  draft.agenticMemory = config.enable_agentic_memory === true;
  draft.updateMemory = config.update_memory_on_run === true;
  draft.addMemories = config.add_memories_to_context === true;
  if (isRecord(config.learning) && typeof config.learning.name === "string") draft.learning = config.learning.name;
  else if (config.learning === true) draft.learning = "";
  const extra: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config)) {
    if (!MANAGED.has(key)) extra[key] = value;
  }
  draft.advanced = Object.keys(extra).length > 0 ? JSON.stringify(extra, null, 2) : "";
  return draft;
}

function toolPayload(draft: AgentDraft, registry: RegistryItem[]): Record<string, unknown>[] {
  const tools: Record<string, unknown>[] = [];
  for (const toolkitName of draft.toolkits) {
    const item = registry.find((entry) => entry.type === "tool" && entry.name === toolkitName);
    const functions = item?.metadata && Array.isArray(item.metadata.functions) ? item.metadata.functions : [];
    const usable = functions.filter(isRecord).filter((fn) => typeof fn.name === "string");
    if (usable.length === 0) {
      tools.push({
        name: toolkitName,
        toolkit: toolkitName,
        parameters: { type: "object", properties: {}, required: [] },
      });
      continue;
    }
    for (const fn of usable) {
      tools.push({
        name: fn.name,
        toolkit: toolkitName,
        description: typeof fn.description === "string" ? fn.description : undefined,
        parameters: isRecord(fn.parameters) ? fn.parameters : { type: "object", properties: {}, required: [] },
      });
    }
  }
  return tools;
}

export function buildAgentConfig(
  draft: AgentDraft,
  registry: RegistryItem[],
  componentId: string,
): { ok: true; config: Record<string, unknown> } | { ok: false; error: string } {
  const name = draft.name.trim();
  if (!name) return { ok: false, error: "Enter an agent name." };
  const config: Record<string, unknown> = { id: componentId, name };
  if (draft.modelId) {
    const model = registry.find((entry) => entry.type === "model" && (entry.name === draft.modelId || entry.metadata?.model_id === draft.modelId));
    const id = typeof model?.metadata?.model_id === "string" ? model.metadata.model_id : draft.modelId;
    const provider = typeof model?.metadata?.provider === "string" ? model.metadata.provider : undefined;
    config.model = provider ? { id, provider } : { id };
  }
  if (draft.instructions.trim()) config.instructions = draft.instructions;
  const summary = instructionSummary(draft.instructions);
  if (summary) config.description = summary;
  const tools = toolPayload(draft, registry);
  if (tools.length > 0) config.tools = tools;
  if (draft.dbId) config.db = { id: draft.dbId };
  const runs = draft.historyRuns.trim();
  if (runs) {
    const parsed = Number(runs);
    if (!Number.isInteger(parsed) || parsed < 0) return { ok: false, error: "Number of history runs must be a whole number." };
    config.num_history_runs = parsed;
  }
  if (draft.addHistory) config.add_history_to_context = true;
  if (draft.enableSummaries) config.enable_session_summaries = true;
  if (draft.addSummary) config.add_session_summary_to_context = true;
  if (draft.sessionState.trim()) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(draft.sessionState);
    } catch {
      return { ok: false, error: "Session state must be JSON." };
    }
    if (!isRecord(parsed)) return { ok: false, error: "Session state must be a JSON object." };
    config.session_state = parsed;
  }
  if (draft.addSessionState) config.add_session_state_to_context = true;
  if (draft.agenticState) config.enable_agentic_state = true;
  if (draft.knowledge) config.knowledge = { name: draft.knowledge };
  if (draft.knowledge && !draft.searchKnowledge) config.search_knowledge = false;
  if (draft.addKnowledge) config.add_knowledge_to_context = true;
  if (draft.agenticMemory) config.enable_agentic_memory = true;
  if (draft.updateMemory) config.update_memory_on_run = true;
  if (draft.addMemories) config.add_memories_to_context = true;
  if (draft.learning) config.learning = { name: draft.learning };
  if (draft.advanced.trim()) {
    let extra: unknown;
    try {
      extra = JSON.parse(draft.advanced);
    } catch {
      return { ok: false, error: "Advanced configuration must be JSON." };
    }
    if (!isRecord(extra)) return { ok: false, error: "Advanced configuration must be a JSON object." };
    const rest = { ...extra };
    delete rest.db;
    Object.assign(config, rest);
    if (draft.dbId) config.db = { id: draft.dbId };
  }
  return { ok: true, config };
}
