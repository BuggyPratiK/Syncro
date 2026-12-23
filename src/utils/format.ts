/**
 * Formatting utilities for notification messages and display values.
 */

import { stripHiddenCharacters } from "../contracts/hidden-characters";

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

/** An unclosed comment hides everything after it, as it does on GitHub. */
const HTML_COMMENT = /<!--[\s\S]*?(?:-->|$)/g;
const HAS_WORDS = /[\p{L}\p{N}\p{Extended_Pictographic}]/u;
const HEADING = /^#{1,6}\s/;

/**
 * First line of a Markdown text that says something, or undefined if none does.
 * Skips blank lines, dividers and the comments that pull request templates use
 * for instructions, which GitHub does not show either. A heading such as
 * "## Summary" says little, so it is used only when there is no other text.
 */
export function firstTextLine(markdown: string): string | undefined {
  const lines = markdown
    .replace(HTML_COMMENT, "")
    .split(/\r?\n/)
    .map((line) => stripHiddenCharacters(line).trim())
    .filter((line) => HAS_WORDS.test(line));
  return lines.find((line) => !HEADING.test(line)) ?? lines[0];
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
 * DynamoDB expiry time (Unix seconds) for an item that should live `days` days.
 */
export function ttlInDays(days: number): number {
  return Math.floor(Date.now() / 1000) + days * 24 * 60 * 60;
}
