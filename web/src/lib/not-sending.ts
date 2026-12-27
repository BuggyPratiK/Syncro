import type { DestinationDto, RepoDto } from "@contracts";

/** `none`: no destination is assigned. `inactive`: the assigned one can't receive messages. */
export type NotSendingReason = "none" | "inactive";

/**
 * Why an active repository sends nothing. Null when it sends, or when it is
 * paused (the Paused status already says so).
 */
export function notSending(
  repo: Pick<RepoDto, "isActive" | "destinationId">,
  destinations: DestinationDto[],
): NotSendingReason | null {
  if (!repo.isActive) return null;
  const destination = destinations.find((d) => d.destinationId === repo.destinationId);
  if (!destination) return "none";
  return destination.status === "active" ? null : "inactive";
}
