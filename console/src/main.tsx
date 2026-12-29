import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { createClient } from "./agentos";
import { ConsoleShell } from "./ConsoleShell";
import "./styles.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("Missing page root");
}

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <ConsoleShell client={createClient()} />
    </BrowserRouter>
  </StrictMode>,
);
