import { isRecord } from "./records";
import { agentIdFromName } from "./studioAgents";

export type WorkflowStepDraft = {
  key: string;
  name: string;
  kind: "agent" | "function";
  ref: string;
};

export type WorkflowDraft = {
  name: string;
  description: string;
  dbId: string;
  steps: WorkflowStepDraft[];
};

export function emptyWorkflowDraft(dbId = ""): WorkflowDraft {
  return { name: "", description: "", dbId, steps: [] };
}

export function workflowIdFromName(name: string): string {
  return agentIdFromName(name, "workflow");
}

export function draftFromWorkflowConfig(config: Record<string, unknown>, dbFallback = ""): WorkflowDraft {
  const draft = emptyWorkflowDraft(dbFallback);
  if (typeof config.name === "string") draft.name = config.name;
  if (typeof config.description === "string") draft.description = config.description;
  if (isRecord(config.db) && typeof config.db.id === "string") draft.dbId = config.db.id;
  else if (!("db" in config)) draft.dbId = dbFallback;
  if (!Array.isArray(config.steps)) return draft;
  draft.steps = config.steps.flatMap((step, index) => {
    if (!isRecord(step)) return [];
    const ref = typeof step.agent_id === "string" ? step.agent_id : typeof step.executor_ref === "string" ? step.executor_ref : "";
    if (!ref) return [];
    return [
      {
        key: typeof step.step_id === "string" ? step.step_id : `step-${index + 1}`,
        name: typeof step.name === "string" ? step.name : "",
        kind: typeof step.executor_ref === "string" ? "function" as const : "agent" as const,
        ref,
      },
    ];
  });
  return draft;
}

export function buildWorkflowConfig(
  draft: WorkflowDraft,
  componentId: string,
): { ok: true; config: Record<string, unknown> } | { ok: false; error: string } {
  const name = draft.name.trim();
  if (!name) return { ok: false, error: "Enter a workflow name." };
  const config: Record<string, unknown> = { id: componentId, name };
  if (draft.description.trim()) config.description = draft.description.trim();
  if (draft.dbId) config.db = { id: draft.dbId };
  const steps = draft.steps.filter((step) => step.ref);
  if (steps.length > 0) {
    config.steps = steps.map((step, index) => ({
      type: "Step",
      name: step.name.trim() || `Step ${index + 1}`,
      step_id: step.key || `step-${index + 1}`,
      ...(step.kind === "function" ? { executor_ref: step.ref } : { agent_id: step.ref }),
    }));
  }
  return { ok: true, config };
}
