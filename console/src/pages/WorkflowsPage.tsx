import type { AgentOsClient } from "../agentos";
import { StudioCatalog, type StudioSample } from "./StudioCatalog";

const SAMPLES: StudioSample[] = [
  { name: "Content Workflow", description: "Automated content generation pipeline", version: "3" },
  { name: "Data Processing", description: "ETL and data transformation", version: "1" },
  { name: "Onboarding Flow", description: "Automated user onboarding process", version: "Draft", draft: true },
  { name: "Review Pipeline", description: "Multi-step code review automation", version: "2" },
  { name: "Report Generator", description: "Generates weekly analytics reports", version: "5" },
  { name: "Support Triage", description: "Routes and prioritizes support tickets", version: "1" },
  { name: "Deploy Pipeline", description: "Automated deployment workflow", version: "Draft", draft: true },
  { name: "Research Pipeline", description: "Multi-step research and summarization", version: "4" },
  { name: "Email Campaign", description: "Automated email generation and sending", version: "2" },
  { name: "Data Sync", description: "Syncs data across multiple sources", version: "1" },
  { name: "Testing Suite", description: "Automated testing and validation", version: "3" },
  { name: "Monitoring Flow", description: "System health monitoring pipeline", version: "Draft", draft: true },
];

export function WorkflowsPage({ client }: { client: AgentOsClient }) {
  return (
    <StudioCatalog
      client={client}
      kind="workflow"
      label="Workflows"
      createLabel="New Workflow"
      emptyCopy="Get started by creating a new workflow."
      unpublished="this workflow is not published yet"
      docs="https://docs.agno.com/agent-os/studio/workflows"
      samples={SAMPLES}
    />
  );
}
