import { roleSatisfies, type WorkspaceMembershipDto } from "@contracts";
import { createContext, useContext, type ReactNode } from "react";
import { Navigate } from "react-router";
import { useMe } from "../api/queries";
import { PlainLayout } from "../components/PlainLayout";
import { ErrorLine } from "../components/ui";
import { PATHS } from "../paths";

const WorkspaceContext = createContext<WorkspaceMembershipDto | null>(null);

/**
 * Resolves the signed-in user's workspace. Users without a profile or
 * workspace are sent to onboarding, which creates them. `loading` stands in
 * for the screen until the workspace is known; if it is the screen itself, that
 * screen stays mounted when the workspace arrives.
 */
export function WorkspaceGate({
  children,
  loading,
}: {
  children: ReactNode;
  loading: ReactNode;
}) {
  const me = useMe();
  if (me.isPending) {
    return <WorkspaceContext.Provider value={null}>{loading}</WorkspaceContext.Provider>;
  }
  if (me.isError) {
    return (
      <PlainLayout>
        <ErrorLine error={me.error} onRetry={() => void me.refetch()} />
      </PlainLayout>
    );
  }
  const membership = me.data.workspaces[0];
  if (!me.data.profile || !membership) return <Navigate to={PATHS.onboarding} replace />;
  return <WorkspaceContext.Provider value={membership}>{children}</WorkspaceContext.Provider>;
}

/** For the page frame, which is also drawn while the workspace is being read. */
export function useOptionalWorkspace(): WorkspaceMembershipDto | null {
  return useContext(WorkspaceContext);
}

export function useWorkspace(): WorkspaceMembershipDto {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used inside WorkspaceGate");
  return value;
}

/** Writes are owner-only per the route table; the server enforces it regardless. */
export function useCanWrite(): boolean {
  return roleSatisfies(useWorkspace().role, "owner");
}
