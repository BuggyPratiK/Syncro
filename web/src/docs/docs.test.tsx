/**
 * The docs: every page in web/docs is read and rendered, mistakes that a
 * reader would meet stop the build, drafts stay out of the published site, and
 * the script that runs the theme switch.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  GITHUB_ONBOARDING,
  HISTORY_RETENTION_DAYS,
  RATE_LIMITS,
  RELAY,
  REQUEST_LIMITS,
  WORKSPACE_EVENT_LIMIT,
  WORKSPACE_LIMITS,
} from "@contracts";
import { deliveryStatus, destinationStatus } from "../lib/status";
import { LINKS } from "../links";
import { DOCS_LINKS } from "../paths";
import { DocsLayout } from "./DocsLayout";
import { MENU } from "./menu";
import { DOWNLOADS, PICTURES, readPage, readSite } from "./pages";
import { renderDocs } from "./prerender";

const NAMES = MENU.flatMap((group) => group.pages);

function file(text: string, details = "") {
  return `---\ntitle: A page\ndescription: What it is about.\nupdated: 2026-01-31\n${details}---\n\n${text}\n`;
}

/** A full set of pages, all but the given ones without text. */
function files(texts: Record<string, string> = {}) {
  return { ...Object.fromEntries(NAMES.map((name) => [name, file("")])), ...texts };
}

function show(text: string, others: Record<string, string> = {}, drafts = false) {
  const site = readSite(files({ faq: file(text), ...others }), { drafts });
  render(<DocsLayout site={site} page={site.pages.find((page) => page.name === "faq")!} />);
  return within(screen.getByRole("article"));
}

describe("the pages", () => {
  it("are all readable, with links that lead somewhere", () => {
    const pages = renderDocs({ drafts: true });
    expect(pages.map((page) => page.path)).toEqual(NAMES.map((name) => (name === "index" ? "/docs" : `/docs/${name}`)));
    expect(new Set(pages.map((page) => page.title)).size).toBe(pages.length);
  });

  it("describe themselves within the length search results show", () => {
    for (const page of renderDocs({ drafts: true })) expect(page.description.length, page.path).toBeLessThanOrEqual(160);
  });

  it("are published without any trace of a draft", () => {
    const all = renderDocs({ drafts: true });
    const published = renderDocs({ drafts: false });
    const drafts = all.filter((page) => !published.some((p) => p.path === page.path));
    for (const page of published) {
      expect(page.html).not.toContain("Not written yet");
      for (const draft of drafts) expect(page.html).not.toMatch(new RegExp(`href="${draft.path}["#]`));
    }
  });
});

describe("links from the app", () => {
  it.each(Object.values(DOCS_LINKS))("%s leads to a page and heading that exist", (link) => {
    const [path, id] = link.split("#");
    const page = renderDocs({ drafts: false }).find((p) => p.path === path);
    expect(page).toBeDefined();
    if (id) expect(page!.html).toContain(`id="${id}"`);
  });
});

