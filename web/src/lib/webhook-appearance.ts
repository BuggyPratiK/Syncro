/** The webhook's name and picture: what is asked of the server, and how its answer reads. */

import type { SavedDestinationDto } from "@contracts";

/** The part of the request that says so when the webhook must stay as it is. */
export function appearanceRequest(useSyncro: boolean): { keepAppearance?: true } {
  return useSyncro ? {} : { keepAppearance: true };
}

/** What became of the name and picture, to go with "saved". A failure has a line of its own. */
export function appearanceDetail(saved: SavedDestinationDto): string | undefined {
  if (saved.appearance === "set") return "Messages will appear as Syncro, with its logo.";
  if (saved.appearance === "kept") {
    return "Your webhook already had a picture, so its name and picture stay as they are.";
  }
  return undefined;
}
