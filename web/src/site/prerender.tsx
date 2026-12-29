/** Build-time entry of the static pages (web/page.html), for scripts/prerender.mjs and the development server. */

import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderDocs } from "../docs/prerender";
import { PATHS } from "../paths";
import { PrivacyPage, TermsPage } from "./LegalPages";
import { NotFoundPage } from "./NotFoundPage";

export interface StaticPage {
  path: string;
  /** Text of the browser tab and of search results. */
  tab: string;
  /** Title in link previews. */
  title: string;
  description: string;
  /** Date of the last change to the text, as YYYY-MM-DD, where the page records one. */
  updated?: string;
  html: string;
  /** Left out of search results, and without an address of its own. */
  hidden?: boolean;
}

function page(path: string, title: string, description: string, element: ReactElement): StaticPage {
  return { path, tab: `${title} · Syncro`, title, description, html: renderToStaticMarkup(element) };
}

export function renderNotFound(): StaticPage {
  return { ...page("/404", "Page not found", "This page doesn’t exist.", <NotFoundPage />), hidden: true };
}

/** Every page with an address of its own. */
export function renderSite({ drafts }: { drafts: boolean }): StaticPage[] {
  return [
    page(
      PATHS.privacy,
      "Privacy notice",
      "What Syncro keeps about you and your repositories, for how long, who handles it, and how to have it deleted.",
      <PrivacyPage />,
    ),
    page(PATHS.terms, "Terms of use", "The rules for using Syncro: your account, fair use, liability and how to stop.", <TermsPage />),
    ...renderDocs({ drafts }).map((doc) => ({ ...doc, tab: `${doc.title} · Syncro docs` })),
  ];
}
