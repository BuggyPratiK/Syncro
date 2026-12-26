import { lazy, Suspense, useCallback, useState, ViewTransition, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router";
import { useRepos } from "./api/queries";
import { RequireAuth } from "./auth/RequireAuth";
import { SignInStart } from "./auth/SignInStart";
import {
  ActivitySkeleton,
  AppLoader,
  DestinationsSkeleton,
  PanelSkeleton,
  RepositoriesSkeleton,
  ReservedAction,
  ScreenLoading,
} from "./components/loading";
import { BackToRepositories, PlainLayout } from "./components/Shell";
import { ErrorLine } from "./components/ui";
import { AccountPage } from "./pages/AccountPage";
import { ActivityIntro, ActivityPage } from "./pages/ActivityPage";
import { DestinationsIntroSpace, DestinationsPage } from "./pages/DestinationsPage";
import { RepositoriesIntroSpace, RepositoriesPage } from "./pages/RepositoriesPage";
import { useDocumentTitle } from "./lib/use-document-title";
import { PATHS } from "./paths";
import { useWorkspace, WorkspaceGate } from "./workspace/workspace-context";

// Screens visited once or rarely (setup, legal) load on demand, keeping them
// out of the main chunk. The four everyday screens stay in it so moving
// between them never waits on a download.
const OnboardingPage = lazy(() =>
  import("./pages/OnboardingPage").then((m) => ({ default: m.OnboardingPage })),
);
const GitHubSetupPage = lazy(() =>
  import("./pages/GitHubSetupPage").then((m) => ({ default: m.GitHubSetupPage })),
);
const AddRepositoriesPage = lazy(() =>
  import("./pages/AddRepositoriesPage").then((m) => ({ default: m.AddRepositoriesPage })),
);
const PrivacyPage = lazy(() =>
  import("./pages/LegalPages").then((m) => ({ default: m.PrivacyPage })),
);
const TermsPage = lazy(() => import("./pages/LegalPages").then((m) => ({ default: m.TermsPage })));

/** Signed-in, workspace-scoped page. `loading` is its outline while the workspace is read. */
function WorkspaceRoute({ children, loading }: { children: ReactNode; loading: ReactNode }) {
  return (
    <RequireAuth>
      <WorkspaceGate loading={loading}>{children}</WorkspaceGate>
    </RequireAuth>
  );
}

/** `/app`: new workspaces start in onboarding; everyone else lands on Repositories. */
function Home() {
  const { workspaceId } = useWorkspace();
  const repos = useRepos(workspaceId);
  if (repos.isPending) return <AppLoader />;
  if (repos.isError) {
    return (
      <PlainLayout>
        <ErrorLine error={repos.error} onRetry={() => void repos.refetch()} />
      </PlainLayout>
    );
  }
  return <Navigate to={repos.data.length === 0 ? PATHS.onboarding : PATHS.repositories} replace />;
}

function NotFound() {
  useDocumentTitle("Page not found");
  return (
    <PlainLayout>
      <h1 className="font-serif text-[38px]">Page not found</h1>
      <p className="mt-2 text-mu">This page doesn’t exist.</p>
    </PlainLayout>
  );
}

/**
 * Routes. `callback` is supplied by the entry point so the Logto SDK is only
 * loaded where it is used (tests and fixture mode provide their own).
 *
 * The router applies navigations inside a React transition, so this
 * persistent boundary crossfades the old page into the new one where the
 * browser supports view transitions, and swaps instantly elsewhere. It is not
 * keyed by location: a keyed boundary would remount on every navigation.
 * Suspense sits outside it: a navigation keeps the old page on screen while
 * a lazy screen downloads, and a first load never crossfades from the
 * fallback.
 */
export function App({ callback }: { callback: ReactNode }) {
  const [signInTried, setSignInTried] = useState(false);
  const onSignInTry = useCallback(() => setSignInTried(true), []);
  return (
    <Suspense fallback={<AppLoader />}>
      <ViewTransition default="none" update="route-fade">
        <Routes>
          <Route path={PATHS.privacy} element={<PrivacyPage />} />
          <Route path={PATHS.terms} element={<TermsPage />} />
          <Route path={PATHS.callback} element={callback} />

          <Route path={PATHS.signIn} element={<SignInStart tried={signInTried} onTry={onSignInTry} />} />
          {/* The server answers "/" with the landing page; this covers a navigation inside the app. */}
          <Route path={PATHS.home} element={<Navigate to={PATHS.app} replace />} />

          <Route
            path={PATHS.app}
            element={
              <WorkspaceRoute loading={<AppLoader />}>
                <Home />
              </WorkspaceRoute>
            }
          />
          <Route
            path={PATHS.onboarding}
            element={
              <RequireAuth>
                <OnboardingPage />
              </RequireAuth>
            }
          />
          <Route
            path={PATHS.githubSetup}
            element={
              <RequireAuth>
                <GitHubSetupPage />
              </RequireAuth>
            }
          />
          <Route
            path={PATHS.repositories}
            element={
              <WorkspaceRoute
                loading={
                  <ScreenLoading
                    title="Repositories"
                    actions={<ReservedAction label="Add repositories" />}
                    intro={<RepositoriesIntroSpace />}
                  >
                    <RepositoriesSkeleton />
                  </ScreenLoading>
                }
              >
                <RepositoriesPage />
              </WorkspaceRoute>
            }
          />
          <Route
            path={PATHS.addRepositories}
            element={
              <WorkspaceRoute
                loading={
                  <ScreenLoading title="Add repositories" actions={<BackToRepositories />}>
                    <PanelSkeleton />
                  </ScreenLoading>
                }
              >
                <AddRepositoriesPage />
              </WorkspaceRoute>
            }
          />
          <Route
            path={PATHS.activity}
            element={
              <WorkspaceRoute
                loading={
                  <ScreenLoading
                    title="Activity"
                    actions={<ReservedAction label="Refresh" />}
                    intro={<ActivityIntro />}
                  >
                    <ActivitySkeleton />
                  </ScreenLoading>
                }
              >
                <ActivityPage />
              </WorkspaceRoute>
            }
          />
          <Route
            path={PATHS.destinations}
            element={
              <WorkspaceRoute
                loading={
                  <ScreenLoading
                    title="Destinations"
                    actions={<ReservedAction label="Add destination" />}
                    intro={<DestinationsIntroSpace />}
                  >
                    <DestinationsSkeleton />
                  </ScreenLoading>
                }
              >
                <DestinationsPage />
              </WorkspaceRoute>
            }
          />
          <Route
            path={PATHS.account}
            element={
              <WorkspaceRoute loading={<AccountPage />}>
                <AccountPage />
              </WorkspaceRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </ViewTransition>
    </Suspense>
  );
}
