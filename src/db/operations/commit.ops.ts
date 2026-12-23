/**
 * DynamoDB operations for commit record items.
 */

import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb } from "../client";
import { tableName, keys } from "../table";
import { CommitItem } from "../../types/dynamodb.types";
import { EnrichedCommit } from "../../types/github.types";
import { HISTORY_RETENTION_DAYS, RELAY } from "../../contracts/constants";
import { attemptTimeoutMs, type Deadline } from "../../utils/deadline";
import { clip, shortSha, ttlInDays } from "../../utils/format";
import { logger } from "../../utils/logger";

// DynamoDB refuses items over 400 KB. A commit can touch thousands of files and
// its message has no size limit, so both are cut well below that.
const MAX_STORED_MESSAGE_CHARS = 10_000;
const MAX_STORED_FILES = 300;
const MAX_STORED_FILES_BYTES = 100_000;

/** Commits written at the same time; a push can contain up to 2,048. */
const WRITE_GROUP_SIZE = 25;

/** The first file paths that fit; `files_changed` keeps the real total. */
function storedFiles(paths: string[]): string[] {
  const kept: string[] = [];
  let bytes = 0;
  for (const path of paths.slice(0, MAX_STORED_FILES)) {
    bytes += Buffer.byteLength(path, "utf8");
    if (bytes > MAX_STORED_FILES_BYTES) break;
    kept.push(path);
  }
  return kept;
}

/**
 * Persists an enriched commit record to DynamoDB. The author's email address is
 * left out on purpose: nothing uses it, and it is personal data.
 */
export async function saveCommit(
  githubRepoId: string,
  deliveryId: string,
  branch: string,
  commit: EnrichedCommit,
  workspaceId?: string,
): Promise<void> {
  const item: CommitItem = {
    ...keys.commit(githubRepoId, deliveryId, commit.id),
    delivery_id: deliveryId,
    sha: commit.id,
    short_sha: shortSha(commit.id),
    message: clip(commit.message, MAX_STORED_MESSAGE_CHARS),
    author_name: commit.author.name,
    branch,
    additions: commit.additions,
    deletions: commit.deletions,
    files_changed: commit.changedFiles,
    changed_files: storedFiles(commit.allChangedFiles),
    github_url: commit.url,
    committed_at: commit.timestamp,
    ttl: ttlInDays(HISTORY_RETENTION_DAYS),
    ...(workspaceId ? { workspace_id: workspaceId } : {}),
  };

  await ddb.send(new PutCommand({ TableName: tableName(), Item: item }));
}

/**
 * Saves a push's commits in small groups. Best effort: the notification matters
 * more than this record, so failures are logged and never thrown, and saving
 * stops when the invocation is running out of time.
 */
export async function saveCommits(
  githubRepoId: string,
  deliveryId: string,
  branch: string,
  commits: EnrichedCommit[],
  workspaceId: string,
  deadline?: Deadline,
): Promise<void> {
  let saved = 0;
  let firstError: string | undefined;

  for (let i = 0; i < commits.length; i += WRITE_GROUP_SIZE) {
    if (attemptTimeoutMs(deadline, 1, RELAY.deadlineSafetyReserveMs) === 0) {
      firstError ??= "out of time";
      break;
    }
    const results = await Promise.allSettled(
      commits.slice(i, i + WRITE_GROUP_SIZE).map((commit) => saveCommit(githubRepoId, deliveryId, branch, commit, workspaceId)),
    );
    for (const result of results) {
      if (result.status === "fulfilled") saved += 1;
      else firstError ??= result.reason instanceof Error ? result.reason.name : "unknown";
    }
  }

  if (saved < commits.length) {
    logger.warn("Some commits were not saved", { deliveryId, saved, total: commits.length, reason: firstError });
  }
}