describe("what the pages say about the app", () => {
  const text = (name: string) => readFileSync(join(import.meta.dirname, `../../docs/${name}.md`), "utf8");

  it("gives the limits the app enforces", () => {
    const page = text("limits");
    const limits: [string, number][] = [
      ["Active repositories", WORKSPACE_LIMITS.activeRepos],
      ["Active destinations", WORKSPACE_LIMITS.activeDestinations],
      ["Saved destinations, including inactive ones", WORKSPACE_LIMITS.totalDestinations],
      ["GitHub accounts and organizations", WORKSPACE_LIMITS.installations],
      ["Events per minute", WORKSPACE_EVENT_LIMIT],
      ["Changes you can make per minute", RATE_LIMITS.write],
      ["GitHub actions per minute, such as loading the repository list", RATE_LIMITS.github],
      ["Days that Activity goes back", HISTORY_RETENTION_DAYS],
      ["Commits with line counts", RELAY.enrichmentCap],
    ];
    for (const [name, value] of limits) expect(page).toContain(`| ${name} | ${value} |`);
  });

  it("uses the status words the app shows", () => {
    const sent = deliveryStatus("processed").label;
    const failed = deliveryStatus("failed").label;
    expect(text("activity")).toContain(`| ${sent} | Discord accepted the message |`);
    expect(text("activity")).toContain(`| ${failed} | `);
    expect(text("no-message")).toContain(`## It says ${sent}, but the channel is empty`);
    expect(text("no-message")).toContain(`## It says ${failed}`);
    expect(text("quick-start")).toContain(`listed there as **${sent}**`);
    for (const status of ["active", "inactive", "pending_secret"] as const) {
      expect(text("destinations")).toContain(`| ${destinationStatus(status).label} | `);
    }
  });

  it("repeats those numbers correctly on other pages", () => {
    const { activeRepos, activeDestinations, totalDestinations, installations } = WORKSPACE_LIMITS;
    expect(text("repositories")).toContain(`[limit of ${activeRepos}]`);
    expect(text("destinations")).toContain(`the ${activeDestinations} active destinations, but it does count toward the ${totalDestinations} saved`);
    expect(text("destinations")).toContain(`up to ${REQUEST_LIMITS.displayNameMax} characters`);
    expect(text("github-app")).toContain(`can have ${installations} installations`);
    expect(text("retries")).toContain(`more than ${WORKSPACE_EVENT_LIMIT} events in one minute`);
    expect(text("fair-use")).toContain(`[${WORKSPACE_EVENT_LIMIT} per minute]`);
    expect(text("activity")).toContain(`${HISTORY_RETENTION_DAYS} days.`);
    expect(text("github-problems")).toContain(`once and for ${GITHUB_ONBOARDING.stateTtlSeconds / 60} minutes`);
    for (const page of ["github-problems", "repositories", "errors"]) {
      expect(text(page)).toContain(`valid for ${GITHUB_ONBOARDING.listingTtlSeconds / 60} minutes`);
    }
    expect(text("errors")).toContain(`1 to ${REQUEST_LIMITS.branchMax} characters`);
  });
});

describe("a mistake in a page", () => {
  it.each([
    ["a page without its first lines", "text", "the first lines must hold"],
    ["a missing title", "---\ndescription: B\nupdated: 2026-01-31\n---\n", "has no title"],
    ["a wrong date", "---\ntitle: A\ndescription: B\nupdated: 31 January\n---\n", "YYYY-MM-DD"],
    ["a first-level heading", file("# Title"), "must be ## or ###"],
    ["two headings with one address", file("## Limits\n\n## Limits!"), "two headings"],
    ["a webhook URL with its secret", file(["https://discord.com/api", "webhooks", "123", "abc"].join("/")), "full Discord webhook URL"],
  ])("%s is refused", (_name, text, reason) => {
    expect(() => readPage("faq", text)).toThrow(reason);
  });

  it.each([
    ["a page that does not exist", "[x](nope.md)", "does not exist"],
    ["a heading that does not exist", "[x](limits.md#nope)", "no such heading"],
    ["an address the app does not have", "[x](/nope)", "not an address of the app"],
    ["an address without encryption", "[x](http://example.com)", "is not a page"],
    ["another email address", "[x](mailto:someone@example.com)", "is not a page"],
    ["raw HTML", "<div>x</div>", 'do not support "html"'],
    ["raw HTML in text", "a <b>x</b>", 'do not support "html"'],
    ["a character code", "a&nbsp;b", "write the character itself"],
    ["a quote that is not a note", "> x", "must start with"],
    ["a picture that is not in the list", "![x](../public/docs-images/nope.webp)", "have no picture"],
    ["a picture without a description", "![](../public/docs-images/discord-webhook.webp)", "has no description"],
    ["a picture in the middle of a sentence", "See ![x](../public/docs-images/discord-webhook.webp).", 'do not support "image"'],
  ])("%s is refused", (_name, text, reason) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => show(text)).toThrow(reason);
  });

  it("a menu that does not match the files is refused", () => {
    expect(() => readSite({ ...files(), extra: file("") }, { drafts: true })).toThrow("not in the docs menu");
    const incomplete = files();
    delete incomplete.faq;
    expect(() => readSite(incomplete, { drafts: true })).toThrow("has no file");
  });
});

