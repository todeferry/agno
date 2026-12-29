import type { AgentOsClient } from "../agentos";
import { StudioCatalog, type StudioSample } from "./StudioCatalog";

const SAMPLES: StudioSample[] = [
  { name: "Growth Team", description: "Marketing and growth initiatives", version: "2" },
  { name: "Product Team", description: "Product development and features", version: "4" },
  { name: "Engineering Team", description: "Backend and infrastructure development", version: "1" },
  { name: "Design Team", description: "UI/UX design and branding", version: "Draft", draft: true },
  { name: "Data Science Team", description: "Analytics and machine learning", version: "3" },
  { name: "Customer Success Team", description: "Client support and onboarding", version: "1" },
  { name: "Sales Team", description: "Revenue and business development", version: "Draft", draft: true },
  { name: "Operations Team", description: "Process optimization and efficiency", version: "2" },
  { name: "Content Team", description: "Content creation and strategy", version: "5" },
  { name: "Security Team", description: "Security audits and compliance", version: "1" },
  { name: "DevOps Team", description: "Infrastructure and deployment automation", version: "3" },
  { name: "Research Team", description: "Innovation and R&D initiatives", version: "Draft", draft: true },
];

export function TeamsPage({ client }: { client: AgentOsClient }) {
  return (
    <StudioCatalog
      client={client}
      kind="team"
      label="Teams"
      createLabel="New Team"
      emptyCopy="Get started by creating a new team."
      unpublished="this team is not published yet"
      docs="https://docs.agno.com/agent-os/studio/teams"
      samples={SAMPLES}
    />
  );
}
