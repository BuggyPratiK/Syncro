import { useRef, ViewTransition, type ReactNode } from "react";
import { Link, NavLink } from "react-router";
import { usePrefetchScreen } from "../api/queries";
import { PATHS } from "../paths";
import { ArrowLeftIcon } from "./icons";
import { SiteLinks } from "./PlainLayout";
import { ThemeSwitch } from "./ThemeSwitch";
import { Wordmark } from "./Wordmark";
import { useOptionalWorkspace } from "../workspace/workspace-context";

const NAV = [
  { label: "Repositories", to: PATHS.repositories, screen: "repositories" },
  { label: "Activity", to: PATHS.activity, screen: "activity" },
  { label: "Destinations", to: PATHS.destinations, screen: "destinations" },
  { label: "Account", to: PATHS.account, screen: "account" },
] as const;

function navClass({ isActive }: { isActive: boolean }): string {
  return isActive ? "text-ac font-semibold" : "text-ink";
}

/**
 * Pointer-over and focus handlers that load a screen's data before the click.
 * Reads only; see usePrefetchScreen. They do nothing until the workspace is
 * known: the frame is drawn before that.
 */
function usePrefetchHandlers() {
  const prefetch = usePrefetchScreen(useOptionalWorkspace()?.workspaceId);
  return (screen: (typeof NAV)[number]["screen"]) => ({
    onPointerEnter: () => prefetch(screen),
    onFocus: () => prefetch(screen),
  });
}

export function BackToRepositories() {
  return (
    <Link className="text-action tap-target back-action" to={PATHS.repositories}>
      <ArrowLeftIcon size={16} />
      <span>Back to Repositories</span>
    </Link>
  );
}

/** Signed-in layout: sidebar on wide screens, top bar and bottom tabs on mobile. */
export function Shell({ children }: { children: ReactNode }) {
  const prefetchOn = usePrefetchHandlers();
  const mainRef = useRef<HTMLElement>(null);
  return (
    <div className="min-h-screen lg:flex">
      {/* First tab stop: past the sidebar to the screen itself. It moves focus
          in code rather than through a #hash, which the router would own. */}
      <a
        href="#main"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current?.focus();
        }}
      >
        Skip to content
      </a>
      {/* Sticky, so the switch and legal links at its foot stay in reach on long pages. */}
      <aside className="hidden shrink-0 flex-col justify-between border-r border-ru px-4.5 py-6 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-44 xl:w-55 xl:px-6 xl:py-7">
        <div>
          <Link to={PATHS.repositories} aria-label="Syncro home" className="hit-area">
            <Wordmark />
          </Link>
          <nav aria-label="Main" className="mt-8">
            <ul>
              {NAV.map((item) => (
                <li key={item.to} className="border-b border-ru">
                  <NavLink
                    to={item.to}
                    className={(s) => `nav-item flex py-2.5 text-[15px] ${navClass(s)}`}
                    {...prefetchOn(item.screen)}
                  >
                    <span className="nav-label">{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="flex flex-col items-start gap-4">
          <ThemeSwitch />
          <SiteLinks />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Phones: wordmark and theme switch on a ruled bar. Wide screens keep
            both in the sidebar (the switch above the legal links). */}
        <div className="flex items-center justify-between border-b border-ru px-5 py-4 lg:hidden">
          <Link to={PATHS.repositories} aria-label="Syncro home" className="hit-area">
            <Wordmark compact />
          </Link>
          <ThemeSwitch />
        </div>
        <main
          id="main"
          ref={mainRef}
          tabIndex={-1}
          className="flex-1 outline-none px-5 pb-28 pt-5 sm:px-7 lg:px-7 lg:pb-10 lg:pt-6 xl:px-10 xl:pt-7.5"
        >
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
              `relative flex min-h-13 items-center justify-center border-t-2 border-transparent text-[13px] ${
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
                <span>{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
