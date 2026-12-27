/** What a visitor can use on the landing page, and how it hands over to the film. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LINKS } from "../links";
import { HomePage } from "./HomePage";
import { SAMPLE, pushOf } from "./push";

// The film draws and measures, which this test environment cannot do.
const film = vi.hoisted(() => ({ push: vi.fn(), skip: vi.fn(), stop: vi.fn() }));
const startFilm = vi.hoisted(() => vi.fn());
vi.mock("./film/film", () => ({ startFilm }));

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  startFilm.mockReset().mockReturnValue(film);
  film.push.mockReset();
  film.skip.mockReset();
  film.stop.mockReset();
});

async function open() {
  const user = userEvent.setup();
  const view = render(<HomePage />);
  await waitFor(() => expect(startFilm).toHaveBeenCalled());
  return { user, ...view };
}

function activityRow(time: string): HTMLElement {
  const rows = within(screen.getByRole("list", { name: "Example: recorded deliveries" })).getAllByRole("listitem");
  return rows.find((row) => within(row).queryByText(time))!;
}

describe("the visitor's push", () => {
  it("reaches the film, the channel and the Activity rows", async () => {
    const { user } = await open();
    await user.type(screen.getByLabelText("Try it with a commit of your own"), "  fix   the login {Enter}");
    const { sha } = pushOf("fix the login", 1);
    expect(film.push).toHaveBeenCalledTimes(1);
    const channel = screen.getByRole("tabpanel", { name: "A push" });
    expect(within(channel).getByText(sha).closest("li")).toHaveTextContent(`${sha} fix the login`);
    expect(activityRow("02:14")).toHaveTextContent(`Push · 1 commit ${sha}`);
    expect(screen.getByText("Your push has been in the channel since 02:14.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "skip to 09:00" }));
    expect(film.skip).toHaveBeenCalledTimes(1);
  });

  it("is not needed to skip the night", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("button", { name: "Skip to 09:00" }));
    expect(film.skip).toHaveBeenCalledTimes(1);
  });

  it("uses the sample when nothing is typed", async () => {
    const { user } = await open();
    await user.click(screen.getByRole("button", { name: "Push" }));
    expect(film.push).toHaveBeenCalledTimes(1);
    expect(activityRow("02:14")).toHaveTextContent(`Push · 1 commit ${SAMPLE.sha}`);
  });

  it("shows what is typed as text, never as markup", async () => {
    const { user, container } = await open();
    const images = container.querySelectorAll("img").length;
    await user.type(screen.getByLabelText("Try it with a commit of your own"), "<img src=x>{Enter}");
    expect(container.querySelectorAll("img")).toHaveLength(images);
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(screen.getAllByText(/<img src=x>/).length).toBeGreaterThan(0);
  });

  it("gives the same text the same id", () => {
    expect(pushOf("a", 1).sha).toBe(pushOf(" a ", 7).sha);
    expect(pushOf("a", 1).sha).toMatch(/^[0-9a-f]{7}$/);
    expect(pushOf("a", 1).sha).not.toBe(pushOf("b", 1).sha);
  });
});

describe("the film", () => {
  it("starts only once the whole page is laid out, because it measures all of it", async () => {
    let waiting = -1;
    startFilm.mockImplementation((root: HTMLElement) => {
      waiting = root.querySelectorAll("[data-later]").length;
      return film;
    });
    const { container } = render(<HomePage />);
    expect(container.querySelectorAll("[data-later]").length).toBeGreaterThan(0);
    await waitFor(() => expect(startFilm).toHaveBeenCalled());
    expect(waiting).toBe(0);
  });

  it("is stopped with the page", async () => {
    const { unmount } = await open();
    unmount();
    expect(film.stop).toHaveBeenCalledTimes(1);
  });
});

describe("the channel", () => {
  it("moves between its three messages with the arrow keys", async () => {
    const { user } = await open();
    const [push, pull, merge] = screen.getAllByRole("tab");
    push.focus();
    await user.keyboard("{ArrowRight}");
    expect(pull).toHaveFocus();
    expect(pull).toHaveAttribute("aria-selected", "true");
    expect(push).toHaveAttribute("tabindex", "-1");
    await user.keyboard("{End}{ArrowRight}");
    expect(push).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(merge).toHaveFocus();
    expect(document.getElementById("talk-0")).toHaveAttribute("inert");
    expect(document.getElementById("talk-2")).not.toHaveAttribute("inert");
  });

  it("answers a question in the message and to a screen reader, until it is pressed again", async () => {
    const { user, container } = await open();
    const question = screen.getByRole("button", { name: "Who pushed?" });
    await user.click(question);
    await user.unhover(question);
    expect(question).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelector("#talk-0 [data-lit]")).toHaveTextContent("pushed by you");
    const answer = "You did. The message starts with the name.";
    expect(screen.getAllByRole("status").map((s) => s.textContent)).toContain(answer);
    // In words under the question as well, for a phone, where the lit line can be off screen.
    expect(container.querySelector(".ask-a[data-on]")).toHaveTextContent(answer);
    await user.click(question);
    await user.unhover(question);
    expect(container.querySelector("[data-lit]")).toBeNull();
  });
});

describe("on a phone", () => {
  it("puts the keyboard away so the push can be seen", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { user } = await open();
    const field = screen.getByLabelText("Try it with a commit of your own");
    await user.type(field, "fix{Enter}");
    expect(field).not.toHaveFocus();
  });
});

describe("setup", () => {
  it("offers in the last step what is picked in the first", async () => {
    const { user } = await open();
    const map = () => screen.queryAllByRole("button", { name: /Change channel$/ }).map((b) => b.getAttribute("aria-label"));
    expect(map()).toHaveLength(2);
    await user.click(screen.getByRole("checkbox", { name: "example-org/docs" }));
    expect(screen.getByText("3 of 3 selected")).toBeInTheDocument();
    expect(map()).toHaveLength(3);
    for (const box of screen.getAllByRole("checkbox")) await user.click(box);
    expect(map()).toEqual([]);
    expect(screen.getByText("Select a repository in the first step.")).toBeInTheDocument();
  });

  it("sends a repository to the other channel and back", async () => {
    const { user } = await open();
    const web = screen.getByRole("button", { name: /^example-org\/web/ });
    expect(web).toHaveAccessibleName("example-org/web posts to deploys. Change channel");
    await user.click(web);
    expect(web).toHaveAccessibleName("example-org/web posts to reviews. Change channel");
    await user.click(web);
    expect(web).toHaveAccessibleName("example-org/web posts to deploys. Change channel");
  });
});

describe("the counter", () => {
  it("counts copies that arrive and stops at two digits", async () => {
    const { user, container } = await open();
    const send = screen.getByRole("button", { name: "Send the same push again" });
    const arrived = () => [...container.querySelectorAll(".twice-n:first-child [data-digit]")].map((d) => d.getAttribute("data-digit")).join("");
    await user.click(send);
    expect(screen.getByText("Copy 2 was already claimed, so nothing was posted.")).toBeInTheDocument();
    for (let i = 0; i < 100; i++) fireEvent.click(send);
    expect(arrived()).toBe("99");
    expect(send).toHaveAttribute("aria-disabled", "true");
    expect(container.querySelectorAll(".twice-n")[1].querySelector("[data-digit]")).toHaveAttribute("data-digit", "1");
  });

  it("stamps each copy and lays it on the pile, however fast they are sent", async () => {
    const { container } = await open();
    const send = screen.getByRole("button", { name: "Send the same push again" });
    const moving = () => container.querySelectorAll(".copy:not(.copy-first)");
    const pile = () => container.querySelectorAll(".pile i").length;
    // React listens for the older name where, as in jsdom, there is no AnimationEvent.
    const ended = (el: Element) => fireEvent(el, new Event("webkitAnimationEnd", { bubbles: true }));
    fireEvent.click(send);
    fireEvent.click(send);
    expect(moving()).toHaveLength(2);
    expect(moving()[0]).toHaveTextContent("Already claimed");
    expect(pile()).toBe(0);
    // The stamp's own animation ends first and must not count as the slip's.
    ended(moving()[0].querySelector("b")!);
    expect(moving()).toHaveLength(2);
    ended(moving()[0]);
    expect([moving().length, pile()]).toEqual([1, 1]);
    ended(moving()[0]);
    expect([moving().length, pile()]).toEqual([0, 2]);
  });

  it("lays a copy on the pile when its flight is cut short", async () => {
    const { container } = await open();
    fireEvent.click(screen.getByRole("button", { name: "Send the same push again" }));
    fireEvent(container.querySelector(".copy:not(.copy-first)")!, new Event("animationcancel", { bubbles: true }));
    expect(container.querySelector(".copy:not(.copy-first)")).toBeNull();
    expect(container.querySelectorAll(".pile i")).toHaveLength(1);
  });

  it("puts copies straight on the pile under reduced motion", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const { container } = await open();
    fireEvent.click(screen.getByRole("button", { name: "Send the same push again" }));
    expect(container.querySelector(".copy:not(.copy-first)")).toBeNull();
    expect(container.querySelectorAll(".pile i")).toHaveLength(1);
  });
});

describe("Activity rows", () => {
  it("show a failure with its reason, and say they are samples", async () => {
    await open();
    const rows = within(screen.getByRole("list", { name: "Example: recorded deliveries" })).getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    const failed = rows.filter((r) => within(r).queryByText("Failed"));
    expect(failed).toHaveLength(1);
    expect(activityRow("08:44")).toHaveTextContent("Pull request merged #41");
    expect(failed[0]).toHaveTextContent("Discord did not accept the message (temporary problem, status 503)");
    expect(screen.getByText("Sample rows from the Activity screen.")).toBeInTheDocument();
  });
});

describe("links", () => {
  it("lead to sign-in from every main action", async () => {
    await open();
    for (const name of ["Sign in", "Start setup", "Set it up for your team"]) {
      for (const link of screen.getAllByRole("link", { name })) expect(link).toHaveAttribute("href", "/sign-in");
    }
  });

  it("lead from the footer to the docs, the project, its maker and the legal pages", async () => {
    await open();
    const footer = within(screen.getByRole("navigation", { name: "Footer" }));
    const hrefs = Object.fromEntries(footer.getAllByRole("link").map((a) => [a.getAttribute("aria-label") ?? a.textContent, a.getAttribute("href")]));
    expect(hrefs).toEqual({
      "How it works": "#night",
      Setup: "#once",
      Docs: "/docs",
      GitHub: LINKS.repository,
      "BuggyPratiK on X": LINKS.x,
      Contact: LINKS.contact,
      Privacy: "/privacy",
      Terms: "/terms",
    });
    // The places on this page that links point to exist.
    for (const id of ["night", "once", "main"]) expect(document.getElementById(id)).not.toBeNull();
  });
});

describe("stylesheet", () => {
  // The security policy forbids inline styles, so every position a component can ask for needs its rule.
  const css = readFileSync(join(process.cwd(), "src/home/home.css"), "utf8");

  it.each([
    ...["-2", "-1", "0", "1", "2"].map((n) => `.map [data-place="${n}"]`),
    ...Array.from({ length: 9 }, (_, i) => `.count [data-digit="${i + 1}"]`),
    ...[1, 2, 3, 4].map((n) => `.log li:nth-last-child(${n})`),
  ])("has a rule for %s", (selector) => {
    expect(css).toContain(`.home ${selector} {`);
  });
});
