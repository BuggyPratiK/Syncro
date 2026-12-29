/** The landing page as visitors get it: HTML first, then taken over by the browser. */

import { act, render as view, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { findInlineCode } from "../../scripts/fill-page.mjs";
import { DOCS_LINKS } from "../paths";
import { HomePage } from "./HomePage";
import { render } from "./prerender";

// The film draws and measures, which this test environment cannot do.
const film = vi.hoisted(() => ({ push: vi.fn(), skip: vi.fn(), stop: vi.fn() }));
vi.mock("./film/film", () => ({ startFilm: vi.fn(() => film) }));

// Not part of jsdom either. Nothing scrolls into view here.
vi.stubGlobal(
  "IntersectionObserver",
  class {
    observe() {}
    disconnect() {}
  },
);

function served(): HTMLElement {
  const root = document.createElement("div");
  // The build's own output, parsed as the browser would parse it.
  root.append(...new DOMParser().parseFromString(render(), "text/html").body.childNodes);
  return root;
}

describe("landing page HTML", () => {
  it("has one main heading and its links without JavaScript", () => {
    const root = served();
    expect(root.querySelectorAll("h1")).toHaveLength(1);
    const links = [...root.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(links).toEqual(expect.arrayContaining(["/sign-in", "/privacy", "/terms", DOCS_LINKS.comparison]));
  });

  it("contains nothing the security policy blocks", () => {
    expect(findInlineCode(render())).toEqual([]);
  });

  it("matches what the browser renders", async () => {
    const root = served();
    const onRecoverableError = vi.fn();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    await act(async () => {
      hydrateRoot(
        root,
        <StrictMode>
          <HomePage />
        </StrictMode>,
        { onRecoverableError },
      );
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
  });
});

it.each([
  [
    "loaded",
    () => {
      throw new Error("offline");
    },
  ],
  [
    "started",
    () => ({
      startFilm: () => {
        throw new Error("no canvas");
      },
    }),
  ],
])("becomes a plain page when the film cannot be %s", async (_what, module) => {
  vi.resetModules();
  vi.doMock("./film/film", module);
  const { HomePage: Page } = await import("./HomePage");
  const { container } = view(<Page />);
  await waitFor(() => expect(container.firstElementChild).toHaveAttribute("data-plain"));
});
