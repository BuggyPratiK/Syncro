/**
 * Second half of the production build: renders the landing page to HTML and
 * writes it into dist/index.html, so its text exists without JavaScript.
 *
 * The build fails if the finished page contains inline code. The Content
 * Security Policy would block it, and only in production.
 *
 * Usage: node scripts/prerender.mjs (after `vite build`)
 */

import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SLOT = "<!--home-->";

/** What the Content Security Policy would block in a served page; empty when there is nothing. */
export function findInlineCode(html) {
  const found = [];
  if (/<[a-z][^>]*\sstyle\s*=/i.test(html)) found.push("style attribute");
  if (/<style[\s>]/i.test(html)) found.push("<style> element");
  if (/<script(?![^>]*\ssrc\s*=)[^>]*>/i.test(html)) found.push("inline <script>");
  if (/<[a-z][^>]*\son[a-z]+\s*=/i.test(html)) found.push("event handler attribute");
  return found;
}

/** Puts the rendered page into the built HTML file's marked place. */
export function fillPage(template, page) {
  if (template.split(SLOT).length !== 2) throw new Error(`index.html must contain ${SLOT} exactly once`);
  if (!page.includes("<h1")) throw new Error("the rendered landing page has no heading");
  // A function, so that "$" in the page is not read as a replacement pattern.
  const html = template.replace(SLOT, () => page);
  const inline = findInlineCode(html);
  if (inline.length > 0) throw new Error(`the landing page contains code its security policy blocks: ${inline.join(", ")}`);
  return html;
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  // Before React loads, so the production version renders the page.
  process.env.NODE_ENV = "production";
  const { build } = await import("vite");
  const web = join(import.meta.dirname, "..");
  const out = join(web, "node_modules", ".prerender");
  await build({
    root: web,
    logLevel: "warn",
    build: {
      ssr: "src/home/prerender.tsx",
      outDir: out,
      emptyOutDir: true,
      copyPublicDir: false,
      rolldownOptions: { output: { entryFileNames: "[name].mjs" } },
    },
  });
  const { render } = await import(pathToFileURL(join(out, "prerender.mjs")).href);
  const file = join(web, "dist", "index.html");
  writeFileSync(file, fillPage(readFileSync(file, "utf8"), render()));
  rmSync(out, { recursive: true, force: true });
  console.log("Landing page rendered into dist/index.html");
}
