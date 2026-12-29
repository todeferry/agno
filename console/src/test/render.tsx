import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { AgentOsClient } from "../agentos";
import { ConsoleShell } from "../ConsoleShell";

export function renderConsole(client: AgentOsClient, path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ConsoleShell client={client} />
    </MemoryRouter>,
  );
}
