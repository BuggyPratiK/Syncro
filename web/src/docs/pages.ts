/**
 * Reads the docs pages (Markdown files in web/docs) and checks them. Mistakes
 * a reader would run into, such as a link to a page or heading that does not
 * exist, stop the build.
 *
 * A file starts with its details, then the text. Headings start at "##",
 * because the title is the page's only first-level heading:
 *
 *   ---
 *   title: Get a Discord webhook URL
 *   description: One sentence, shown under the title and in search results.
 *   updated: 2026-12-25
 *   draft: true
 *   ---
 *
 * A draft is shown by the development server only. The production build leaves
 * it out, and turns links to it into plain text.
 */

import { marked, type Token, type Tokens } from "marked";
import { LINKS } from "../links";
import { PATHS } from "../paths";
import { MENU } from "./menu";

export interface Heading {
  id: string;
  depth: 2 | 3;
  text: string;
}

export interface DocsPage {
  /** File name without ".md". */
  name: string;
  path: string;
  title: string;
  description: string;
  /** Date of the last change to the text, as YYYY-MM-DD. */
  updated: string;
  draft: boolean;
  tokens: Token[];
  headings: Heading[];
}

export interface DocsSite {
  menu: { title: string; pages: DocsPage[] }[];
  /** Every page of the menu, in reading order. */
  pages: DocsPage[];
  /** Where a link leads, or null when it should be plain text. Throws for a link that leads nowhere. */
  resolve: (href: string, from: DocsPage) => string | null;
}

/** Files in web/public that a page may offer. Their links save the file instead of opening it. */
export const DOWNLOADS: readonly string[] = ["/syncro-logo.png"];

/**
 * Pictures in web/public/docs-images with their size in pixels, so that the
 * page keeps their place free while they load.
 */
export const PICTURES: Readonly<Record<string, { width: number; height: number }>> = {
  "discord-server-menu.webp": { width: 446, height: 421 },
  "discord-integrations.webp": { width: 1232, height: 964 },
  "discord-webhook.webp": { width: 876, height: 518 },
  "github-installed-apps.webp": { width: 982, height: 305 },
  "github-repository-access.webp": { width: 1040, height: 520 },
};
/** How a page names a picture: as a path between the files, so that it also shows on GitHub. */
const PICTURE_FOLDER = "../public/docs-images/";

export function findPicture(href: string): { src: string; width: number; height: number } {
  const name = href.startsWith(PICTURE_FOLDER) ? href.slice(PICTURE_FOLDER.length) : "";
  if (!Object.hasOwn(PICTURES, name)) throw new Error(`the docs have no picture ${href}`);
  return { src: `/docs-images/${name}`, ...PICTURES[name] };
}

/** The text of inline Markdown, without its formatting. */
export function plainText(tokens: Token[]): string {
  return tokens
    .map((token) => ("tokens" in token && token.tokens ? plainText(token.tokens) : "text" in token ? token.text : ""))
    .join("");
}

/** The part after "#" that leads to a heading. */
export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const DETAILS = /^---\n([\s\S]+?)\n---\n/;
/**
 * A webhook URL with its secret part. The bundle check cannot find one here,
 * because long addresses are written into the page with line-break hints.
 */
const WEBHOOK_SECRET = /api\/webhooks\/\d+\/\S/;

export function readPage(name: string, file: string): DocsPage {
  const source = file.replaceAll("\r\n", "\n");
  const fail = (reason: string) => new Error(`docs/${name}.md: ${reason}`);
  const details = source.match(DETAILS);
  if (!details) throw fail("the first lines must hold the title, description and date");
  if (WEBHOOK_SECRET.test(source)) throw fail("contains a full Discord webhook URL");

  const values = new Map(
    details[1].split("\n").map((line) => {
      const colon = line.indexOf(":");
      return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()] as const;
    }),
  );
  const value = (key: string) => {
    const found = values.get(key);
    if (!found) throw fail(`has no ${key}`);
    return found;
  };
  const updated = value("updated");
  if (Number.isNaN(Date.parse(updated)) || !/^\d{4}-\d\d-\d\d$/.test(updated)) throw fail("the date must be YYYY-MM-DD");

  const tokens = marked.lexer(source.slice(details[0].length), { gfm: true });
  const headings: Heading[] = [];
  for (const token of tokens) {
    if (token.type !== "heading") continue;
    const { depth, tokens: inline } = token as Tokens.Heading;
    if (depth !== 2 && depth !== 3) throw fail("headings must be ## or ###");
    const text = plainText(inline);
    const id = headingId(text);
    if (headings.some((heading) => heading.id === id)) throw fail(`has two headings that lead to #${id}`);
    headings.push({ id, depth, text });
  }
  return {
    name,
    path: name === "index" ? "/docs" : `/docs/${name}`,
    title: value("title"),
    description: value("description"),
    updated,
    draft: values.get("draft") === "true",
    tokens,
    headings,
  };
}

/** Puts the pages into the menu's order. `files` holds each page's text by its name. */
export function readSite(files: Record<string, string>, { drafts }: { drafts: boolean }): DocsSite {
  const all = new Map(Object.entries(files).map(([name, file]) => [name, readPage(name, file)]));
  const listed = MENU.flatMap((group) => group.pages);
  for (const name of all.keys()) if (!listed.includes(name)) throw new Error(`docs/${name}.md is not in the docs menu`);
  for (const name of listed) if (!all.has(name)) throw new Error(`the docs menu names ${name}, which has no file`);

  const shown = (page: DocsPage) => drafts || !page.draft;
  const menu = MENU.map(({ title, pages }) => ({ title, pages: pages.map((name) => all.get(name)!).filter(shown) })).filter(
    (group) => group.pages.length > 0,
  );

  function resolve(href: string, from: DocsPage): string | null {
    const wrong = (reason: string) => new Error(`docs/${from.name}.md links to ${href}, ${reason}`);
    if (href.startsWith("https://") || href === LINKS.contact || DOWNLOADS.includes(href)) return href;
    if (href.startsWith("/")) {
      if (!(Object.values(PATHS) as string[]).includes(href)) throw wrong("which is not an address of the app");
      return href;
    }
    // Links between pages name the file, so that they also work on GitHub.
    const parts = href.match(/^(?:([a-z-]+)\.md)?(?:#([a-z0-9-]+))?$/);
    if (!parts || href === "") throw wrong("which is not a page, an app address or an https address");
    const [, name, id] = parts;
    const page = name ? all.get(name) : from;
    if (!page) throw wrong("which does not exist");
    if (id && !page.headings.some((heading) => heading.id === id)) throw wrong("but that page has no such heading");
    if (!shown(page)) return null;
    return `${page === from ? "" : page.path}${id ? `#${id}` : ""}` || page.path;
  }

  return { menu, pages: menu.flatMap((group) => group.pages), resolve };
}
