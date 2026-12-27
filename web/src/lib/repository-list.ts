/** Layout and order shared by the lists of repositories under a destination. */

import type { RepoDto } from "@contracts";

/** As many columns as fit; one on phones. */
export const REPOSITORY_GRID =
  "grid grid-cols-[repeat(auto-fill,minmax(min(280px,100%),1fr))] gap-x-7";

export function byName(a: RepoDto, b: RepoDto): number {
  return a.fullName.localeCompare(b.fullName);
}
