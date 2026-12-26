import { existsSync, readFileSync } from "node:fs";
import { release } from "node:os";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Connect, Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { fillStatic } from "./scripts/fill-page.mjs";
import { APP_PATHS } from "./src/paths.ts";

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
 * Answers addresses as the build output and vercel.json do in production: `/`
 * is the landing page (index.html), static pages are pages of their own, the
 * app's addresses get app.html and everything else is "not found". Requests for
 * files and Vite's own modules pass through.
 */
function sitePages(): Plugin {
  /** The address, if a browser is opening a page other than `/`. */
  const pageAddress = (req: Connect.IncomingMessage) => {
    const path = (req.url ?? "/").split("?")[0];
    const wantsPage = req.headers.accept?.includes("text/html") ?? false;
    return wantsPage && path !== "/" && !path.startsWith("/@") && !/\.\w+$/.test(path) ? path.replace(/\/$/, "") : null;
  };
  return {
    name: "syncro:site-pages",
    configureServer(server) {
      // Rendered on each request, drafts included, so an edited page shows after a reload.
      server.middlewares.use(async (req, res, next) => {
        const path = pageAddress(req);
        if (path === null) return next();
        if (APP_PATHS.includes(path)) {
          req.url = "/app.html";
          return next();
        }
        try {
          const site = (await server.ssrLoadModule("/src/site/prerender.tsx")) as typeof import("./src/site/prerender");
          const found = site.renderSite({ drafts: true }).find((page) => page.path === path);
          const template = readFileSync(`${webDir}page.html`, "utf8");
          res.statusCode = found ? 200 : 404;
          res.setHeader("Content-Type", "text/html");
          res.end(await server.transformIndexHtml(path, fillStatic(template, found ?? site.renderNotFound())));
        } catch (error) {
          next(error);
        }
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = pageAddress(req);
        if (path === null) return next();
        if (APP_PATHS.includes(path)) req.url = "/app.html";
        else if (existsSync(`${webDir}dist${path}/index.html`)) req.url = `${path}/index.html`;
        else {
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/html");
          return res.end(readFileSync(`${webDir}dist/404.html`));
        }
        next();
      });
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
      input: ["index.html", "app.html", "page.html"],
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
