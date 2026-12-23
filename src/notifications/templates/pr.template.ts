/**
 * Discord embed template for GitHub Pull Request events.
 *
 * Builds a rich Discord embed object isolated from webhook handler logic.
 *
 * Discord Embed API reference:
 * https://discord.com/developers/docs/resources/channel#embed-object
 */

import { NotificationPayload } from "../../types/notification.types";
import { clip, firstTextLine, formatDiff } from "../../utils/format";
import {
  branchLabel,
  fitEmbed,
  joinLinks,
  type DiscordEmbed,
  type DiscordEmbedField,
} from "./discord-embed";
import { inlineCode, link, plainText, pullCommand } from "./discord-markdown";

const DISCORD_COLOR_GREEN = 0x2ea043;
const DISCORD_COLOR_PURPLE = 0x8250df;
const DISCORD_COLOR_RED = 0xf85149;
const DISCORD_COLOR_GRAY = 0x6e7681;

export function buildPrEmbed(payload: NotificationPayload): DiscordEmbed {
  const pr = payload.pullRequest;

  if (!pr) {
    return fitEmbed({
      title: `Pull Request - ${payload.repoFullName}`,
      description: `Pull request activity in **${payload.repoFullName}**`,
      color: DISCORD_COLOR_GREEN,
      fields: [],
      footer: { text: "Syncro • GitHub Notification Bot" },
      timestamp: payload.timestamp,
      url: payload.repoUrl,
    });
  }

  const isMerged = pr.merged === true;
  const isDraft = pr.draft === true;

  let color = DISCORD_COLOR_GREEN;
  let actionTitle = "opened";

  if (isMerged) {
    color = DISCORD_COLOR_PURPLE;
    actionTitle = `merged into ${branchLabel(pr.baseBranch)}`;
  } else if (pr.action === "closed") {
    color = DISCORD_COLOR_RED;
    actionTitle = "closed without merging";
  } else if (pr.action === "reopened") {
    color = DISCORD_COLOR_GREEN;
    actionTitle = "reopened";
  } else if (isDraft) {
    color = DISCORD_COLOR_GRAY;
    actionTitle = "opened as draft";
  }

  const fields: DiscordEmbedField[] = [
    {
      name: "Branches",
      value: `${inlineCode(pr.headBranch)} ➔ ${inlineCode(pr.baseBranch)}`,
      inline: true,
    },
    {
      name: "Changes",
      value: `${formatDiff(payload.totalAdditions, payload.totalDeletions)} • ${payload.totalFilesChanged} file${payload.totalFilesChanged !== 1 ? "s" : ""} changed`,
      inline: true,
    },
  ];

  // Discord rejects the whole message if any field is empty.
  const summary = firstTextLine(pr.body ?? "");
  if (summary) {
    fields.push({
      name: "Description",
      value: plainText(clip(summary, 200)),
      inline: false,
    });
  }

  // Contributor action guidance
  if (isMerged) {
    fields.push({
      name: `Sync your local branch with ${branchLabel(pr.baseBranch)}`,
      value: pullCommand(pr.baseBranch),
      inline: false,
    });
  } else if (pr.action === "opened" || pr.action === "reopened") {
    fields.push({
      name: "Review Required",
      value: `Review the proposed changes before merging into ${inlineCode(pr.baseBranch)}.`,
      inline: false,
    });
  }

  fields.push({
    name: "Links",
    value: joinLinks([link("View Pull Request", pr.url), link("Repository", payload.repoUrl)]),
    inline: false,
  });

  return fitEmbed({
    title: `PR #${pr.number} ${actionTitle} - ${payload.repoFullName}`,
    description: `**${plainText(pr.title)}**\nOpened by **${plainText(pr.authorName)}**`,
    color,
    fields,
    footer: { text: "Syncro • GitHub Notification Bot" },
    timestamp: payload.timestamp,
    url: pr.url,
  });
}
