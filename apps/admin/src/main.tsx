import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { applyInvariantTokens } from "./lib/tokens";
import "./styles/tokens.css";
import "./styles/app.css";

/**
 * Boot order matters twice: the invariant token variables are published before the
 * first render (see lib/tokens.ts for why), and the tree mounts after the stylesheet
 * so the first frame is already themed and directed.
 */
applyInvariantTokens();

const container = document.getElementById("root");
if (container === null) throw new Error("root_element_missing");

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
