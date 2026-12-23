/**
 * Discord embed shape and size limits, shared by all message templates.
 *
 * Discord rejects the whole message when any limit is passed, and a rejected
 * message is not retried, so the notification would be lost. Templates shorten
 * long values where they build them, which keeps formatting such as closing
 * backticks intact. `fitEmbed` is the final guarantee for every message.
 *
 * Limits: https://discord.com/developers/docs/resources/message#embed-object-embed-limits
 */

import { clip } from "../../utils/format";

export interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

export interface DiscordEmbed {
  title: string;
  description: string;
  color: number;
  fields: DiscordEmbedField[];
  footer: { text: string };
  timestamp: string;
  url: string;
}

export const EMBED_LIMITS = {
  title: 256,
  description: 4096,
  fieldName: 256,
  fieldValue: 1024,
  footer: 2048,
  /** Title, description, field names, field values and footer combined. */
  total: 6000,
} as const;

/** Longest branch name shown in a title; two of Discord's limits depend on it. */
const MAX_BRANCH_IN_TITLE = 80;

/** Longest path shown; six of them plus a "more" line fit one field. */
const MAX_PATH = 150;

/** A branch name short enough for a title or field name. */
export function branchLabel(branch: string): string {
  return clip(branch, MAX_BRANCH_IN_TITLE);
}

/** A file path shortened from the front, because its end says which file it is. */
export function pathLabel(path: string): string {
  if (path.length <= MAX_PATH) return path;
  // An emoji is two characters long; never start with only its second half.
  return `...${path.slice(3 - MAX_PATH).replace(/^[\uDC00-\uDFFF]/, "")}`;
}

/** Joins links, leaving out any that would not fit: a shortened link is broken. */
export function joinLinks(links: string[]): string {
  const separator = " • ";
  let value = "";
  for (const link of links) {
    const next = value ? value + separator + link : link;
    if (next.length <= EMBED_LIMITS.fieldValue) value = next;
  }
  return value;
}

function totalLength(embed: DiscordEmbed): number {
  return (
    embed.title.length +
    embed.description.length +
    embed.footer.text.length +
    embed.fields.reduce((sum, f) => sum + f.name.length + f.value.length, 0)
  );
}

/** Returns the embed shortened to Discord's limits. */
export function fitEmbed(embed: DiscordEmbed): DiscordEmbed {
  const fitted: DiscordEmbed = {
    ...embed,
    title: clip(embed.title, EMBED_LIMITS.title),
    description: clip(embed.description, EMBED_LIMITS.description),
    footer: { text: clip(embed.footer.text, EMBED_LIMITS.footer) },
    fields: embed.fields.map((f) => ({
      ...f,
      name: clip(f.name, EMBED_LIMITS.fieldName),
      value: clip(f.value, EMBED_LIMITS.fieldValue),
    })),
  };

  // The description is the only part that can be cut without losing a whole
  // field; every field together stays below the total for our templates.
  const excess = totalLength(fitted) - EMBED_LIMITS.total;
  if (excess > 0) {
    fitted.description = clip(fitted.description, Math.max(1, fitted.description.length - excess));
  }
  while (totalLength(fitted) > EMBED_LIMITS.total) fitted.fields.pop();
  return fitted;
}
