import { Link, useNavigate } from "react-router";
import { ArrowLeftIcon } from "../components/icons";
import { Shell } from "../components/Shell";
import { DisabledNote, PageHeader } from "../components/ui";
import { RepoPicker } from "../features/RepoPicker";
import { PATHS } from "../paths";
import { useCanWrite, useWorkspace } from "../workspace/workspace-context";

export function AddRepositoriesPage() {
  const { workspaceId } = useWorkspace();
  const canWrite = useCanWrite();
  const navigate = useNavigate();
  return (
    <Shell>
      <PageHeader
        title="Add repositories"
        actions={
          <Link className="text-action tap-target back-action" to={PATHS.repositories}>
            <ArrowLeftIcon size={16} />
            <span>Back to Repositories</span>
          </Link>
        }
      />
      <div className="max-w-180">
        {canWrite ? (
          <RepoPicker workspaceId={workspaceId} onDone={() => navigate(PATHS.repositories)} />
        ) : (
          <DisabledNote>Only the workspace owner can add repositories.</DisabledNote>
        )}
      </div>
    </Shell>
  );
}
