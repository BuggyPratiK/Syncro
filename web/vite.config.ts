import { release } from "node:os";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Connect, Plugin } from "vite";
import { defineConfig } from "vitest/config";

// The API contract lives in the backend tree and is the only backend code the
// web app may import (enforced by the lint configuration).
const contractsDir = fileURLToPath(new URL("../src/contracts", import.meta.url));

// Under WSL, files on a Windows drive (/mnt/<drive>) do not raise Linux file
// events when they are edited from Windows, so the dev server would keep
// serving stale modules. Poll for changes only in that setup.
const wslWindowsDrive =
  process.platform === "linux" && /microsoft/i.test(release()) && process.cwd().startsWith("/mnt/");

/**
 * Two pages: `/` is the landing page (index.html) and every other address is
 * the dashboard app (app.html), as the rewrite in vercel.json does in
 * production. Requests for files and Vite's own modules pass through.
 */
function appPages(): Plugin {
  const serve: Connect.NextHandleFunction = (req, _res, next) => {
    const path = (req.url ?? "/").split("?")[0];
    const wantsPage = req.headers.accept?.includes("text/html") ?? false;
    if (wantsPage && path !== "/" && !path.startsWith("/@") && !/\.\w+$/.test(path)) req.url = "/app.html";
    next();
  };
  return {
    name: "syncro:app-pages",
    configureServer: (server) => void server.middlewares.use(serve),
    configurePreviewServer: (server) => void server.middlewares.use(serve),
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), appPages()],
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
      input: ["index.html", "app.html"],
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
