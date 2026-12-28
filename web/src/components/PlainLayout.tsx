/** Frame of pages outside the signed-in app. It loads nothing of the app, so that static pages can use it. */

import type { ReactNode } from "react";
import { PATHS } from "../paths";
import { Wordmark } from "./Wordmark";

/** Plain links: these are pages of their own, outside the app. */
export function SiteLinks() {
  return (
    <p className="flex gap-3 text-[12px] text-mu">
      <a className="text-action" href={PATHS.docs}>
        Docs
      </a>
      <a className="text-action" href={PATHS.privacy}>
        Privacy
      </a>
      <a className="text-action" href={PATHS.terms}>
        Terms
      </a>
    </p>
  );
}

/**
 * Minimal layout for sign-in, onboarding, callbacks, the legal pages and
 * "Page not found". `aside` sits in the wordmark bar: at the right on wide
 * screens, under the wordmark on phones. `corner` stays at the top right on
 * both. `aside` must hold nothing focusable: on wide screens it is shown before
 * `corner`, but comes after it in the document.
 */
export function PlainLayout({
  children,
  aside,
  corner,
}: {
  children: ReactNode;
  aside?: ReactNode;
  corner?: ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-screen max-w-245 flex-col px-5 py-6 sm:px-10">
      <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-b border-ink pb-4">
        <a href={PATHS.home} aria-label="Syncro home" className="hit-area">
          <Wordmark />
        </a>
        {corner ? <div className="lg:order-last">{corner}</div> : null}
        {aside ? <div className="w-full lg:ml-auto lg:w-auto">{aside}</div> : null}
      </header>
      <main className="flex-1 py-8">{children}</main>
      <footer className="border-t border-ru pt-4">
        <SiteLinks />
      </footer>
    </div>
  );
}
