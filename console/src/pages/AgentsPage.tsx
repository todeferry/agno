import type { AgentOsClient } from "../agentos";
import { StudioCatalog, type StudioSample } from "./StudioCatalog";

const SAMPLES: StudioSample[] = [
  { name: "Research Agent", description: "Finds and summarizes information", version: "3" },
  { name: "Writer Agent", description: "Drafts clear and concise content", version: "1" },
  { name: "Analyst Agent", description: "Analyzes data and produces insights", version: "Draft", draft: true },
  { name: "Code Agent", description: "Generates and reviews code", version: "5" },
  { name: "Support Agent", description: "Handles customer queries", version: "2" },
  { name: "Data Agent", description: "Processes and transforms data", version: "Draft", draft: true },
  { name: "Planning Agent", description: "Creates project plans and timelines", version: "1" },
  { name: "Review Agent", description: "Reviews and provides feedback", version: "4" },
  { name: "Search Agent", description: "Searches across knowledge bases", version: "2" },
  { name: "Summary Agent", description: "Summarizes long documents", version: "1" },
  { name: "Translation Agent", description: "Translates text between languages", version: "3" },
  { name: "QA Agent", description: "Tests and validates outputs", version: "Draft", draft: true },
];

export function AgentsPage({ client }: { client: AgentOsClient }) {
  return (
    <StudioCatalog
      client={client}
      kind="agent"
      label="Agents"
      createLabel="New Agent"
      emptyCopy="Get started by creating a new agent."
      unpublished="this agent is not published yet"
      docs="https://docs.agno.com/agent-os/studio/agents"
      samples={SAMPLES}
    />
  );
}
