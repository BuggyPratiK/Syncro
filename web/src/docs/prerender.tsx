/** Build-time entry of the docs: every page as HTML, for ../site/prerender.tsx. */

import { renderToStaticMarkup } from "react-dom/server";
import { DocsLayout } from "./DocsLayout";
import { readSite } from "./pages";

const files = Object.fromEntries(
  Object.entries(
    import.meta.glob<string>("../../docs/*.md", { query: "?raw", import: "default", eager: true }),
  ).map(([path, text]) => [path.slice(path.lastIndexOf("/") + 1, -".md".length), text]),
);

export interface RenderedPage {
  path: string;
  title: string;
  description: string;
  /** Date of the last change to the text, as YYYY-MM-DD. */
  updated: string;
  html: string;
}

export function renderDocs(options: { drafts: boolean }): RenderedPage[] {
  const site = readSite(files, options);
  return site.pages.map((page) => ({
    path: page.path,
    title: page.title,
    description: page.description,
    updated: page.updated,
    html: renderToStaticMarkup(<DocsLayout site={site} page={page} />),
  }));
}
