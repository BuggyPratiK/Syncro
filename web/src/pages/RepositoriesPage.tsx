/**
 * Repositories: table plus an edit panel (a full-screen sheet on phones).
 * Pausing sets `isActive: false`; the API has no delete, so a paused
 * repository stays listed and can be resumed. Paused repositories do not
 * count toward the active-repository limit.
 *
 * Editing: Cancel discards; leaving with unsaved changes (Esc, another row,
 * closing the tab) asks first. Focus moves to the panel heading on open and
 * back to the row's Edit button on close. A pointer click anywhere on a row
 * opens it too; keyboard users reach the same action through Edit, so the
 * row adds no extra tab stop.
 *
 * An active repository that sends nothing says so in its row and offers the
 * fix there (MissingDestination).
 */

import {
  REQUEST_LIMITS,
  WORKSPACE_LIMITS,
  type DestinationDto,
  type RepoDto,
  type UpdateRepoBody,
} from "@contracts";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
} from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useApi } from "../api/api-context";
import { ApiError } from "../api/errors";
import { useDestinations, useInvalidateWorkspace, useRepos } from "../api/queries";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { PlusIcon, PulseMark } from "../components/icons";
import { RepositoriesSkeleton, RepoTableHead, ReservedLine } from "../components/loading";
import { Shell } from "../components/Shell";
import { StatusMark } from "../components/StatusMark";
import {
  DiscardChangesDialog,
  DisabledNote,
  EmptyState,
  ErrorLine,
  Field,
  PageHeader,
  Select,
  SuccessLine,
} from "../components/ui";
import { Wordmark } from "../components/Wordmark";
import { MissingDestination } from "../features/MissingDestination";
import { notSending, type NotSendingReason } from "../lib/not-sending";
import { repoStatus } from "../lib/status";
import { useAction } from "../lib/use-action";
import { useDiscardGuard } from "../lib/use-discard-guard";
import { useLoading } from "../lib/use-loading";
import { useSeal } from "../lib/use-seal";
import { MD_UP, SM_UP, useMediaQuery } from "../lib/use-media-query";
import { PATHS } from "../paths";
import { useCanWrite, useWorkspace } from "../workspace/workspace-context";
import { ADD_DESTINATION_STATE } from "./destinations-state";
import { repositoryToEdit } from "./repositories-state";

/** Room for the page's opening sentence while its numbers load. */
export function RepositoriesIntroSpace() {
  return (
    <ReservedLine>
      0 of {WORKSPACE_LIMITS.activeRepos} active.
    </ReservedLine>
  );
}

