import { isRecord } from "./records";
import {
  agentIdFromName,
  buildAgentConfig,
  draftFromConfig,
  emptyDraft,
  type AgentDraft,
  type RegistryItem,
} from "./studioAgents";

export type TeamMode = "" | "coordinate" | "route" | "broadcast" | "tasks";

export type TeamDraft = AgentDraft & {
  members: string[];
  mode: TeamMode;
  respondDirectly: boolean;
  delegateAll: boolean;
};

export type MemberOption = {
  value: string;
  name: string;
};

export function emptyTeamDraft(dbId = ""): TeamDraft {
  return { ...emptyDraft(dbId), members: [], mode: "", respondDirectly: false, delegateAll: false };
}

export function teamIdFromName(name: string): string {
  return agentIdFromName(name, "team");
}

export function draftFromTeamConfig(config: Record<string, unknown>, dbFallback = ""): TeamDraft {
  const draft = emptyTeamDraft(dbFallback);
  Object.assign(draft, draftFromConfig(config, dbFallback));
  draft.members = [];
  if (Array.isArray(config.members)) {
    for (const member of config.members) {
      if (!isRecord(member)) continue;
      if (member.type === "team" && typeof member.team_id === "string") draft.members.push(`team:${member.team_id}`);
      else if (typeof member.agent_id === "string") draft.members.push(`agent:${member.agent_id}`);
    }
  }
  draft.mode = config.mode === "coordinate" || config.mode === "route" || config.mode === "broadcast" || config.mode === "tasks" ? config.mode : "";
  draft.respondDirectly = config.respond_directly === true;
  draft.delegateAll = config.delegate_to_all_members === true;
  return draft;
}

export function buildTeamConfig(
  draft: TeamDraft,
  registry: RegistryItem[],
  componentId: string,
): { ok: true; config: Record<string, unknown> } | { ok: false; error: string } {
  const built = buildAgentConfig(draft, registry, componentId);
  if (!built.ok) return built;
  const config = built.config;
  delete config.members;
  delete config.mode;
  delete config.respond_directly;
  delete config.delegate_to_all_members;
  const members: Record<string, string>[] = [];
  for (const value of draft.members) {
    const splitAt = value.indexOf(":");
    if (splitAt <= 0) continue;
    const type = value.slice(0, splitAt);
    const id = value.slice(splitAt + 1);
    if (!id || id === componentId) continue;
    members.push(type === "team" ? { type: "team", team_id: id } : { type: "agent", agent_id: id });
  }
  if (members.length > 0) config.members = members;
  if (draft.mode) config.mode = draft.mode;
  if (draft.respondDirectly) config.respond_directly = true;
  if (draft.delegateAll) config.delegate_to_all_members = true;
  return { ok: true, config };
}

export function memberOptions(agents: unknown, teams: unknown, selfId = ""): MemberOption[] {
  const options: MemberOption[] = [];
  const seen = new Set<string>();
  const add = (value: string, name: string) => {
    if (!value || value.endsWith(`:${selfId}`) || seen.has(value)) return;
    seen.add(value);
    options.push({ value, name });
  };
  const rows = (body: unknown): Record<string, unknown>[] => {
    if (Array.isArray(body)) return body.filter(isRecord);
    if (isRecord(body) && Array.isArray(body.data)) return body.data.filter(isRecord);
    return [];
  };
  for (const row of rows(agents)) {
    const id = typeof row.id === "string" ? row.id : typeof row.component_id === "string" ? row.component_id : "";
    const name = typeof row.name === "string" && row.name.trim() ? row.name : id;
    if (id) add(`agent:${id}`, name);
  }
  for (const row of rows(teams)) {
    const id = typeof row.component_id === "string" ? row.component_id : typeof row.id === "string" ? row.id : "";
    if (!id || row.deleted_at != null) continue;
    const name = typeof row.name === "string" && row.name.trim() ? row.name : id;
    add(`team:${id}`, name);
  }
  return options;
}
