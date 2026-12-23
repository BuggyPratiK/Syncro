/**
 * Every message stays within Discord's limits, even with the longest values
 * GitHub allows. Discord rejects the whole message otherwise.
 */

import {
  EMBED_LIMITS,
  fitEmbed,
  joinLinks,
  pathLabel,
  type DiscordEmbed,
} from "../../src/notifications/templates/discord-embed";
import { buildPrEmbed } from "../../src/notifications/templates/pr.template";
import { buildPushEmbed } from "../../src/notifications/templates/push.template";
import type { NotificationPayload } from "../../src/types/notification.types";

/** GitHub allows 39 characters for an owner, 100 for a repository, 255 for a branch. */
const REPO = `${"o".repeat(39)}/${"r".repeat(100)}`;
const BRANCH = "b".repeat(255);
const REPO_URL = `https://github.com/${REPO}`;

function expectWithinLimits(embed: DiscordEmbed): void {
  const parts = [embed.title, embed.description, embed.footer.text];
  expect(embed.title.length).toBeLessThanOrEqual(EMBED_LIMITS.title);
  expect(embed.description.length).toBeLessThanOrEqual(EMBED_LIMITS.description);
  for (const field of embed.fields) {
    expect(field.name.length).toBeLessThanOrEqual(EMBED_LIMITS.fieldName);
    expect(field.value.length).toBeLessThanOrEqual(EMBED_LIMITS.fieldValue);
    parts.push(field.name, field.value);
  }
  expect(parts.join("").length).toBeLessThanOrEqual(EMBED_LIMITS.total);
}

const push: NotificationPayload = {
  type: "push",
  repoFullName: REPO,
  repoUrl: REPO_URL,
  branch: BRANCH,
  pusherName: "p".repeat(39),
  commits: Array.from({ length: 2048 }, (_, i) => ({
    sha: `${i}`,
    shortSha: "abc1234",
    message: "m".repeat(5000),
    url: REPO_URL,
    authorName: "a",
  })),
  totalAdditions: 9_999_999,
  totalDeletions: 9_999_999,
  totalFilesChanged: 9_999_999,
  changedFiles: Array.from({ length: 3000 }, (_, i) => `${"nested/".repeat(500)}File${i}.java`),
  compareUrl: `${REPO_URL}/compare/${"c".repeat(80)}`,
  timestamp: "2026-10-15T00:00:00Z",
};

const pullRequest = (action: string, merged: boolean): NotificationPayload => ({
  ...push,
  type: "pull_request",
  commits: [],
  pullRequest: {
    action,
    merged,
    number: 999_999,
    title: "t".repeat(256),
    body: "x".repeat(65_536),
    url: `${REPO_URL}/pull/999999`,
    authorName: "u".repeat(39),
    baseBranch: BRANCH,
    headBranch: BRANCH,
  },
});

const field = (embed: DiscordEmbed, name: string) =>
  embed.fields.find((f) => f.name.startsWith(name))?.value;

describe("Discord message limits", () => {
  it("holds for the longest possible push", () => {
    const embed = buildPushEmbed(push);

    expectWithinLimits(embed);
    // Shortened paths keep the file name and their closing backtick.
    const files = field(embed, "Files Changed")!.split("\n");
    expect(files).toHaveLength(7);
    expect(files[0]).toMatch(/^`\.\.\..*File0\.java`$/);
    expect(files[6]).toBe("*...and 2994 more*");
    expect(field(embed, "Links")).toContain(`[Repository](${REPO_URL})`);
  });

  it.each([
    ["opened", false],
    ["closed", false],
    ["closed", true],
    ["reopened", false],
  ])("holds for the longest possible pull request (%s, merged: %s)", (action, merged) => {
    const embed = buildPrEmbed(pullRequest(action, merged));

    expectWithinLimits(embed);
    expect(embed.title.endsWith(REPO)).toBe(true);
    expect(field(embed, "Links")).toContain(`[View Pull Request](${REPO_URL}/pull/999999)`);
  });

  it("never shortens a branch inside a command to copy", () => {
    const command = `git pull origin ${BRANCH}\n`;
    expect(field(buildPushEmbed(push), "Sync your repo")).toContain(command);
    expect(field(buildPrEmbed(pullRequest("closed", true)), "Sync your local")).toContain(command);
  });
});

describe("pathLabel", () => {
  it("keeps short paths and the end of long ones", () => {
    expect(pathLabel("src/a.ts")).toBe("src/a.ts");
    const long = pathLabel(`${"x/".repeat(200)}a.ts`);
    expect(long).toHaveLength(150);
    expect(long.endsWith("x/a.ts")).toBe(true);
  });

  it("never leaves half an emoji behind", () => {
    const cut = pathLabel(`${"x".repeat(50)}\u{1F680}${"y".repeat(146)}`);
    expect(cut).toBe(`...${"y".repeat(146)}`);
  });
});

describe("joinLinks", () => {
  it("leaves out a link that does not fit instead of cutting it", () => {
    const tooLong = `[Changes](https://github.com/${"x".repeat(1100)})`;
    expect(joinLinks([tooLong, "[Repository](https://github.com/a/b)"])).toBe(
      "[Repository](https://github.com/a/b)",
    );
  });
});

describe("fitEmbed", () => {
  const base: DiscordEmbed = {
    title: "t",
    description: "d",
    color: 1,
    fields: [],
    footer: { text: "f" },
    timestamp: "2026-10-15T00:00:00Z",
    url: "https://github.com/a/b",
  };

  it("does not change a message that fits", () => {
    const embed = { ...base, fields: [{ name: "n", value: "v", inline: true }] };
    expect(fitEmbed(embed)).toEqual(embed);
  });

  it("shortens every part that is too long, including the combined length", () => {
    const fields = Array.from({ length: 5 }, () => ({
      name: "n".repeat(300),
      value: "v".repeat(2000),
    }));
    const long = "x".repeat(9000);
    expectWithinLimits(
      fitEmbed({ ...base, title: long, description: long, footer: { text: long }, fields }),
    );
  });
});
