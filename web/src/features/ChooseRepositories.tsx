/**
 * Chooses which repositories send to a destination. A repository has at most
 * one destination, so ticking one that is assigned elsewhere moves it, and
 * unticking one leaves it without a destination. Every row says what it will
 * do before anything is saved.
 *
 * The API changes one repository per request. They are saved one after
 * another; what fails stays selected, so saving again retries only that.
 */

import type { DestinationDto, RepoDto } from "@contracts";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useApi } from "../api/api-context";
import { ApiError, describeError } from "../api/errors";
import { useInvalidateWorkspace } from "../api/queries";
import { Button } from "../components/Button";
import { ErrorLine, RollingNumber } from "../components/ui";
import { escapeTo } from "../lib/escape-to";
import { plural } from "../lib/format";
import { byName, REPOSITORY_GRID } from "../lib/repository-list";
import { useAction } from "../lib/use-action";

/** Refusals that would repeat for every remaining repository. */
const STOP_CODES: readonly string[] = [
  "rate_limited",
  "rate_limit_unavailable",
  "destination_not_active",
  "unauthenticated",
  "forbidden",
  "network_error",
];

function repositories(count: number): string {
  return plural(count, "repository", "repositories");
}

export function ChooseRepositories({
  workspaceId,
  destination,
  repos,
  destinations,
  onCancel,
  onRequestClose,
  onDirtyChange,
  onSavingChange,
  onSaved,
}: {
  workspaceId: string;
  destination: DestinationDto;
  /** Every registered repository, whatever its destination. */
  repos: RepoDto[];
  destinations: DestinationDto[];
  /** Explicit Cancel: discards without asking. */
  onCancel: () => void;
  /** Esc: may ask about unsaved changes first. */
  onRequestClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
  /** Saving many takes seconds; nothing should replace the form meanwhile. */
  onSavingChange: (saving: boolean) => void;
  /** After the server confirmed every change and the lists were read again. */
  onSaved: (message: string) => void;
}) {
  const api = useApi();
  const invalidate = useInvalidateWorkspace(workspaceId);
  const action = useAction();
  const headingId = useId();
  const here = destination.destinationId;
  const [chosen, setChosen] = useState<Set<string>>(
    () => new Set(repos.filter((r) => r.destinationId === here).map((r) => r.repoId)),
  );
  const [failures, setFailures] = useState<Record<string, string>>({});
  const [stopError, setStopError] = useState<unknown>(null);
  const [progress, setProgress] = useState<{ saved: number; total: number } | null>(null);

  // Compared with the lists as they are now, so a saved change stops counting
  // even when a later one failed.
  const changes = repos.filter((r) => chosen.has(r.repoId) !== (r.destinationId === here));
  const stopping = changes.filter((r) => r.isActive && !chosen.has(r.repoId)).length;
  const dirty = changes.length > 0;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);
  useEffect(() => {
    onSavingChange(action.pending);
    return () => onSavingChange(false);
  }, [action.pending, onSavingChange]);

  function toggle(repoId: string) {
    setProgress(null);
    setChosen((prev) => {
      const next = new Set(prev);
      if (!next.delete(repoId)) next.add(repoId);
      return next;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!dirty || action.pending) return;
    const total = changes.length;
    const added = changes.filter((r) => chosen.has(r.repoId)).length;
    const failed: Record<string, string> = {};
    let stopped: unknown = null;
    let saved = 0;
    setFailures({});
    setStopError(null);
    setProgress({ saved, total });
    await action.run(async () => {
      for (const repo of changes) {
        try {
          await api.updateRepo(workspaceId, repo.repoId, {
            destinationId: chosen.has(repo.repoId) ? here : null,
          });
          saved += 1;
          setProgress({ saved, total });
        } catch (error) {
          if (error instanceof ApiError && STOP_CODES.includes(error.code)) {
            stopped = error;
            break;
          }
          failed[repo.repoId] = describeError(error);
        }
      }
      await invalidate();
    });
    if (saved === total) {
      onSaved(
        added === total
          ? `${repositories(added)} added to ${destination.displayName}`
          : added === 0
            ? `${repositories(total)} removed from ${destination.displayName}`
            : "Repositories saved",
      );
      return;
    }
    setFailures(failed);
    setStopError(stopped);
  }

  function noteFor(repo: RepoDto): string {
    const ticked = chosen.has(repo.repoId);
    const other = destinations.find((d) => d.destinationId === repo.destinationId);
    let note: string;
    if (repo.destinationId === here) note = ticked ? "Assigned here" : "Will have no destination";
    else if (other)
      note = ticked ? `Will move here from ${other.displayName}` : `Assigned to ${other.displayName}`;
    else note = ticked ? "Will be assigned here" : "No destination";
    return repo.isActive ? note : `${note} · Paused`;
  }

  let status = "";
  if (action.pending && progress) {
    status = `Saving: ${progress.saved} of ${progress.total} done`;
  } else if (progress) {
    status = `${progress.saved} of ${progress.total} saved`;
  } else if (dirty) {
    status = plural(changes.length, "change");
    if (stopping > 0) status += ` · ${repositories(stopping)} will stop sending`;
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={escapeTo(() => {
        if (!action.pending) onRequestClose();
      })}
      aria-labelledby={headingId}
      className="mt-5 border-l-3 border-l-ac bg-sf p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-ru pb-2 text-[13px]">
        <h3 id={headingId}>Choose which repositories send to {destination.displayName}</h3>
        <span className="text-mu tabular-nums">
          <RollingNumber value={chosen.size} /> of {repos.length} selected
        </span>
      </div>
      <ul className={REPOSITORY_GRID}>
        {[...repos].sort(byName).map((repo, i) => {
          const removing = repo.destinationId === here && !chosen.has(repo.repoId);
          return (
            <li key={repo.repoId} className="border-b border-ru">
              {/* The second line is always there, so ticking moves nothing. */}
              <label className="flex cursor-pointer items-start gap-3 py-2">
                <input
                  type="checkbox"
                  // Opened by an explicit action, so focus goes to the list.
                  autoFocus={i === 0}
                  className="mt-0.5 shrink-0"
                  checked={chosen.has(repo.repoId)}
                  disabled={action.pending}
                  onChange={() => toggle(repo.repoId)}
                />
                <span className="min-w-0">
                  <span className="block font-mono text-[12px] wrap-anywhere">{repo.fullName}</span>{" "}
                  <span
                    className={`block text-[12px] wrap-anywhere ${removing ? "text-wa" : "text-mu"}`}
                  >
                    {noteFor(repo)}
                  </span>
                </span>
              </label>
              {failures[repo.repoId] ? (
                <p role="alert" className="pb-2 pl-7 text-[12px] text-er">
                  {failures[repo.repoId]}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      {stopError ? (
        <div className="mt-4">
          <ErrorLine error={stopError} />
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" pending={action.pending} disabled={!action.pending && !dirty}>
          Save repositories
        </Button>
        <button
          type="button"
          className="text-action tap-target"
          onClick={onCancel}
          disabled={action.pending}
        >
          Cancel
        </button>
        {/* Its own line on phones, kept while empty, so ticking moves nothing. */}
        <span
          role="status"
          className="min-h-5 basis-full text-[13px] text-mu tabular-nums sm:basis-auto"
        >
          {status}
        </span>
      </div>
    </form>
  );
}
