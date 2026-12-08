import { ViewTransition, type ReactNode } from "react";
import { Link, NavLink } from "react-router";
import { usePrefetchScreen } from "../api/queries";
import { PATHS } from "../paths";
import { ThemeSwitch } from "./ThemeSwitch";
import { useWorkspace } from "../workspace/workspace-context";

/**
 * Syncro mark: a squared-off "S" route joining an outlined node (bottom left)
 * to a filled accent node (top right). Proportions follow the approved icon
 * artwork (viewBox cropped to the artwork); colors come from the theme tokens
 * so it matches in Paper and Ink.
 */
export function SyncroMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="216 232 576 576" aria-hidden="true" focusable="false">
      <path
        d="M645 305.5H291.5V512H732.5V718.5H395"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="45"
        strokeLinejoin="miter"
      />
      <rect
        x="238.5"
        y="651.5"
        width="134"
        height="134"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="45"
      />
      <rect x="645" y="232" width="147" height="147" fill="var(--ac)" />
    </svg>
  );
}

/** Mark and the serif "Syncro" name, sized and spaced as in the approved logo artwork. */
export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <SyncroMark size={compact ? 20 : 22} />
      <span className={`font-serif ${compact ? "text-[21px]" : "text-[24px]"}`}>Syncro</span>
    </span>
  );
}

const NAV = [
  { n: "01", label: "Repositories", to: PATHS.repositories, screen: "repositories" },
  { n: "02", label: "Activity", to: PATHS.activity, screen: "activity" },
  { n: "03", label: "Destinations", to: PATHS.destinations, screen: "destinations" },
  { n: "04", label: "Account", to: PATHS.account, screen: "account" },
] as const;

function navClass({ isActive }: { isActive: boolean }): string {
  return isActive ? "text-ac font-semibold" : "text-ink";
}

/**
 * Pointer-over and focus handlers that load a screen's data before the click.
 * Reads only; see usePrefetchScreen.
 */
function usePrefetchHandlers() {
  const { workspaceId } = useWorkspace();
  const prefetch = usePrefetchScreen(workspaceId);
  return (screen: (typeof NAV)[number]["screen"]) => ({
    onPointerEnter: () => prefetch(screen),
    onFocus: () => prefetch(screen),
  });
}

export function LegalLinks() {
  return (
    <p className="flex gap-3 text-[12px] text-mu">
      <Link className="text-action" to={PATHS.privacy}>
        Privacy
      </Link>
      <Link className="text-action" to={PATHS.terms}>
        Terms
      </Link>
    </p>
  );
}

/** Signed-in layout: sidebar on wide screens, top bar and bottom tabs on mobile. */
export function Shell({ children }: { children: ReactNode }) {
  const prefetchOn = usePrefetchHandlers();
  return (
    <div className="min-h-screen lg:flex">
      {/* Sticky, so the switch and legal links at its foot stay in reach on long pages. */}
      <aside className="hidden shrink-0 flex-col justify-between border-r border-ru px-4.5 py-6 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-44 xl:w-55 xl:px-6 xl:py-7">
        <div>
          <Link to={PATHS.repositories} aria-label="Syncro home">
            <Wordmark />
          </Link>
          <nav aria-label="Main" className="mt-8">
            <ul>
              {NAV.map((item) => (
                <li key={item.to} className="border-b border-ru">
                  <NavLink
                    to={item.to}
                    className={(s) => `nav-item flex items-baseline gap-3 py-2.5 ${navClass(s)}`}
                    {...prefetchOn(item.screen)}
                  >
                    <span className="nav-n font-mono text-[12px]">{item.n}</span>
                    <span className="nav-label">{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="flex flex-col items-start gap-4">
          <ThemeSwitch />
          <LegalLinks />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Phones: wordmark and theme switch on a ruled bar. Wide screens keep
            both in the sidebar (the switch above the legal links). */}
        <div className="flex items-center justify-between border-b border-ru px-5 py-4 lg:hidden">
          <Link to={PATHS.repositories} aria-label="Syncro home">
            <Wordmark compact />
          </Link>
          <ThemeSwitch />
        </div>
        <main className="flex-1 px-5 pb-28 pt-5 sm:px-7 lg:px-7 lg:pb-10 lg:pt-6 xl:px-10 xl:pt-7.5">
          {children}
        </main>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-ru bg-bg lg:hidden"
      >
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `relative flex min-h-13 flex-col items-center justify-center border-t-2 border-transparent text-[11px] ${
                isActive ? "text-ac font-semibold" : "text-ink"
              }`
            }
            {...prefetchOn(item.screen)}
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  // One shared name across pages: on navigation the browser
                  // moves this rule from the old tab to the new one.
                  <ViewTransition name="tab-indicator" share="tab-slide">
                    <span aria-hidden="true" className="absolute inset-x-0 -top-0.5 h-0.5 bg-ac" />
                  </ViewTransition>
                ) : null}
                <span className={`font-mono text-[11px] ${isActive ? "text-ac" : "text-mu"}`}>
                  {item.n}
                </span>
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

/**
 * Minimal layout for pages outside the signed-in app (sign-in, onboarding,
 * legal, callbacks). `aside` sits in the wordmark bar: at the right on wide
 * screens, under the wordmark on phones.
 */
export function PlainLayout({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-245 flex-col px-5 py-6 sm:px-10">
      <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-b border-ink pb-4">
        <Link to={PATHS.home} aria-label="Syncro home">
          <Wordmark />
        </Link>
        {aside ? <div className="w-full lg:w-auto">{aside}</div> : null}
      </header>
      <main className="flex-1 py-8">{children}</main>
      <footer className="border-t border-ru pt-4">
        <LegalLinks />
      </footer>
    </div>
  );
}
