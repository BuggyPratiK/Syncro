/**
 * The repositories that send to one destination, each a link to its editor.
 * Names drop the owner when all of them share it, so the list reads faster;
 * the heading then says whose they are.
 */

import type { RepoDto } from "@contracts";
import type { RefObject } from "react";
import { Link } from "react-router";
import { plural } from "../lib/format";
import { byName, REPOSITORY_GRID } from "../lib/repository-list";
import { editRepositoryState } from "../pages/repositories-state";
import { PATHS } from "../paths";

/** The owner every repository belongs to, or null when there are several. */
function sharedOwner(repos: RepoDto[]): string | null {
  const owners = new Set(repos.map((r) => r.fullName.split("/")[0]));
  return owners.size === 1 ? [...owners][0]! : null;
}

export function DestinationRepositories({
  repos,
  anyRegistered,
  canChoose,
  chooseRef,
  onChoose,
}: {
  /** Those assigned to this destination. */
  repos: RepoDto[];
  /** Whether the workspace has any repository to choose from. */
  anyRegistered: boolean;
  canChoose: boolean;
  chooseRef: RefObject<HTMLButtonElement | null>;
  onChoose: () => void;
}) {
  const owner = sharedOwner(repos);
  return (
    <div className="mt-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-ru pb-2 text-[13px]">
        <h3 className="text-mu">
          {repos.length === 0 ? (
            "No repositories send here"
          ) : (
            <>
              <span className="label">{plural(repos.length, "repository", "repositories")}</span>
              {owner ? ` in ${owner}` : null}
            </>
          )}
        </h3>
        {!canChoose ? null : anyRegistered ? (
          <button
            ref={chooseRef}
            type="button"
            className="text-action tap-target"
            onClick={onChoose}
          >
            Choose repositories
          </button>
        ) : (
          <Link className="text-action tap-target" to={PATHS.addRepositories}>
            Add repositories
          </Link>
        )}
      </div>
      {repos.length > 0 ? (
        <ul className={REPOSITORY_GRID}>
          {[...repos].sort(byName).map((repo) => (
            <li
              key={repo.repoId}
              className="flex items-baseline justify-between gap-2.5 border-b border-ru"
            >
              {/* The link fills the row, so all of it can be clicked or tapped. */}
              <Link
                to={PATHS.repositories}
                state={editRepositoryState(repo.repoId)}
                className="min-w-0 flex-1 py-3.5 font-mono text-[12px] underline-offset-3 -outline-offset-2 wrap-anywhere hover:underline sm:py-1.75"
              >
                {owner ? repo.fullName.slice(owner.length + 1) : repo.fullName}
              </Link>
              {repo.isActive ? null : <span className="text-[12px] text-mu">Paused</span>}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
