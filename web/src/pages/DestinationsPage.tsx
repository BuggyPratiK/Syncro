/**
 * Destinations: one ruled block per Discord destination, with its actions and
 * the repositories that send to it. Stored webhook URLs are never shown; the
 * API returns only a masked form built from the non-secret webhook ID.
 * Replacing a URL is write-only: inline on wider screens, a full-screen sheet
 * on phones.
 */

import {
  REQUEST_LIMITS,
  WORKSPACE_LIMITS,
  type DestinationDto,
  type RepoDto,
  type SavedDestinationDto,
} from "@contracts";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react";
import { useLocation, useNavigate } from "react-router";
import { useApi } from "../api/api-context";
import { ApiError, describeError } from "../api/errors";
import { useDestinations, useInvalidateWorkspace, useRepos } from "../api/queries";
import { Button } from "../components/Button";
import { Dialog } from "../components/Dialog";
import { DestinationsSkeleton, ReservedLine } from "../components/loading";
import { Shell } from "../components/Shell";
import { StatusMark } from "../components/StatusMark";
import { PauseMark, PlusIcon, PulseMark } from "../components/icons";
import { WebhookUrlInput } from "../components/WebhookUrlInput";
import { Wordmark } from "../components/Wordmark";
import {
  ConfirmDialog,
  DiscardChangesDialog,
  DisabledNote,
  EmptyState,
  ErrorLine,
  Field,
  PageHeader,
  SuccessLine,
} from "../components/ui";
import { ChooseRepositories } from "../features/ChooseRepositories";
import { DestinationForm } from "../features/DestinationForm";
import { DestinationRepositories } from "../features/DestinationRepositories";
import { AppearanceChoice, WebhookProblems, WebhookSteps } from "../features/WebhookSetup";
import { escapeTo } from "../lib/escape-to";
import { destinationStatus } from "../lib/status";
import { useAction } from "../lib/use-action";
import { useDiscardGuard } from "../lib/use-discard-guard";
import { useLoading } from "../lib/use-loading";
import { SM_UP, useMediaQuery } from "../lib/use-media-query";
import { useSeal, type Seal } from "../lib/use-seal";
import { appearanceRequest, hasWebhookProblem, savedDetail } from "../lib/webhook-appearance";
import { useCanWrite, useWorkspace } from "../workspace/workspace-context";
import { wantsToAddDestination } from "./destinations-state";

/** Room for the page's opening sentence while its numbers load. */
export function DestinationsIntroSpace() {
  return (
    <ReservedLine>
      Each destination is one Discord channel. 0 of {WORKSPACE_LIMITS.activeDestinations} active.
    </ReservedLine>
  );
}

