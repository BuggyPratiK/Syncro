import { existsSync, readFileSync } from "node:fs";
import { release } from "node:os";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Connect, Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { fillDocs } from "./scripts/fill-page.mjs";
import type { RenderedPage } from "./src/docs/prerender";

// The API contract lives in the backend tree and is the only backend code the
// web app may import (enforced by the lint configuration).
const contractsDir = fileURLToPath(new URL("../src/contracts", import.meta.url));

// Under WSL, files on a Windows drive (/mnt/<drive>) do not raise Linux file
// events when they are edited from Windows, so the dev server would keep
// serving stale modules. Poll for changes only in that setup.
const wslWindowsDrive =
  process.platform === "linux" && /microsoft/i.test(release()) && process.cwd().startsWith("/mnt/");

const webDir = fileURLToPath(new URL(".", import.meta.url));

/**
 * `/` is the landing page (index.html), the addresses of the docs are pages of
 * their own, and every other address is the dashboard app (app.html), as the
 * build output and the rewrite in vercel.json do in production. Requests for
 * files and Vite's own modules pass through.
 */
function sitePages(): Plugin {
  const docsAddress = (url: string) => {
    const path = url.split("?")[0].replace(/\/$/, "");
    return path === "/docs" || path.startsWith("/docs/") ? path : null;
  };
  const app: Connect.NextHandleFunction = (req, _res, next) => {
    const path = (req.url ?? "/").split("?")[0];
    const wantsPage = req.headers.accept?.includes("text/html") ?? false;
    if (wantsPage && path !== "/" && !path.startsWith("/@") && !/\.\w+$/.test(path)) req.url = "/app.html";
    next();
  };
  return {
    name: "syncro:site-pages",
    configureServer(server) {
      // Rendered on each request, drafts included, so an edited page shows after a reload.
      server.middlewares.use(async (req, res, next) => {
        const path = docsAddress(req.url ?? "/");
        if (path === null) return next();
        try {
          const docs = (await server.ssrLoadModule("/src/docs/prerender.tsx")) as typeof import("./src/docs/prerender");
          const page: RenderedPage | undefined = docs.renderDocs({ drafts: true }).find((p) => p.path === path);
          if (!page) return next();
          const template = readFileSync(`${webDir}docs.html`, "utf8");
          res.setHeader("Content-Type", "text/html");
          res.end(await server.transformIndexHtml(path, fillDocs(template, page)));
        } catch (error) {
          next(error);
        }
      });
      server.middlewares.use(app);
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, _res, next) => {
        const path = docsAddress(req.url ?? "/");
        if (path !== null && existsSync(`${webDir}dist${path}/index.html`)) req.url = `${path}/index.html`;
        next();
      });
      server.middlewares.use(app);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), sitePages()],
  resolve: {
    alias: { "@contracts": contractsDir },
    // The contract schemas import `zod`. Resolve it from web/node_modules so the
    // web build does not depend on the backend's installed packages (CI installs
    // only web/ for the web job).
    dedupe: ["zod"],
  },
  server: {
    // The local dashboard API allows exactly this origin (CORS).
    port: 5173,
    strictPort: true,
    fs: { allow: [".", contractsDir] },
    ...(wslWindowsDrive ? { watch: { usePolling: true, interval: 300 } } : {}),
  },
  build: {
    target: "es2022",
    sourcemap: false,
    rolldownOptions: {
      input: ["index.html", "app.html", "docs.html"],
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    restoreMocks: true,
    // Keep local runs light; matches the root suite's default.
    maxWorkers: 2,
  },
});
