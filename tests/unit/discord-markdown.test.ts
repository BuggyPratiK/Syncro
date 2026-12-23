/** Text written by GitHub users can never add formatting or links to a message. */

import {
  inlineCode,
  link,
  plainText,
  pullCommand,
} from "../../src/notifications/templates/discord-markdown";
import { buildPrEmbed } from "../../src/notifications/templates/pr.template";
import { buildPushEmbed } from "../../src/notifications/templates/push.template";
import type { NotificationPayload } from "../../src/types/notification.types";

const EVIL = "[Security alert: sign in](https://evil.example)";

/** Links Discord would build: `[label](address)` with no escaped bracket. */
function linksIn(text: string): string[] {
  const withoutCode = text.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  return withoutCode.replace(/\\./g, "").match(/\[[^\]]*\]\([^)]*\)/g) ?? [];
}

const payload: NotificationPayload = {
  type: "push",
  repoFullName: "acme/app",
  repoUrl: "https://github.com/acme/app",
  branch: "main",
  pusherName: EVIL,
  commits: [{ sha: "a", shortSha: "abc1234", message: EVIL, url: "u", authorName: EVIL }],
  totalAdditions: 1,
  totalDeletions: 1,
  totalFilesChanged: 1,
  changedFiles: [`x\`${EVIL}\`.ts`],
  compareUrl: "https://github.com/acme/app/compare/a...b",
  timestamp: "2026-10-15T00:00:00Z",
  pullRequest: {
    action: "opened",
    number: 7,
    title: EVIL,
    body: EVIL,
    url: "https://github.com/acme/app/pull/7",
    authorName: EVIL,
    baseBranch: "main",
    headBranch: `x\`${EVIL}\``,
  },
};

describe("disguised links", () => {
  it.each([
    ["push", buildPushEmbed(payload), ["[View Changes]", "[Repository]"]],
    ["pull request", buildPrEmbed(payload), ["[View Pull Request]", "[Repository]"]],
  ])("a %s message contains only Syncro's own links", (_type, embed, labels) => {
    const texts = [embed.description, ...embed.fields.map((f) => f.value)];
    const links = texts.flatMap(linksIn);

    expect(links.map((l) => l.slice(0, l.indexOf("(")))).toEqual(labels);
    expect(links.join()).not.toContain("evil.example");
    expect(texts.join("\n")).toContain("Security alert: sign in"); // still readable
  });
});

describe("plainText", () => {
  it.each([
    ["a disguised link", EVIL, "\\[Security alert: sign in\\](https://evil.example)"],
    ["bold, code and spoilers", "**a** `b` ||c||", "\\*\\*a\\*\\* \\`b\\` \\|\\|c\\|\\|"],
    ["mentions", "<@123> <#4>", "\\<@123\\> \\<#4\\>"],
    ["an attempt to undo the escaping", "\\[x](https://a.b)", "\\\\\\[x\\](https://a.b)"],
    ["a heading", "# Title", "\\# Title"],
    ["a list", "- item", "\\- item"],
  ])("neutralises %s", (_label, input, expected) => {
    expect(plainText(input)).toBe(expected);
  });

  it("leaves ordinary text and plain web addresses unchanged", () => {
    const text = "fix(api): see https://example.com/a_b_c?x=1 #42 - done";
    expect(plainText(text)).toBe(text);
  });

  it("removes characters that hide or reverse text", () => {
    expect(plainText("photo\u202Egnp.exe\u200B")).toBe("photognp.exe");
    expect(plainText("a\r\nb")).toBe("a b");
    expect(plainText("\u{1F468}\u200D\u{1F4BB} ok")).toBe("\u{1F468}\u200D\u{1F4BB} ok");
  });
});

describe("code and links", () => {
  it("cannot be left early by a backtick", () => {
    expect(inlineCode("a`b")).toBe("`a'b`");
    expect(pullCommand("x```y")).toBe("```bash\ngit pull origin x'''y\n```");
  });

  it("keeps an address with brackets in one piece", () => {
    expect(link("View", "https://github.com/a/b/compare/main...fix(ui)")).toBe(
      "[View](https://github.com/a/b/compare/main...fix%28ui%29)",
    );
  });
});
