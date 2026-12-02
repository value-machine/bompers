import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { installDebugBatch } from "@/shared/utils/debugBatch";
import "./index.css";

installDebugBatch();

const root = document.getElementById("root")!;
// Dev-only trailer capture (`?director=trailer`): its own page, loaded only with the flag.
if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("director")) {
  void import("@/features/director/api/directorApi").then(({ startDirector }) =>
    startDirector(root)
  );
} else {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
