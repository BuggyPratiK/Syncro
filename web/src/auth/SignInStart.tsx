/**
 * `/sign-in`: where the landing page's links lead. It opens the hosted sign-in
 * page at once, so signing in takes one click.
 *
 * Only a fresh visit does that, and only once. Someone who comes back here with
 * the Back button would otherwise be sent forward again and never get out, so
 * they see the sign-in page with its button. The same page appears if the hosted
 * one can't be opened.
 */

import { useEffect, useRef, useState } from "react";
import { Navigate } from "react-router";
import { PlainLayout } from "../components/Shell";
import { PATHS } from "../paths";
import { useAuth } from "./auth-context";
import { SignInPage } from "./RequireAuth";

/** Long enough for a slow connection; the redirect normally leaves within a second. */
const GIVE_UP_MS = 8000;

function isFreshVisit(): boolean {
  const [entry] = performance.getEntriesByType?.("navigation") ?? [];
  return !entry || (entry as PerformanceNavigationTiming).type === "navigate";
}

/**
 * `tried` is kept by the app, because this page forgets everything when the
 * visitor opens Privacy or Terms, and the browser reports a return from there
 * as the same visit.
 */
export function SignInStart({ tried, onTry }: { tried: boolean; onTry: () => void }) {
  const auth = useAuth();
  const { signIn } = auth;
  const [automatic, setAutomatic] = useState(() => !tried && isFreshVisit());
  const started = useRef(false);
  const ready = automatic && !auth.isAuthenticated && !auth.isLoading && !auth.isSigningOut && !auth.sessionEnded;

  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    onTry();
    signIn();
  }, [ready, signIn, onTry]);

  useEffect(() => {
    const giveUp = window.setTimeout(() => setAutomatic(false), GIVE_UP_MS);
    // The browser can bring this page back from memory exactly as it was left.
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) setAutomatic(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => {
      window.clearTimeout(giveUp);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  if (auth.isAuthenticated) return <Navigate to={PATHS.app} replace />;
  if (!automatic || auth.sessionEnded) return <SignInPage />;
  return (
    <PlainLayout>
      <p role="status" className="text-mu">
        Opening sign-in…
      </p>
    </PlainLayout>
  );
}
