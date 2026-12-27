/**
 * Fixture mode entry (development only): a fake signed-in user and the
 * in-memory API, so the UI can be exercised without Logto or the backend.
 *
 * VITE_FIXTURES_SAMPLE=true starts from a finished setup with sample
 * repositories, a destination and activity, so screens that need data (such
 * as Activity) can be checked without walking through onboarding. Every view
 * carries a dashed banner so the data is never mistaken for a real account.
 */

import { useMemo, useState } from "react";
import { Navigate } from "react-router";
import { ApiProvider } from "../api/api-context";
import { App } from "../App";
import { AuthProvider, type AuthState } from "../auth/auth-context";
import { PATHS } from "../paths";
import { createFixtureApi } from "./fixture-api";

const sample = import.meta.env.VITE_FIXTURES_SAMPLE === "true";
const api = createFixtureApi({ latencyMs: 250, seeded: sample, crowded: sample });

function FixtureBanner() {
  return (
    <p className="border-b border-dashed border-mu px-5 py-1.5 font-mono text-[11px] text-mu">
      {sample
        ? "Development fixture · sample data, not real repositories, destinations or deliveries"
        : "Development fixture · in-memory data, nothing is sent or stored"}
    </p>
  );
}

export function FixtureRoot() {
  const [signedIn, setSignedIn] = useState(true);
  const auth = useMemo<AuthState>(
    () => ({
      isAuthenticated: signedIn,
      isLoading: false,
      isSigningOut: false,
      sessionEnded: false,
      signIn: () => setSignedIn(true),
      signOut: () => setSignedIn(false),
      endSession: () => setSignedIn(false),
      getIdToken: async () => (signedIn ? "fixture-token" : null),
    }),
    [signedIn],
  );
  return (
    <AuthProvider value={auth}>
      <ApiProvider api={api}>
        <FixtureBanner />
        <App callback={<Navigate to={PATHS.app} replace />} />
      </ApiProvider>
    </AuthProvider>
  );
}
