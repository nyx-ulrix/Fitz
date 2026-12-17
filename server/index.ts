import { existsSync } from "node:fs";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { API_PORT } from "./lib/env.js";
import { createApp } from "./app.js";

const app = createApp();

// Production (Deployer): serve the built SPA from dist/ next to the API.
// In dev, Vite serves the frontend and proxies /api here instead.
if (existsSync("dist/index.html")) {
  app.use("*", serveStatic({ root: "./dist" }));
  const spa = serveStatic({ path: "./dist/index.html" });
  app.get("*", (c, next) =>
    c.req.path.startsWith("/api/") ? next() : spa(c, next),
  );
}

serve({ fetch: app.fetch, port: API_PORT }, (info) => {
  console.log(`Fitz server listening on http://localhost:${info.port}`);
});
