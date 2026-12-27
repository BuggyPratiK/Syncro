import { LogtoProvider, useLogto, type LogtoConfig } from "@logto/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { AppConfig } from "../config";
import { PATHS } from "../paths";
import { AuthProvider, type AuthState } from "./auth-context";
import { rememberReturnPath } from "./return-path";

type Phase = "active" | "signing_out" | "ended";

function LogtoBridge({ children }: { children: ReactNode }) {
  const logto = useLogto();
  const [phase, setPhase] = useState<Phase>("active");
  // The SDK's functions are not referentially stable; keep the latest in a ref
  // so consumers get a stable AuthState between authentication changes.
  const latest = useRef(logto);
  useEffect(() => {
    latest.current = logto;
  });
  // Read synchronously by signIn: a sign-in requested after sign-out started
  // (for example by a request still in flight) must never be sent.
  const signingOut = useRef(false);

  const isAuthenticated = logto.isAuthenticated && phase === "active";
  // The SDK also reports loading while it renews a session. That must not take
  // a signed-in user's screen, and what they typed on it, away.
  const isLoading = logto.isLoading && !isAuthenticated;

  const value = useMemo<AuthState>(
    () => ({
      isAuthenticated,
      isLoading,
      isSigningOut: phase === "signing_out",
      sessionEnded: phase === "ended",
      signIn: () => {
        if (signingOut.current) return;
        rememberReturnPath(window.location.pathname);
        void latest.current.signIn(`${window.location.origin}${PATHS.callback}`);
      },
      signOut: () => {
        signingOut.current = true;
        // Unmount the signed-in app first so nothing else requests a token.
        setPhase("signing_out");
        void latest.current.signOut(`${window.location.origin}/`);
      },
      endSession: () => setPhase((p) => (p === "signing_out" ? p : "ended")),
      getIdToken: async () => {
        // Only asking for an access token makes the SDK renew an expired
        // session. Logto issues both tokens together, for equally long.
        const renewed = await latest.current.getAccessToken();
        return renewed ? ((await latest.current.getIdToken()) ?? null) : null;
      },
    }),
    [isAuthenticated, isLoading, phase],
  );

  return <AuthProvider value={value}>{children}</AuthProvider>;
}

export function LogtoAuth({ config, children }: { config: AppConfig; children: ReactNode }) {
  const logtoConfig = useMemo<LogtoConfig>(
    () => ({
      endpoint: config.logtoEndpoint,
      appId: config.logtoAppId,
      // Without the default "profile" scope: the ID token goes to the API with
      // every request, and Syncro has no use for the user's name and picture.
      includeReservedScopes: false,
      scopes: ["openid", "offline_access"],
    }),
    [config],
  );
  return (
    <LogtoProvider config={logtoConfig}>
      <LogtoBridge>{children}</LogtoBridge>
    </LogtoProvider>
  );
}
