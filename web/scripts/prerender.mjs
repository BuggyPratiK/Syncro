/**
 * Second half of the production build: renders the landing page to HTML and
 * writes it into dist/index.html, so its text exists without JavaScript.
 *
 * The build fails if the finished page contains inline code. The Content
 * Security Policy would block it, and only in production.
 *
 * Search engines and link previews need the site's full address. Vercel names
 * the production domain in VERCEL_PROJECT_PRODUCTION_URL, so the page follows a
 * change of domain by itself. A production build there fails without it;
 * elsewhere the tags that need an address are left out.
 *
 * Usage: node scripts/prerender.mjs (after `vite build`)
 */

import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const SLOT = "<!--home-->";
const ADDRESS_SLOT = "<!--address-->";
/** public/share.jpg, in pixels. */
const SHARE = { file: "share.jpg", width: 1200, height: 630, alt: "Syncro: a lit stone mark on a dark lake under the moon." };

/** What the Content Security Policy would block in a served page; empty when there is nothing. */
export function findInlineCode(html) {
  const found = [];
  if (/<[a-z][^>]*\sstyle\s*=/i.test(html)) found.push("style attribute");
  if (/<style[\s>]/i.test(html)) found.push("<style> element");
  if (/<script(?![^>]*\ssrc\s*=)[^>]*>/i.test(html)) found.push("inline <script>");
  if (/<[a-z][^>]*\son[a-z]+\s*=/i.test(html)) found.push("event handler attribute");
  return found;
}

/** The head tags that need the site's full address, for a host name such as "syncro.example.com". */
export function addressTags(host) {
  if (!host) return "";
  // It ends up in the page's HTML, so anything but a plain host name is refused.
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host)) throw new Error("the site address is not a host name");
  const site = `https://${host.toLowerCase()}/`;
  return [
    `<link rel="canonical" href="${site}" />`,
    `<meta property="og:url" content="${site}" />`,
    `<meta property="og:image" content="${site}${SHARE.file}" />`,
    `<meta property="og:image:width" content="${SHARE.width}" />`,
    `<meta property="og:image:height" content="${SHARE.height}" />`,
    `<meta property="og:image:alt" content="${SHARE.alt}" />`,
  ].join("\n    ");
}

/** Puts the rendered page into the built HTML file's marked place, and the address into its head. */
export function fillPage(template, page, host) {
  if (template.split(SLOT).length !== 2) throw new Error(`index.html must contain ${SLOT} exactly once`);
  if (!page.includes("<h1")) throw new Error("the rendered landing page has no heading");
  // A function, so that "$" in the page is not read as a replacement pattern.
  const html = template.replace(ADDRESS_SLOT, () => addressTags(host)).replace(SLOT, () => page);
  const inline = findInlineCode(html);
  if (inline.length > 0) throw new Error(`the landing page contains code its security policy blocks: ${inline.join(", ")}`);
  return html;
}

/** Files the page names that `exists` does not know. The page is rendered by a second build, which could name them differently. */
export function missingFiles(html, exists) {
  const named = [...html.matchAll(/\s(?:src|srcset)="(\/[^"]+)"/gi)].map((m) => m[1]);
  return [...new Set(named)].filter((path) => !exists(path));
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (process.env.VERCEL_ENV === "production" && !host) {
    throw new Error("VERCEL_PROJECT_PRODUCTION_URL is not set: turn on system environment variables in the Vercel project");
  }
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
  const html = fillPage(readFileSync(file, "utf8"), render(), host);
  const missing = missingFiles(html, (path) => existsSync(join(web, "dist", path)));
  if (missing.length > 0) throw new Error(`the landing page names files the build does not have: ${missing.join(", ")}`);
  writeFileSync(file, html);
  rmSync(out, { recursive: true, force: true });
  console.log("Landing page rendered into dist/index.html");
}