describe("a page", () => {
  it("links to pages, headings, the app and the contact address", () => {
    const page = show(
      `## Own part\n\n[a](limits.md) [b](limits.md#a-limit) [c](#own-part) [d](index.md) [e](/destinations) [f](${LINKS.contact})`,
      { limits: file("## A limit") },
    );
    const hrefs = page.getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual(["/docs/limits", "/docs/limits#a-limit", "#own-part", "/docs", "/destinations", LINKS.contact]);
  });

  it("saves a download instead of opening it, and offers only files that exist", () => {
    const page = show(`[logo](${DOWNLOADS[0]}) [app](/destinations)`);
    expect(page.getByRole("link", { name: "logo" })).toHaveAttribute("download");
    expect(page.getByRole("link", { name: "app" })).not.toHaveAttribute("download");
    for (const path of DOWNLOADS) expect(existsSync(join(process.cwd(), "public", path)), path).toBe(true);
  });

  it("shows a picture inside a step, and opens it at full size", () => {
    const page = show("1. First\n\n   ![A menu](../public/docs-images/discord-webhook.webp)\n\n2. Second");
    const picture = within(page.getAllByRole("listitem")[0]).getByRole("img", { name: "A menu" });
    expect(picture).toHaveAttribute("src", "/docs-images/discord-webhook.webp");
    expect(picture.closest("a")).toHaveAttribute("href", "/docs-images/discord-webhook.webp");
  });

  it("keeps the right amount of space free for each picture", () => {
    for (const [name, size] of Object.entries(PICTURES)) {
      const bytes = readFileSync(join(process.cwd(), "public/docs-images", name));
      // Lossless WebP: width and height minus one, 14 bits each, after the signature byte.
      expect(bytes.toString("latin1", 12, 16), name).toBe("VP8L");
      const bits = bytes.readUInt32LE(21);
      expect({ width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }, name).toEqual(size);
    }
  });

  it("shows a link to a draft as text, until drafts are shown", () => {
    const draft = { limits: file("## A limit", "draft: true\n") };
    const page = show("See [the limits](limits.md#a-limit).", draft);
    expect(page.queryByRole("link")).toBeNull();
    expect(page.getByText(/See the limits\./)).toBeInTheDocument();
  });

  it("leaves drafts out of the menu and of the pages before and after", () => {
    show("x", { leave: file("", "draft: true\n") });
    const previous = screen.getByRole("navigation", { name: "Previous and next page" });
    expect(within(previous).getByRole("link")).toHaveAttribute("href", "/docs/report");
    for (const menu of screen.getAllByRole("navigation", { name: "Docs" })) {
      expect(within(menu).queryByRole("link", { name: /leave/ })).toBeNull();
      expect(menu.querySelector('[href="/docs/leave"]')).toBeNull();
      expect(menu.querySelector("[aria-current]")).toHaveAttribute("href", "/docs/faq");
    }
  });

  it("shows text as it is written", () => {
    const page = show("Tom & Jerry’s “x” \\* `a<b>`");
    expect(page.getByText(/Tom & Jerry’s “x” \*/)).toBeInTheDocument();
    expect(page.getByText("a<b>")).toBeInTheDocument();
  });

  it("lets a long address wrap without changing its text", () => {
    const page = show("`https://example.com/a/b`");
    const code = page.getByText((_text, node) => node?.tagName === "CODE");
    expect(code).toHaveTextContent("https://example.com/a/b");
    expect(code.querySelectorAll("wbr")).toHaveLength(3);
  });

  it("names a note in words", () => {
    const page = show("> [!IMPORTANT]\n> Keep **this** in mind.");
    expect(page.getByRole("note")).toHaveTextContent("ImportantKeep this in mind.");
  });

  it("lists its sections beside the text", () => {
    show("## One\n\n### Detail\n\n## Two’s part");
    const links = within(screen.getByRole("navigation", { name: "On this page" })).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["#one", "#twos-part"]);
  });

  it("draws steps as a list and a table with headings", () => {
    const page = show("1. First\n2. Second\n\n| Limit | Value |\n|---|---|\n| Repositories | 25 |");
    expect(within(page.getByRole("list")).getAllByRole("listitem")).toHaveLength(2);
    expect(page.getByRole("columnheader", { name: "Limit" })).toBeInTheDocument();
    expect(page.getByRole("cell", { name: "25" })).toBeInTheDocument();
  });
});