export function DestinationsPage() {
  const { workspaceId } = useWorkspace();
  const canWrite = useCanWrite();
  const destinations = useDestinations(workspaceId);
  const repos = useRepos(workspaceId);
  const { loading, arriving } = useLoading(destinations.isPending || repos.isPending);
  const location = useLocation();
  const navigate = useNavigate();
  const askedToAdd = canWrite && wantsToAddDestination(location.state);
  const [adding, setAdding] = useState(askedToAdd);
  useEffect(() => {
    if (askedToAdd) void navigate(location.pathname, { replace: true, state: null });
  }, [askedToAdd, navigate, location.pathname]);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  // The Add destination button is hidden while the form is open; once the
  // form closes (cancelled or saved), focus goes back to it.
  const wasAdding = useRef(false);
  useEffect(() => {
    if (wasAdding.current && !adding) addButtonRef.current?.focus();
    wasAdding.current = adding;
  }, [adding]);
  const [success, setSuccess] = useState<{ message: string; detail?: string } | null>(null);
  // The destination saved last, if something did not work in Discord. Stays
  // until it is dismissed, unlike the success line.
  const [problem, setProblem] = useState<SavedDestinationDto | null>(null);
  const reportSaved = (message: string, saved: SavedDestinationDto) => {
    setSuccess({ message, detail: savedDetail(saved) });
    setProblem(hasWebhookProblem(saved) ? saved : null);
  };
  const { seal, mark: markSealed, clear: clearSeal } = useSeal();
  const clearSuccess = useCallback(() => {
    setSuccess(null);
    clearSeal();
  }, [clearSeal]);

  const activeCount = destinations.data?.filter((d) => d.status === "active").length ?? 0;
  const atLimit = activeCount >= WORKSPACE_LIMITS.activeDestinations;

  const header = (
    <PageHeader
      title="Destinations"
      actions={
        canWrite && !adding ? (
          <button
            ref={addButtonRef}
            type="button"
            className="btn-primary inline-flex items-center gap-2"
            onClick={() => setAdding(true)}
            disabled={atLimit || loading || !destinations.data}
          >
            <PlusIcon size={16} />
            Add destination
          </button>
        ) : null
      }
    >
      {destinations.isPending ? <DestinationsIntroSpace /> : null}
      {destinations.data ? (
        <p className="mt-2 text-[13px] text-mu">
          Each destination is one Discord channel. {activeCount} of{" "}
          {WORKSPACE_LIMITS.activeDestinations} active.
          {atLimit && canWrite ? " That’s the maximum: deactivate one to add another." : null}
        </p>
      ) : null}
      {success ? (
        <div className="mt-3">
          <SuccessLine {...success} onDone={clearSuccess} />
        </div>
      ) : null}
      {problem ? (
        <div className="mt-3">
          <WebhookProblems saved={problem} onDismiss={() => setProblem(null)} />
        </div>
      ) : null}
    </PageHeader>
  );

  const addForm = adding ? (
    <section className="mb-10 border-t border-ink pt-4">
      <h2 className="mb-4 font-serif text-[22px]">New Discord destination</h2>
      <div className="max-w-155">
        <DestinationForm
          workspaceId={workspaceId}
          activeCount={activeCount}
          autoFocus
          onCreated={(saved) => {
            setAdding(false);
            reportSaved("Destination added", saved);
          }}
          onCancel={() => setAdding(false)}
        />
      </div>
    </section>
  ) : null;

  if (loading || destinations.isPending || repos.isPending) {
    return (
      <Shell>
        {header}
        <DestinationsSkeleton />
      </Shell>
    );
  }
  if (destinations.isError || repos.isError) {
    return (
      <Shell>
        {header}
        <ErrorLine
          error={destinations.error ?? repos.error}
          onRetry={() => {
            void destinations.refetch();
            void repos.refetch();
          }}
        />
      </Shell>
    );
  }

  if (destinations.data.length === 0) {
    return (
      <Shell>
        {header}
        {addForm ?? (
          <EmptyState
            title="No destinations yet"
            body="A destination is a Discord channel that Syncro can post to. Add one, then choose which repositories should use it."
            steps={["Create a webhook in Discord", "Add it here", "Assign it to repositories"]}
            action={
              canWrite ? (
                <button
                  type="button"
                  className="btn-primary inline-flex items-center gap-2"
                  onClick={() => setAdding(true)}
                >
                  <PlusIcon size={16} />
                  Add destination
                </button>
              ) : null
            }
          />
        )}
      </Shell>
    );
  }

  return (
    <Shell>
      {header}
      {addForm}
      <div className={`flex flex-col gap-10 ${arriving ? "arrive" : ""}`}>
        {destinations.data.map((d) => (
          <DestinationBlock
            key={d.destinationId}
            workspaceId={workspaceId}
            destination={d}
            repos={repos.data}
            destinations={destinations.data}
            canWrite={canWrite}
            atLimit={atLimit}
            seal={seal?.id === d.destinationId ? seal : null}
            onSuccess={(message, statusChanged) => {
              setSuccess({ message });
              markSealed(d.destinationId, statusChanged);
            }}
            onReplaced={(saved) => {
              reportSaved("Webhook URL replaced", saved);
              markSealed(d.destinationId, false);
            }}
          />
        ))}
      </div>
      <p className="mt-10 text-[13px] text-mu">Slack and Telegram are planned.</p>
    </Shell>
  );
}

