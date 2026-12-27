/**
 * Shown where a destination's name would be when an active repository sends
 * nothing. It offers the shortest way out, so nobody has to work out that an
 * existing destination can be reused:
 * - no destination assigned: send to the only active one, or choose among them;
 * - assigned one switched off: switch it on again;
 * - otherwise a link to Destinations, where the rest is solved.
 *
 * Choosing from the list needs a separate Save: arrow keys on a closed select
 * change its value in some browsers, which must not write anything by itself.
 */

import { WORKSPACE_LIMITS, type DestinationDto, type RepoDto } from "@contracts";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useApi } from "../api/api-context";
import { describeError } from "../api/errors";
import { useInvalidateWorkspace } from "../api/queries";
import { Button } from "../components/Button";
import { BellSlashMark } from "../components/icons";
import { Select } from "../components/ui";
import type { NotSendingReason } from "../lib/not-sending";
import { useAction } from "../lib/use-action";
import { ADD_DESTINATION_STATE } from "../pages/destinations-state";
import { PATHS } from "../paths";

export function MissingDestination({
  workspaceId,
  repo,
  reason,
  destinations,
  canFix,
  drawn,
  onFixed,
}: {
  workspaceId: string;
  repo: RepoDto;
  reason: NotSendingReason;
  destinations: DestinationDto[];
  /** False for members who can't write, and while the repository is being edited. */
  canFix: boolean;
  /** Draws the bell's slash once: a confirmed save just stopped the messages. */
  drawn: boolean;
  /** After the server confirmed the write and the lists were read again. */
  onFixed: (message: string) => void;
}) {
  const api = useApi();
  const invalidate = useInvalidateWorkspace(workspaceId);
  const action = useAction();
  const [chosenId, setChosenId] = useState("");

  const active = destinations.filter((d) => d.status === "active");
  const assigned = destinations.find((d) => d.destinationId === repo.destinationId);

  async function assign(destination: DestinationDto) {
    const result = await action.run(async () => {
      await api.updateRepo(workspaceId, repo.repoId, { destinationId: destination.destinationId });
      await invalidate();
    });
    if (result.ok) onFixed(`${repo.fullName} now sends to ${destination.displayName}`);
  }

  async function reactivate(destination: DestinationDto) {
    const result = await action.run(async () => {
      await api.updateDestination(workspaceId, destination.destinationId, { isActive: true });
      await invalidate();
    });
    if (result.ok) onFixed(`${destination.displayName} reactivated`);
  }

  let fix: ReactNode;
  if (reason === "inactive") {
    // Reactivating is not enough when the webhook is gone from Discord, and
    // not possible at the limit or while the URL was never saved.
    const canReactivate =
      assigned?.status === "inactive" &&
      assigned.inactiveReason !== "webhook_deleted" &&
      active.length < WORKSPACE_LIMITS.activeDestinations;
    fix = canReactivate ? (
      <Button
        variant="text"
        className="tap-target"
        pending={action.pending}
        onClick={() => void reactivate(assigned)}
      >
        Reactivate {assigned.displayName}
      </Button>
    ) : (
      <Link className="text-action tap-target" to={PATHS.destinations}>
        Open Destinations
      </Link>
    );
  } else if (active.length === 1) {
    fix = (
      <Button
        variant="text"
        className="tap-target"
        pending={action.pending}
        onClick={() => void assign(active[0])}
      >
        Send to {active[0].displayName}
      </Button>
    );
  } else if (active.length > 1) {
    const chosen = active.find((d) => d.destinationId === chosenId);
    fix = (
      <>
        <Select
          aria-label={`Destination for ${repo.fullName}`}
          className="sm:py-1 sm:text-[13px]"
          value={chosenId}
          onChange={(event) => setChosenId(event.target.value)}
          disabled={action.pending}
        >
          <option value="">Choose destination</option>
          {active.map((d) => (
            <option key={d.destinationId} value={d.destinationId}>
              {d.displayName}
            </option>
          ))}
        </Select>
        {chosen ? (
          <Button
            variant="text"
            className="tap-target"
            pending={action.pending}
            onClick={() => void assign(chosen)}
          >
            Save
          </Button>
        ) : null}
      </>
    );
  } else {
    fix = (
      <Link
        className="text-action tap-target"
        to={PATHS.destinations}
        state={destinations.length === 0 ? ADD_DESTINATION_STATE : undefined}
      >
        {destinations.length === 0 ? "Add a destination" : "Open Destinations"}
      </Link>
    );
  }

  return (
    <span className="block text-[13px]">
      <span className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap text-[12.5px] font-medium text-wa">
          <BellSlashMark drawn={drawn} />
          <span>
            {canFix
              ? "Not sending"
              : reason === "none"
                ? "Not sending · no destination"
                : "Not sending · destination inactive"}
          </span>
        </span>
        {canFix ? fix : null}
      </span>
      {action.error ? (
        <span role="alert" className="mt-1 block text-[12px] text-er">
          {describeError(action.error)}
        </span>
      ) : null}
    </span>
  );
}