describe("the theme", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    vi.resetModules();
  });

  const early = readFileSync(join(process.cwd(), "public", "theme.js"), "utf8");
  const runEarly = () => new Function(early)();

  it.each([
    ["dark", "dark"],
    ["light", "light"],
    ["blue", null],
  ])("saved as %s is applied before the page is painted", async (saved, applied) => {
    // Saved by the app's own code, so that the two cannot use different keys.
    const { setThemePreference } = await import("../lib/theme-store");
    setThemePreference(saved as "dark");
    document.documentElement.removeAttribute("data-theme");
    runEarly();
    expect(document.documentElement.getAttribute("data-theme")).toBe(applied);
  });

  it("follows the system when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(runEarly).not.toThrow();
    expect(document.documentElement).not.toHaveAttribute("data-theme");
  });

  it("marks only the way to the sign-in page, so that its first paint is the night sky", () => {
    const html = document.documentElement;
    for (const [path, marked] of [["/sign-in", true], ["/repositories", false]] as const) {
      html.removeAttribute("data-sign-in");
      window.history.replaceState(null, "", path);
      runEarly();
      expect(html.hasAttribute("data-sign-in")).toBe(marked);
    }
    window.history.replaceState(null, "", "/");
    // styles.css looks for this mark in the app's page.
    const app = readFileSync(join(process.cwd(), "app.html"), "utf8");
    expect(app).toContain('<script src="/theme.js"></script>');
    expect(app).toContain('id="first-paint"');
  });

  it("gives the hosted sign-in page the landing page's own picture, at an address that stays", () => {
    const at = (...path: string[]) => readFileSync(join(process.cwd(), ...path));
    expect(at("public", "sign-in.webp").equals(at("src", "home", "still", "hero-wide.webp"))).toBe(true);
    const hosted = at("branding", "logto-sign-in.css").toString();
    const files = [...hosted.matchAll(/url\("https:\/\/syncro\.pratikdev\.me\/([^"]+)"\)/g)].map((m) => m[1]!);
    expect(files).toContain("sign-in.webp");
    for (const file of files) expect(() => at("public", file)).not.toThrow();
    // The page before it asks for the same pictures. The lake is that page's own background.
    const early = at("src", "auth", "hosted-pictures.ts").toString();
    const pictures = [...new Set(files.filter((file) => file.endsWith(".webp")))];
    for (const file of pictures.filter((file) => file !== "hosted/lake.webp")) {
      expect(early).toContain(`"/${file}"`);
    }
    expect(at("src", "styles.css").toString()).toContain('url("/hosted/lake.webp")');
  });

  it("is changed by the switch, which is set before it is shown", async () => {
    localStorage.setItem("syncro.theme", "dark");
    show("x");
    const button = screen.getByRole("switch", { hidden: true });
    expect(button.parentElement).not.toHaveAttribute("data-ready");
    await import("./entry");
    expect(button).toBeChecked();
    expect(button.parentElement).toHaveAttribute("data-ready");
    fireEvent.click(button);
    expect(button).not.toBeChecked();
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(localStorage.getItem("syncro.theme")).toBe("light");
  });
});