/** The non-secret ID in a masked URL, e.g. `discord.com/api/webhooks/1234/••••`. */
function webhookId(maskedUrl: string): string | undefined {
  return /\/webhooks\/(\d+)\//.exec(maskedUrl)?.[1];
}

type Mode = "idle" | "rename" | "replace" | "choose" | "deactivate";

function DestinationBlock({
  workspaceId,
  destination,
  repos,
  destinations,
  canWrite,
  atLimit,
  seal,
  onSuccess,
  onReplaced,
}: {
  workspaceId: string;
  destination: DestinationDto;
  /** Every registered repository, whatever its destination. */
  repos: RepoDto[];
  destinations: DestinationDto[];
  canWrite: boolean;
  atLimit: boolean;
  seal: Seal | null;
  /** After a confirmed write; `statusChanged` for activate and deactivate. */
  onSuccess: (message: string, statusChanged: boolean) => void;
  onReplaced: (saved: SavedDestinationDto) => void;
}) {
  const api = useApi();
  const invalidate = useInvalidateWorkspace(workspaceId);
  const action = useAction();
  const wide = useMediaQuery(SM_UP);
  const [mode, setMode] = useState<Mode>("idle");
  // The phone sheet's form exists only while the sheet is open or animating
  // out, and remounts on every open and close, so a typed URL never outlives
  // the sheet.
  const [sheetSession, setSheetSession] = useState(0);
  const [sheetMounted, setSheetMounted] = useState(false);
  const sheetHeadingId = useId();
  const sheetInputRef = useRef<HTMLInputElement>(null);
  const [formDirty, setFormDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  // Keeps the confirmation busy until the list has refetched, so focus is
  // returned only once the Deactivate button has been replaced.
  const [finishing, setFinishing] = useState(false);
  const guard = useDiscardGuard(mode !== "idle" && mode !== "deactivate" && formDirty);
  const status = destinationStatus(destination.status);
  const active = destination.status === "active";
  const usedBy = repos.filter((r) => r.destinationId === destination.destinationId);
  const activeUsers = usedBy.filter((r) => r.isActive);
  const discordId = webhookId(destination.webhookUrlMasked);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const renameRef = useRef<HTMLButtonElement>(null);
  const replaceRef = useRef<HTMLButtonElement>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const deactivateRef = useRef<HTMLButtonElement>(null);
  // A ref, not its element: Choose repositories is only back in the page once
  // its form has closed.
  const focusAfterClose = useRef<RefObject<HTMLButtonElement | null> | null>(null);

  function openMode(next: Mode) {
    guard.attempt(() => {
      if (next === "replace") {
        setSheetSession((n) => n + 1);
        setSheetMounted(true);
      }
      setMode(next);
      setFormDirty(false);
    });
  }
  function closeForm() {
    // The phone sheet returns focus itself once it has animated out.
    const opener = { rename: renameRef, replace: wide ? replaceRef : null, choose: chooseRef };
    focusAfterClose.current = mode === "idle" || mode === "deactivate" ? null : opener[mode];
    if (mode === "replace") setSheetSession((n) => n + 1);
    setMode("idle");
    setFormDirty(false);
  }
  // Inline forms return focus to the action that opened them, after the form
  // (and any discard confirmation) has gone.
  useEffect(() => {
    if (mode !== "idle" || !focusAfterClose.current) return;
    focusAfterClose.current.current?.focus();
    focusAfterClose.current = null;
  }, [mode]);

  // Reactivate is replaced by Rename once the destination is active again;
  // keep keyboard focus on the block instead of losing it to the page.
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current && document.activeElement === document.body)
      renameRef.current?.focus();
    wasActive.current = active;
  }, [active]);

  async function setActive(isActive: boolean) {
    const result = await action.run(() =>
      api.updateDestination(workspaceId, destination.destinationId, { isActive }),
    );
    if (result.ok) {
      setFinishing(true);
      try {
        await invalidate();
      } finally {
        setFinishing(false);
        setMode("idle");
      }
      onSuccess(isActive ? "Destination reactivated" : "Destination deactivated", true);
    }
  }

  return (
    <section
      className="relative border-t border-ink pt-4"
      aria-labelledby={`dest-${destination.destinationId}`}
    >
      {seal ? <span key={seal.n} aria-hidden="true" className="seal-bar -left-3" /> : null}
      <div className="flex flex-wrap items-baseline justify-between gap-x-7 gap-y-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2
            id={`dest-${destination.destinationId}`}
            ref={headingRef}
            tabIndex={-1}
            className="font-serif text-[22px] wrap-anywhere lg:text-[24px]"
          >
            {destination.displayName}
          </h2>
          <span className="inline-flex items-baseline gap-2">
            <span
              key={seal ? `stamp-${seal.n}` : "status"}
              className={seal?.stamp ? "stamp" : undefined}
            >
              <StatusMark {...status} />
            </span>
            {/* Active: the pulse from the routing choice, traffic flows here.
                Inactive: a pause mark in the same slot. */}
            {active ? (
              <span className="self-center">
                <PulseMark running />
              </span>
            ) : null}
            {destination.status === "inactive" ? (
              <span className="self-center">
                <PauseMark key={seal?.stamp ? `drawn-${seal.n}` : "pause"} drawn={seal?.stamp} />
              </span>
            ) : null}
          </span>
        </div>
        {canWrite && destination.status !== "pending_secret" ? (
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
            {active ? (
              <>
                <button
                  ref={renameRef}
                  type="button"
                  className="text-action tap-target"
                  onClick={() => openMode("rename")}
                  disabled={action.pending || saving}
                >
                  Rename
                </button>
                <button
                  ref={replaceRef}
                  type="button"
                  className="text-action tap-target"
                  onClick={() => openMode("replace")}
                  disabled={action.pending || saving}
                >
                  Replace URL
                </button>
                <button
                  ref={deactivateRef}
                  type="button"
                  className="text-action tap-target text-er"
                  onClick={() => openMode("deactivate")}
                  disabled={action.pending || saving}
                >
                  Deactivate
                </button>
              </>
            ) : (
              <Button
                variant="text"
                className="tap-target"
                onClick={() => void setActive(true)}
                pending={action.pending || finishing}
                disabled={!action.pending && !finishing && atLimit}
              >
                Reactivate
              </Button>
            )}
          </div>
        ) : null}
      </div>
      <p className="mt-1 text-[13px] text-mu">
        {discordId ? "Discord webhook " : null}
        <span className="break-all font-mono text-[12px]">
          {discordId ?? destination.webhookUrlMasked}
        </span>
      </p>
      {destination.status === "pending_secret" ? (
        <p className="mt-2 text-[13px] text-mu">
          The webhook URL wasn’t saved completely, so this destination can’t send anything. Please
          add it again.
        </p>
      ) : null}

      {destination.inactiveReason === "webhook_deleted" ? (
        <p className="mt-2 text-[13px] text-wa">
          Turned off: this webhook no longer exists in Discord. Create a new one there, then choose
          Reactivate and Replace URL.
        </p>
      ) : null}

      {!active && atLimit && canWrite && destination.status === "inactive" ? (
        <DisabledNote>Deactivate another destination before reactivating this one.</DisabledNote>
      ) : null}
      {mode === "idle" && action.error ? (
        <div className="mt-3">
          <ErrorLine error={action.error} />
        </div>
      ) : null}

      {mode === "rename" ? (
        <RenameForm
          workspaceId={workspaceId}
          destination={destination}
          onCancel={closeForm}
          onRequestClose={() => guard.attempt(closeForm)}
          onDirtyChange={setFormDirty}
          onSaved={() => {
            closeForm();
            onSuccess("Saved", false);
          }}
        />
      ) : null}
      {mode === "replace" && wide ? (
        <ReplaceUrlForm
          layout="inline"
          workspaceId={workspaceId}
          destination={destination}
          onCancel={closeForm}
          onRequestClose={() => guard.attempt(closeForm)}
          onDirtyChange={setFormDirty}
          onSaved={(saved) => {
            closeForm();
            onReplaced(saved);
          }}
        />
      ) : null}

      {mode === "choose" ? (
        <ChooseRepositories
          workspaceId={workspaceId}
          destination={destination}
          repos={repos}
          destinations={destinations}
          onCancel={closeForm}
          onRequestClose={() => guard.attempt(closeForm)}
          onDirtyChange={setFormDirty}
          onSavingChange={setSaving}
          onSaved={(message) => {
            closeForm();
            onSuccess(message, false);
          }}
        />
      ) : (
        <DestinationRepositories
          repos={usedBy}
          anyRegistered={repos.length > 0}
          canChoose={canWrite && active}
          chooseRef={chooseRef}
          onChoose={() => openMode("choose")}
        />
      )}

      {canWrite && active && !wide ? (
        <Dialog
          variant="sheet"
          open={mode === "replace"}
          onRequestClose={() => guard.attempt(closeForm)}
          labelledBy={sheetHeadingId}
          initialFocus={sheetInputRef}
          returnFocus={replaceRef}
          fallbackFocus={headingRef}
          onClosed={() => setSheetMounted(false)}
        >
          {sheetMounted ? (
            <ReplaceUrlForm
              key={sheetSession}
              layout="sheet"
              headingId={sheetHeadingId}
              inputRef={sheetInputRef}
              workspaceId={workspaceId}
              destination={destination}
              onCancel={closeForm}
              onRequestClose={() => guard.attempt(closeForm)}
              onDirtyChange={setFormDirty}
              onSaved={(saved) => {
                closeForm();
                onReplaced(saved);
              }}
            />
          ) : null}
        </Dialog>
      ) : null}
      {guard.asking ? (
        <DiscardChangesDialog guard={guard} subject={destination.displayName} />
      ) : null}
      {canWrite ? (
        <ConfirmDialog
          open={mode === "deactivate"}
          title={`Deactivate ${destination.displayName}?`}
          confirmLabel="Deactivate"
          destructive
          busy={action.pending || finishing}
          returnFocus={deactivateRef}
          fallbackFocus={headingRef}
          onCancel={() => {
            action.reset();
            setMode("idle");
          }}
          onConfirm={() => void setActive(false)}
        >
          {activeUsers.length > 0 ? (
            <>
              <p>
                These repositories will stop sending notifications until you assign another
                destination:
              </p>
              <ul className="mt-2">
                {activeUsers.map((r) => (
                  <li key={r.repoId} className="border-b border-ru py-1.5 font-mono text-[12px]">
                    {r.fullName}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>No active repository uses this destination.</p>
          )}
          {action.error ? (
            <p className="mt-3 text-[13px] text-er">{describeError(action.error)}</p>
          ) : null}
        </ConfirmDialog>
      ) : null}
    </section>
  );
}

interface InlineFormProps {
  workspaceId: string;
  destination: DestinationDto;
  /** Explicit Cancel: discards without asking. */
  onCancel: () => void;
  /** Esc: may ask about unsaved changes first. */
  onRequestClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onSaved: () => void;
}

function RenameForm({
  workspaceId,
  destination,
  onCancel,
  onRequestClose,
  onDirtyChange,
  onSaved,
}: InlineFormProps) {
  const api = useApi();
  const invalidate = useInvalidateWorkspace(workspaceId);
  const action = useAction();
  const id = useId();
  const [name, setName] = useState(destination.displayName);
  const trimmed = name.trim();
  const dirty = name !== destination.displayName;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const result = await action.run(() =>
      api.updateDestination(workspaceId, destination.destinationId, { displayName: trimmed }),
    );
    if (result.ok) {
      await invalidate();
      onSaved();
    }
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={escapeTo(onRequestClose)}
      className="mt-4 flex max-w-155 flex-col gap-4 border-l-3 border-l-ac bg-sf p-4"
    >
      <Field label="Name" htmlFor={id}>
        <input
          id={id}
          // Opened by an explicit Rename action, so focus goes to the field.
          autoFocus
          className="input"
          value={name}
          maxLength={REQUEST_LIMITS.displayNameMax}
          onChange={(e) => setName(e.target.value)}
          required
        />
      </Field>
      {action.error ? <ErrorLine error={action.error} /> : null}
      <div className="flex gap-4">
        <Button
          type="submit"
          pending={action.pending}
          disabled={
            !action.pending && (trimmed.length === 0 || trimmed === destination.displayName)
          }
        >
          Save name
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
  );
}

function ReplaceUrlForm({
  layout,
  headingId,
  inputRef,
  workspaceId,
  destination,
  onCancel,
  onRequestClose,
  onDirtyChange,
  onSaved,
}: Omit<InlineFormProps, "onSaved"> & {
  onSaved: (saved: SavedDestinationDto) => void;
  layout: "inline" | "sheet";
  /** Sheet only: names the dialog. */
  headingId?: string;
  /** Sheet only: the dialog focuses the field when it opens. */
  inputRef?: RefObject<HTMLInputElement | null>;
}) {
  const api = useApi();
  const invalidate = useInvalidateWorkspace(workspaceId);
  const action = useAction();
  const id = useId();
  const [url, setUrl] = useState("");
  const [useSyncro, setUseSyncro] = useState(true);
  const dirty = url !== "";
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  const urlError =
    action.error instanceof ApiError && action.error.code === "invalid_webhook_url"
      ? describeError(action.error)
      : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const webhookUrl = url.trim();
    // Clear the secret from component state before the request settles.
    setUrl("");
    const result = await action.run(() =>
      api.replaceWebhook(workspaceId, destination.destinationId, {
        webhookUrl,
        ...appearanceRequest(useSyncro),
      }),
    );
    if (result.ok) {
      await invalidate();
      onSaved(result.value);
    }
  }

  const sheet = layout === "sheet";
  const actions = [
    <Button
      key="save"
      type="submit"
      pending={action.pending}
      disabled={!action.pending && url.trim().length === 0}
    >
      Save new URL
    </Button>,
    <button
      key="cancel"
      type="button"
      className="text-action tap-target"
      onClick={onCancel}
      disabled={action.pending}
    >
      Cancel
    </button>,
  ];

  const form = (
    <form
      onSubmit={submit}
      onKeyDown={escapeTo(onRequestClose)}
      className={
        sheet
          ? "flex flex-1 flex-col gap-5"
          : "mt-4 flex max-w-155 flex-col gap-4 border-l-3 border-l-ac bg-sf p-4"
      }
      autoComplete="off"
    >
      {sheet ? (
        <div>
          <p className="label">{destination.displayName} · Discord</p>
          <h2 id={headingId} className="font-serif text-[30px] leading-tight">
            Replace webhook URL
          </h2>
        </div>
      ) : null}
      <div>
        <p className="label">Current URL · masked</p>
        <p className="break-all font-mono text-[12px]">{destination.webhookUrlMasked}</p>
        <p className="text-[12px] text-mu">Syncro never shows the full URL again.</p>
      </div>
      <WebhookSteps replacing />
      <WebhookUrlInput
        id={id}
        label="New webhook URL"
        value={url}
        onChange={setUrl}
        error={urlError}
        autoFocus={!sheet}
        inputRef={inputRef}
      />
      <AppearanceChoice checked={useSyncro} onChange={setUseSyncro} disabled={action.pending} />
      {action.error && !urlError ? <ErrorLine error={action.error} /> : null}
      {sheet ? (
        // Pinned to the bottom of the sheet; Cancel first, as on the board.
        <div className="mt-auto flex items-center gap-5 border-t border-ru pt-4">
          {[...actions].reverse()}
        </div>
      ) : (
        <div className="flex gap-4">{actions}</div>
      )}
    </form>
  );

  if (!sheet) return form;
  return (
    <div className="flex min-h-full flex-col px-5 pt-5 pb-6">
      <div className="mb-6">
        <Wordmark compact />
      </div>
      {form}
    </div>
  );
}
