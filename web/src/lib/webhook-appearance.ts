/** Saving a webhook: what is asked of the server about its name and picture, and how its answer reads. */

import type { SavedDestinationDto } from "@contracts";

/** The part of the request that says so when the webhook must stay as it is. */
export function appearanceRequest(useSyncro: boolean): { keepAppearance?: true } {
  return useSyncro ? {} : { keepAppearance: true };
}

/** What Syncro did in Discord, to go with "saved". Failures have a notice of their own. */
export function savedDetail(saved: SavedDestinationDto): string | undefined {
  const done: string[] = [];
  if (saved.welcome === "sent") done.push("Syncro has posted a welcome message in your channel.");
  if (saved.appearance === "set") done.push("Messages will appear as Syncro, with its logo.");
  if (saved.appearance === "kept") {
    done.push("Your webhook already had a picture, so its name and picture stay as they are.");
  }
  return done.length > 0 ? done.join(" ") : undefined;
}

/** Whether something in Discord did not work, although the destination is saved. */
export function hasWebhookProblem(saved: SavedDestinationDto): boolean {
  return saved.welcome === "failed" || saved.appearance === "failed";
}
