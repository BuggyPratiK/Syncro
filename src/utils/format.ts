/**
 * Formatting utilities for notification messages and display values.
 */

export function shortSha(sha: string): string {
  return sha.substring(0, 7);
}

/** Shortens text to at most `maxLength` characters, ending in "..." when cut. */
export function clip(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  if (maxLength <= 3) return ".".repeat(maxLength);
  // An emoji is two characters long; never keep only its first half.
  return text.slice(0, maxLength - 3).replace(/[\uD800-\uDBFF]$/, "") + "...";
}

export function truncateMessage(message: string, maxLength = 72): string {
  return clip(message.split("\n")[0] ?? message, maxLength);
}

export function branchFromRef(ref: string): string {
  return ref.replace("refs/heads/", "").replace("refs/tags/", "");
}

export function formatDiff(additions: number, deletions: number): string {
  return `+${additions} / -${deletions}`;
}

export function formatTimestamp(isoString: string): string {
  return new Date(isoString).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/**
 * Generates a 30-day TTL Unix timestamp for DynamoDB item expiry.
 */
export function ttlInDays(days = 30): number {
  return Math.floor(Date.now() / 1000) + days * 24 * 60 * 60;
}
