import type { GitHubCommit } from "../types/github.types";

/**
 * The commits of a push that a message and the activity history report.
 *
 * GitHub marks a commit as not distinct when it was already pushed to another
 * branch, so a merge does not repeat commits the team has seen. After a
 * fast-forward merge no commit is distinct; the update to this branch is still
 * news, so all of them are reported.
 */
export function announcedCommits(commits: GitHubCommit[]): GitHubCommit[] {
  const distinct = commits.filter((c) => c.distinct);
  return distinct.length > 0 ? distinct : commits;
}
