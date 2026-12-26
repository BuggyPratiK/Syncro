/**
 * Second half of the production build: renders the landing page to HTML and
 * writes it into dist/index.html, and each docs page into a folder of its own
 * (dist/docs/<name>/index.html, served as /docs/<name>), so their text exists
 * without JavaScript.
 *
 * The build fails if a finished page contains inline code. The Content
 * Security Policy would block it, and only in production.
 *
 * Search engines and link previews need the site's full address. Vercel names
 * the production domain in VERCEL_PROJECT_PRODUCTION_URL, so the page follows a
 * change of domain by itself. A production build there fails without it;
 * elsewhere the tags that need an address are left out.
 *
 * Usage: node scripts/prerender.mjs (after `vite build`)
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { fillDocs, fillPage, missingFiles } from "./fill-page.mjs";

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
if (process.env.VERCEL_ENV === "production" && !host) {
  throw new Error("VERCEL_PROJECT_PRODUCTION_URL is not set: turn on system environment variables in the Vercel project");
}
// Before React loads, so the production version renders the page.
process.env.NODE_ENV = "production";
const { build } = await import("vite");
const web = join(import.meta.dirname, "..");
const dist = join(web, "dist");
const out = join(web, "node_modules", ".prerender");
await build({
  root: web,
  logLevel: "warn",
  build: {
    ssr: "src/prerender.ts",
    outDir: out,
    emptyOutDir: true,
    copyPublicDir: false,
    rolldownOptions: { output: { entryFileNames: "[name].mjs" } },
  },
});
const { renderDocs, renderHome } = await import(pathToFileURL(join(out, "prerender.mjs")).href);
const write = (file, html) => {
  const missing = missingFiles(html, (path) => existsSync(join(dist, path)));
  if (missing.length > 0) throw new Error(`${file} names files the build does not have: ${missing.join(", ")}`);
  mkdirSync(dirname(join(dist, file)), { recursive: true });
  writeFileSync(join(dist, file), html);
};

write("index.html", fillPage(readFileSync(join(dist, "index.html"), "utf8"), renderHome(), host));

const docs = renderDocs({ drafts: false });
const template = readFileSync(join(dist, "docs.html"), "utf8");
for (const page of docs) write(join(page.path, "index.html"), fillDocs(template, page, host));
// Only a template: left in place, it would be served as an empty page.
rmSync(join(dist, "docs.html"));

rmSync(out, { recursive: true, force: true });
console.log(`Landing page and ${docs.length} docs page(s) rendered into dist`);