export function RepositoriesPage() {
  const { workspaceId } = useWorkspace();
  const canWrite = useCanWrite();
  const repos = useRepos(workspaceId);
  const destinations = useDestinations(workspaceId);
  const { loading, arriving } = useLoading(repos.isPending || destinations.isPending);
  const wide = useMediaQuery(SM_UP);
  const hasDestinationColumn = useMediaQuery(MD_UP);
  const location = useLocation();
  const navigate = useNavigate();
  const askedToEdit = repositoryToEdit(location.state);
  // selectedId: the open panel. panelId: what the panel shows, kept while
  // the phone sheet animates out. session: remounts the form on every open.
  const [selectedId, setSelectedId] = useState<string | null>(askedToEdit);
  const [panelId, setPanelId] = useState<string | null>(askedToEdit);
  useEffect(() => {
    if (askedToEdit) void navigate(location.pathname, { replace: true, state: null });
  }, [askedToEdit, navigate, location.pathname]);
  const [session, setSession] = useState(0);
  const [panelDirty, setPanelDirty] = useState(false);
  const guard = useDiscardGuard(selectedId !== null && panelDirty);
  const editButtons = useRef(new Map<string, HTMLButtonElement>());
  const returnTo = useRef<HTMLButtonElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const [saved, setSaved] = useState<string | null>(null);
  const { seal, mark: markSealed, clear: clearSeal } = useSeal();
  // The repository whose confirmed save just stopped it sending: its bell's
  // slash draws once.
  const [silenced, setSilenced] = useState<string | null>(null);
  const clearSaved = useCallback(() => {
    setSaved(null);
    setSilenced(null);
    clearSeal();
  }, [clearSeal]);

  function openPanel(repoId: string) {
    setSelectedId(repoId);
    setPanelId(repoId);
    setSession((n) => n + 1);
    setPanelDirty(false);
  }
  function closePanel() {
    returnTo.current = editButtons.current.get(selectedId ?? "") ?? null;
    setSelectedId(null);
    setPanelDirty(false);
  }

  // Side panel: return focus to the row's Edit button after the panel (and
  // any discard confirmation, which makes the page inert while open) has gone.
  // The phone sheet returns focus itself once it has animated out.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wide && wasOpen.current && selectedId === null) returnTo.current?.focus();
    wasOpen.current = selectedId !== null;
  }, [selectedId, wide]);

  const activeCount = repos.data?.filter((r) => r.isActive).length ?? 0;
  const silentReasons = (repos.data ?? [])
    .map((r) => (destinations.data ? notSending(r, destinations.data) : null))
    .filter((reason) => reason !== null);

  const header = (
    <PageHeader
      title="Repositories"
      actions={
        canWrite ? (
          <Link className="btn-primary inline-flex items-center gap-2" to={PATHS.addRepositories}>
            <PlusIcon size={16} />
            Add repositories
          </Link>
        ) : null
      }
    >
      {repos.isPending ? <RepositoriesIntroSpace /> : null}
      {repos.data ? (
        <p className="mt-2 text-[13px] text-mu">
          {activeCount} of {WORKSPACE_LIMITS.activeRepos} active.
          {activeCount >= WORKSPACE_LIMITS.activeRepos
            ? " That’s the maximum: pause one to add another."
            : null}
          {silentReasons.length > 0 ? (
            <span className="text-wa"> {silentNotice(silentReasons)}</span>
          ) : null}
        </p>
      ) : null}
      {saved ? (
        <div className="mt-3">
          <SuccessLine message={saved} onDone={clearSaved} />
        </div>
      ) : null}
    </PageHeader>
  );

  if (loading || repos.isPending || destinations.isPending) {
    return (
      <Shell>
        {header}
        <RepositoriesSkeleton />
      </Shell>
    );
  }
  if (repos.isError || destinations.isError) {
    return (
      <Shell>
        {header}
        <ErrorLine
          error={repos.error ?? destinations.error}
          onRetry={() => {
            void repos.refetch();
            void destinations.refetch();
          }}
        />
      </Shell>
    );
  }

  if (repos.data.length === 0) {
    return (
      <Shell>
        {header}
        <EmptyState
          title="No repositories yet"
          body="Connect GitHub and choose the repositories whose pushes and pull requests Syncro should relay."
          steps={["Connect GitHub", "Choose repositories", "Add a Discord destination"]}
          action={
            <Link className="btn-primary" to={PATHS.onboarding}>
              Start setup
            </Link>
          }
        />
      </Shell>
    );
  }

  const byId = new Map(destinations.data.map((d) => [d.destinationId, d]));
  const panelRepo = repos.data.find((r) => r.repoId === panelId) ?? null;
  const panel = panelRepo ? (
    <EditPanel
      key={`${panelRepo.repoId}-${session}`}
      layout={wide ? "panel" : "sheet"}
      headingId={headingId}
      headingRef={headingRef}
      workspaceId={workspaceId}
      repo={panelRepo}
      destinations={destinations.data}
      canWrite={canWrite}
      activeCount={activeCount}
      onCancel={closePanel}
      onRequestClose={() => guard.attempt(closePanel)}
      onDirtyChange={setPanelDirty}
      onSaved={(statusChanged, stoppedSending) => {
        setSaved("Saved");
        setSilenced(stoppedSending ? panelRepo.repoId : null);
        markSealed(panelRepo.repoId, statusChanged);
        closePanel();
      }}
    />
  ) : null;

  return (
    <Shell>
      {header}
      <div className="flex gap-9 xl:gap-9">
        <div className="min-w-0 flex-1">
          <table className="w-full border-collapse text-left">
            <RepoTableHead />
            <tbody className={arriving ? "arrive" : undefined}>
              {repos.data.map((repo) => {
                const status = repoStatus(repo.isActive);
                const destination = repo.destinationId ? byId.get(repo.destinationId) : undefined;
                const isSelected = repo.repoId === selectedId;
                const sealed = seal?.id === repo.repoId ? seal : null;
                const silent = notSending(repo, destinations.data);
                const missing = silent ? (
                  <MissingDestination
                    key={sealed ? `slash-${sealed.n}` : "rest"}
                    workspaceId={workspaceId}
                    repo={repo}
                    reason={silent}
                    destinations={destinations.data}
                    // While its editor is open, the destination is set there.
                    canFix={canWrite && !isSelected}
                    drawn={sealed !== null && silenced === repo.repoId}
                    onFixed={(message) => {
                      setSaved(message);
                      setSilenced(null);
                      markSealed(repo.repoId, false);
                      // The control that was used is gone from the row.
                      editButtons.current.get(repo.repoId)?.focus();
                    }}
                  />
                ) : null;
                const toggle = () =>
                  guard.attempt(() => (isSelected ? closePanel() : openPanel(repo.repoId)));
                const mark = (
                  <span
                    key={sealed ? `stamp-${sealed.n}` : "rest"}
                    className={sealed?.stamp ? "stamp" : undefined}
                  >
                    <StatusMark {...status} />
                  </span>
                );
                return (
                  <tr
                    key={repo.repoId}
                    className={`cursor-pointer border-b border-ru align-baseline transition-colors active:bg-sf ${
                      isSelected ? "bg-sf" : ""
                    }`}
                    onClick={(event: MouseEvent) => {
                      // The Edit button handles its own clicks (and keyboard use).
                      if ((event.target as Element).closest("button, a, input, select")) return;
                      toggle();
                    }}
                  >
                    <td
                      data-selected={isSelected || undefined}
                      className={`row-bar border-l-3 py-2.75 pl-3 pr-3 ${
                        isSelected ? "border-l-ac" : "border-l-transparent"
                      }`}
                    >
                      {sealed ? (
                        <span key={sealed.n} aria-hidden="true" className="seal-bar -left-0.75" />
                      ) : null}
                      {/* Long names wrap: a table cell grows instead of cutting them off,
                          which made the page scroll sideways on phones. */}
                      <span className="block font-mono text-[12px] wrap-anywhere">
                        {repo.fullName}
                      </span>
                      <span className="mt-1 block sm:hidden">{mark}</span>
                      {hasDestinationColumn ? null : (
                        <span className="mt-1 block">
                          {missing ??
                            (repo.isActive ? (
                              <span className="text-[13px]">
                                <span className="text-mu">Sends to </span>
                                {destination?.displayName}
                              </span>
                            ) : null)}
                        </span>
                      )}
                    </td>
                    <td className="hidden py-2.75 pr-3 sm:table-cell">{mark}</td>
                    <td className="hidden py-2.75 pr-3 font-mono text-[12px] xl:table-cell">
                      {repo.watchedBranch}
                    </td>
                    <td className="hidden py-2.75 pr-3 md:table-cell">
                      {silent !== "none" ? (
                        <DestinationName destination={destination} hideState={silent !== null} />
                      ) : null}
                      {hasDestinationColumn && missing ? (
                        <span className={silent === "none" ? undefined : "mt-1 block"}>
                          {missing}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2.75 pr-3 text-right">
                      <button
                        type="button"
                        ref={(el) => {
                          if (el) editButtons.current.set(repo.repoId, el);
                          else editButtons.current.delete(repo.repoId);
                        }}
                        // On the name's line; the invisible hit area reaches 44px on phones.
                        className="text-action hit-area inline-flex min-h-6 items-center text-[13px] [--hit-x:-8px] [--hit-y:-10px] sm:[--hit-y:0px]"
                        onClick={toggle}
                        aria-expanded={isSelected}
                      >
                        {isSelected ? "Close" : "Edit"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 text-right text-[13px] text-mu tabular-nums">
            {repos.data.length} registered
          </p>
        </div>

        {wide && selectedId !== null && panel ? (
          <aside
            className="w-80 shrink-0 border-l border-ru pl-7 xl:w-85"
            aria-labelledby={headingId}
          >
            {panel}
          </aside>
        ) : null}
      </div>
      {!wide ? (
        <Dialog
          variant="sheet"
          open={selectedId !== null && panel !== null}
          onRequestClose={() => guard.attempt(closePanel)}
          labelledBy={headingId}
          initialFocus={headingRef}
          returnFocus={returnTo}
        >
          {panel}
        </Dialog>
      ) : null}
      {guard.asking && panelRepo ? (
        <DiscardChangesDialog guard={guard} subject={panelRepo.fullName} />
      ) : null}
    </Shell>
  );
}

/** Counts the active repositories that send nothing. The fix is in their rows. */
function silentNotice(reasons: NotSendingReason[]): string {
  const what = reasons.every((r) => r === "none") ? "no destination" : "no active destination";
  return reasons.length === 1
    ? `1 active repository isn’t sending because it has ${what}.`
    : `${reasons.length} active repositories aren’t sending because they have ${what}.`;
}

function DestinationName({
  destination,
  hideState = false,
}: {
  destination: DestinationDto | undefined;
  /** The note below already explains an inactive destination. */
  hideState?: boolean;
}) {
  if (!destination) return <span className="text-[13px] text-mu">No destination</span>;
  return (
    <span className="text-[13px]">
      {destination.displayName}
      {destination.status !== "active" && !hideState ? (
        <span className="text-mu"> (inactive)</span>
      ) : null}
    </span>
  );
}

function EditPanel({
  layout,
  headingId,
  headingRef,
  workspaceId,
  repo,
  destinations,
  canWrite,
  activeCount,
  onCancel,
  onRequestClose,
  onDirtyChange,
  onSaved,
}: {
  layout: "panel" | "sheet";
  headingId: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  workspaceId: string;
  repo: RepoDto;
  destinations: DestinationDto[];
  canWrite: boolean;
  activeCount: number;
  /** Explicit Cancel: discards without asking. */
  onCancel: () => void;
  /** Esc and other ways of leaving: may ask about unsaved changes. */
  onRequestClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
  /**
   * After the server confirmed the save; says whether Active/Paused changed
   * and whether the save left an active repository sending nothing.
   */
  onSaved: (statusChanged: boolean, stoppedSending: boolean) => void;
}) {
  const api = useApi();
  const invalidate = useInvalidateWorkspace(workspaceId);
  const action = useAction();
  const branchId = useId();
  const destinationId = useId();
  const routingId = useId();
  const [isActive, setIsActive] = useState(repo.isActive);
  const [branch, setBranch] = useState(repo.watchedBranch);
  const [destination, setDestination] = useState(repo.destinationId ?? "");

  const patch: UpdateRepoBody = {};
  if (isActive !== repo.isActive) patch.isActive = isActive;
  if (branch !== repo.watchedBranch) patch.watchedBranch = branch;
  if (destination !== (repo.destinationId ?? ""))
    patch.destinationId = destination === "" ? null : destination;
  const dirty = Object.keys(patch).length > 0;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => {
    headingRef.current?.focus();
  }, [headingRef]);
  const resumingAtLimit = isActive && !repo.isActive && activeCount >= WORKSPACE_LIMITS.activeRepos;

  const branchError =
    action.error instanceof ApiError &&
    action.error.code === "invalid_request" &&
    action.error.fields?.some((f) => f.startsWith("watchedBranch"))
      ? `Use one exact branch name, 1 to ${REQUEST_LIMITS.branchMax} characters, without leading or trailing spaces.`
      : undefined;

  const choices = destinations.filter(
    (d) => d.status === "active" || d.destinationId === repo.destinationId,
  );

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!dirty) return;
    const result = await action.run(() => api.updateRepo(workspaceId, repo.repoId, patch));
    if (result.ok) {
      await invalidate();
      const wasSilent = notSending(repo, destinations) !== null;
      const nowSilent = notSending({ isActive, destinationId: destination || undefined }, destinations) !== null;
      onSaved(patch.isActive !== undefined, nowSilent && !wasSilent);
    }
  }

  const sheet = layout === "sheet";

  return (
    <div className={sheet ? "flex min-h-full flex-col px-5 pt-5 pb-6" : undefined}>
      {sheet ? (
        <div className="mb-6">
          <Wordmark compact />
        </div>
      ) : null}
      <form
        onSubmit={save}
        className={`flex flex-col gap-5 ${sheet ? "flex-1" : ""}`}
        onKeyDown={(event: KeyboardEvent) => {
          // The phone sheet's dialog handles Esc itself.
          if (!sheet && event.key === "Escape") {
            // Also stops the browser treating this Esc as a close request for
            // a discard confirmation opened in response.
            event.preventDefault();
            event.stopPropagation();
            onRequestClose();
          }
        }}
      >
        <div>
          <p className="label">Edit repository</p>
          <h2
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className="break-all font-serif text-[22px] leading-tight"
          >
            {repo.fullName}
          </h2>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend id={routingId} className="label mb-1.5">
            Routing
          </legend>
          {[
            { value: true, label: "Active", note: "Notifications are sent." },
            {
              value: false,
              label: "Paused",
              note: "Nothing is sent; the repository stays listed.",
            },
          ].map((option) => (
            <label key={option.label} className="flex items-start gap-3">
              <input
                type="radio"
                name={routingId}
                checked={isActive === option.value}
                onChange={() => setIsActive(option.value)}
                disabled={!canWrite}
                className="mt-1"
              />
              <span>
                <span className="flex items-center gap-2">
                  {option.label}
                  {option.value ? <PulseMark running={isActive} /> : null}
                </span>
                <span className="block text-[12px] text-mu">{option.note}</span>
              </span>
            </label>
          ))}
          {resumingAtLimit ? (
            <p className="text-[12px] text-er">
              {WORKSPACE_LIMITS.activeRepos} repositories are already active. Pause another one
              first.
            </p>
          ) : null}
        </fieldset>

        <div>
          <p className="label mb-1.5">Events</p>
          <p className="text-[13px]">
            <span className="font-mono text-[12px]">push</span> ·{" "}
            <span className="font-mono text-[12px]">pull_request</span>
          </p>
          <p className="text-[12px] text-mu">
            Both are always sent; they can’t be turned off per repository yet.
          </p>
        </div>

        <Field label="Branch" htmlFor={branchId} error={branchError}>
          <input
            id={branchId}
            className="input font-mono text-[12px]"
            value={branch}
            maxLength={REQUEST_LIMITS.branchMax}
            onChange={(e) => setBranch(e.target.value)}
            disabled={!canWrite}
          />
        </Field>

        <Field label="Destination" htmlFor={destinationId}>
          <Select
            id={destinationId}
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            disabled={!canWrite}
          >
            <option value="">No destination (nothing is sent)</option>
            {choices.map((d) => (
              <option key={d.destinationId} value={d.destinationId}>
                {d.displayName}
                {d.status !== "active" ? " (inactive)" : ""}
              </option>
            ))}
          </Select>
        </Field>
        {canWrite && choices.length === 0 ? (
          <p className="text-[13px]">
            You have no active destination yet.{" "}
            <Link className="text-action" to={PATHS.destinations} state={ADD_DESTINATION_STATE}>
              Add a destination
            </Link>
          </p>
        ) : null}

        {action.error && !branchError ? <ErrorLine error={action.error} /> : null}
        {!canWrite ? (
          <DisabledNote>Only the workspace owner can change repositories.</DisabledNote>
        ) : null}

        <div
          className={`flex flex-wrap items-center gap-4 border-t border-ru pt-4 ${sheet ? "mt-auto" : ""}`}
        >
          <Button
            type="submit"
            pending={action.pending}
            disabled={!action.pending && (!canWrite || !dirty || resumingAtLimit)}
          >
            Save changes
          </Button>
          <button
            type="button"
            className="text-action tap-target"
            onClick={onCancel}
            disabled={action.pending}
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
