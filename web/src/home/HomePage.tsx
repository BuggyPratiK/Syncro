/**
 * The signed-out landing page. It is rendered to HTML at build time, so it must
 * render the same without a browser, and must not use `style` props: the
 * Content Security Policy blocks style attributes in served HTML.
 */

import { PATHS } from "../paths";

export function HomePage() {
  return (
    <div className="mx-auto flex min-h-screen max-w-245 flex-col px-5 py-6 sm:px-10">
      <header className="flex items-center justify-between border-b border-ink pb-4">
        <span className="font-serif text-[24px]">Syncro</span>
        <a className="text-action" href={PATHS.signIn}>
          Sign in
        </a>
      </header>
      <main className="flex-1 py-8">
        <h1 className="font-serif text-[44px] leading-tight">Push it and go to bed.</h1>
        <p className="mt-4 max-w-155 text-mu">
          Syncro posts every GitHub push and pull request to your Discord. Whoever is up next already knows.
        </p>
        <a className="btn-primary mt-8 inline-block" href={PATHS.signIn}>
          Start setup
        </a>
      </main>
      <footer className="flex gap-4 border-t border-ru pt-4 text-[13px]">
        <a className="text-action" href={PATHS.privacy}>
          Privacy
        </a>
        <a className="text-action" href={PATHS.terms}>
          Terms
        </a>
      </footer>
    </div>
  );
}
