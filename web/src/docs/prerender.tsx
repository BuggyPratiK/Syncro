/** Build-time entry of the docs: every page as HTML, for scripts/prerender.mjs and the development server. */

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
  html: string;
}

export function renderDocs(options: { drafts: boolean }): RenderedPage[] {
  const site = readSite(files, options);
  return site.pages.map((page) => ({
    path: page.path,
    title: page.title,
    description: page.description,
    html: renderToStaticMarkup(<DocsLayout site={site} page={page} />),
  }));
}
