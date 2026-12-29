import type { AgentOsClient } from "./agentos";
import { CATALOG, routeMounted, type SectionSpec } from "./catalog";
import { isEngineer, isRecord, targetsFrom, type Target } from "./records";

export type Discovery = {
  osName: string;
  osDatabase: string;
  sections: SectionSpec[];
  agents: Target[];
  teams: Target[];
  engineers: Target[];
  workflows: Target[];
  workflowMode: boolean;
  mcpUrl: string | null;
};

export function openApiPaths(body: unknown): string[] {
  if (!isRecord(body) || !isRecord(body.paths)) {
    return [];
  }
  return Object.keys(body.paths);
}

function withManifest(targets: Target[], manifest: unknown): Target[] {
  if (!isRecord(manifest)) return targets;
  return targets.map((target) => {
    if (target.description) return target;
    const entry = manifest[target.id];
    if (!isRecord(entry) || typeof entry.description !== "string" || !entry.description.trim()) return target;
    return { ...target, description: entry.description.trim() };
  });
}

function declared(config: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(config, key) && config[key] != null;
}

function sectionVisible(section: SectionSpec, config: Record<string, unknown>, paths: string[], mcpOn: boolean): boolean {
  if (section.id === "mcp") {
    return mcpOn;
  }
  const configOn = section.configKey
    ? declared(config, section.configKey)
    : section.configAny
      ? section.configAny.some((key) => declared(config, key))
      : false;
  const routeOn = section.routePrefix
    ? routeMounted(paths, section.routePrefix)
    : section.routeAny
      ? section.routeAny.some((prefix) => routeMounted(paths, prefix))
      : false;
  return configOn || routeOn;
}

export function knownTarget(targets: Target[], kind: Target["kind"], id: string): boolean {
  return targets.some((target) => target.kind === kind && target.id === id);
}

export async function discover(client: AgentOsClient): Promise<Discovery> {
  const [configBody, openApiBody, infoBody] = await Promise.all([
    client.get("/config"),
    client.get("/openapi.json"),
    client.get("/info"),
  ]);
  const config = isRecord(configBody) ? configBody : {};
  const paths = openApiPaths(openApiBody);
  const info = isRecord(infoBody) ? infoBody : {};
  const mcpOn = isRecord(info.mcp) && info.mcp.enabled === true;
  const mcpUrl = mcpOn ? `${client.base}/mcp` : null;

  const agents = withManifest(targetsFrom(config.agents, "agent"), config.manifest);
  const teams = withManifest(targetsFrom(config.teams, "team"), config.manifest);

  const engineerRoute = routeMounted(paths, "/engineers");
  let engineers: Target[] = [];
  if (engineerRoute) {
    engineers = targetsFrom(await client.get("/engineers"), "agent");
  } else {
    engineers = agents.filter(isEngineer);
  }
  const engineerIds = new Set(engineers.map((engineer) => engineer.id));
  const plainAgents =
    engineerRoute && engineers.length === 0 ? agents : agents.filter((agent) => !engineerIds.has(agent.id));

  let workflows: Target[] = [];
  if (routeMounted(paths, "/workflows")) {
    workflows = withManifest(targetsFrom(await client.get("/workflows"), "workflow"), config.manifest);
  } else if (Array.isArray(config.workflows) && config.workflows.length > 0) {
    workflows = withManifest(targetsFrom(config.workflows, "workflow"), config.manifest);
  }

  const name = typeof config.name === "string" && config.name.trim() ? config.name : "";
  const osId = typeof config.os_id === "string" && config.os_id.trim() ? config.os_id : "";
  const database = isRecord(config.os_database)
    ? typeof config.os_database.name === "string"
      ? config.os_database.name
      : ""
    : typeof config.os_database === "string"
      ? config.os_database
      : "";

  return {
    osName: name || osId || "AgentOS",
    osDatabase: database,
    sections: CATALOG.filter((section) => sectionVisible(section, config, paths, mcpOn)),
    agents: plainAgents,
    teams,
    engineers,
    workflows,
    workflowMode: workflows.length > 0,
    mcpUrl,
  };
}
