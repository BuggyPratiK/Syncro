/** The files search engines ask for: sitemap.xml and robots.txt. Written by prerender.mjs. */

import { siteAddress } from "./fill-page.mjs";

/**
 * Lists the pages for search engines. A page's date is given only where it is
 * known: search engines stop trusting dates that turn out to be wrong.
 *
 * @param {{ path: string, updated?: string, hidden?: boolean }[]} pages
 * @param {string} host
 */
export function sitemap(pages, host) {
  const site = siteAddress(host);
  const entries = pages
    .filter((page) => !page.hidden)
    .map(({ path, updated }) => `  <url><loc>${site}${path}</loc>${updated ? `<lastmod>${updated}</lastmod>` : ""}</url>`);
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`,
    ...entries,
    `</urlset>`,
    "",
  ].join("\n");
}

/**
 * Allows everything. The app's pages are not blocked here on purpose: a search
 * engine has to read a page to see its "noindex".
 *
 * @param {string} [host]
 */
export function robots(host) {
  const rules = "User-agent: *\nAllow: /\n";
  return host ? `${rules}\nSitemap: ${siteAddress(host)}/sitemap.xml\n` : rules;
}
