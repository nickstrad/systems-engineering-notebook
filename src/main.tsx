import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { WorkspaceProvider } from "./workspace/api";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("App root is missing");

createRoot(root).render(
  <StrictMode>
    <WorkspaceProvider><App /></WorkspaceProvider>
  </StrictMode>,
);
