/**
 * Puts rendered pages into their built HTML files, for prerender.mjs and the
 * development server. It only holds functions: vite.config.ts imports it, and
 * the build script loads that configuration itself.
 */

const SLOT = "<!--home-->";
const ADDRESS_SLOT = "<!--address-->";
const PAGE_SLOT = "<!--page-->";
const ABOUT_SLOT = "<!--about-->";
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

/** The site's address, without a slash at the end, for a host name such as "syncro.example.com". */
export function siteAddress(host) {
  // It ends up in HTML and XML, so anything but a plain host name is refused.
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(host)) throw new Error("the site address is not a host name");
  return `https://${host.toLowerCase()}`;
}

/** The head tags that need the page's full address. */
export function addressTags(host, path = "/") {
  if (!host) return "";
  const site = siteAddress(host);
  return [
    `<link rel="canonical" href="${site}${path}" />`,
    `<meta property="og:url" content="${site}${path}" />`,
    `<meta property="og:image" content="${site}/${SHARE.file}" />`,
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

function escapeHtml(text) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

/**
 * Puts a rendered static page into the built template, with what search engines and link previews show about it.
 *
 * @param {string} template
 * @param {{ path: string, tab: string, title: string, description: string, html: string, hidden?: boolean }} page
 * @param {string} [host]
 */
export function fillStatic(template, { path, tab, title, description, html: page, hidden }, host) {
  for (const slot of [ABOUT_SLOT, PAGE_SLOT]) {
    if (template.split(slot).length !== 2) throw new Error(`page.html must contain ${slot} exactly once`);
  }
  const about = [
    ...(hidden ? [`<meta name="robots" content="noindex" />`] : []),
    `<title>${escapeHtml(tab)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta property="og:site_name" content="Syncro" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n    ");
  // Functions, so that "$" in the text is not read as a replacement pattern.
  const html = template
    .replace(ABOUT_SLOT, () => about)
    .replace(ADDRESS_SLOT, () => (hidden ? "" : addressTags(host, path)))
    .replace(PAGE_SLOT, () => page);
  const inline = findInlineCode(html);
  if (inline.length > 0) throw new Error(`${path} contains code its security policy blocks: ${inline.join(", ")}`);
  return html;
}

/** Files the page names that `exists` does not know. The page is rendered by a second build, which could name them differently. */
export function missingFiles(html, exists) {
  const named = [...html.matchAll(/\s(?:src|srcset)="(\/[^"]+)"/gi)].map((m) => m[1]);
  return [...new Set(named)].filter((path) => !exists(path));
}
