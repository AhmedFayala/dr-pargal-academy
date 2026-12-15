import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles/tokens.css";
import "./styles/app.css";

/**
 * The token stylesheet loads before the tree mounts, so the first frame is already
 * themed and directed. Every theme-invariant variable is a real custom property in
 * `styles/tokens.css`; there is no runtime token publishing.
 */
const container = document.getElementById("root");
if (container === null) throw new Error("root_element_missing");

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
