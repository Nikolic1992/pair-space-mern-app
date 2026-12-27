import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { missingConfig } from "./lib/config";

/** Shown instead of a blank page when the build had no configuration. */
function MissingConfig() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">PairSpace isn't configured yet</h1>
      <p>These variables were missing when the frontend was built:</p>
      <ul className="list-inside list-disc font-mono text-sm">
        {missingConfig.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
      <p className="text-muted-foreground">
        Locally, set them in frontend/.env.local and restart Vite. On Netlify, add them under
        Environment variables and deploy again.
      </p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>{missingConfig.length > 0 ? <MissingConfig /> : <App />}</StrictMode>,
);
