/**
 * Second half of the production build: renders the landing page to HTML and
 * writes it into dist/index.html, and each static page (docs, privacy, terms)
 * into a folder of its own (dist/docs/<name>/index.html, served as
 * /docs/<name>), so their text exists without JavaScript. Vercel answers every
 * unknown address with dist/404.html and the status 404. It also writes
 * robots.txt and sitemap.xml, so that a new page is listed by itself.
 *
 * The build fails if a finished page contains inline code. The Content
 * Security Policy would block it, and only in production.
 *
 * Search engines and link previews need the site's full address. Vercel names
 * the production domain in VERCEL_PROJECT_PRODUCTION_URL, so the page follows a
 * change of domain by itself. A production build there fails without it;
 * elsewhere the tags that need an address, and the sitemap, are left out.
 *
 * Usage: node scripts/prerender.mjs (after `vite build`)
 */

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { fillPage, fillStatic, missingFiles } from "./fill-page.mjs";
import { robots, sitemap } from "./search-files.mjs";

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
const { renderHome, renderNotFound, renderSite } = await import(pathToFileURL(join(out, "prerender.mjs")).href);
const write = (file, html) => {
  const missing = missingFiles(html, (path) => existsSync(join(dist, path)));
  if (missing.length > 0) throw new Error(`${file} names files the build does not have: ${missing.join(", ")}`);
  mkdirSync(dirname(join(dist, file)), { recursive: true });
  writeFileSync(join(dist, file), html);
};

write("index.html", fillPage(readFileSync(join(dist, "index.html"), "utf8"), renderHome(), host));

const site = renderSite({ drafts: false });
const template = readFileSync(join(dist, "page.html"), "utf8");
for (const page of site) write(join(page.path, "index.html"), fillStatic(template, page, host));
write("404.html", fillStatic(template, renderNotFound(), host));
writeFileSync(join(dist, "robots.txt"), robots(host));
if (host) writeFileSync(join(dist, "sitemap.xml"), sitemap([{ path: "/" }, ...site], host));
// Only a template: left in place, it would be served as an empty page.
rmSync(join(dist, "page.html"));

rmSync(out, { recursive: true, force: true });
console.log(`Landing page and ${site.length} static page(s) rendered into dist`);
