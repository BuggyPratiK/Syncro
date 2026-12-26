import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { queryKeys } from "../api/queries";
import { createFixtureApi } from "../dev/fixture-api";
import { renderApp } from "../test/render";

const READS = new Set([
  "getMe",
  "listInstallations",
  "listRepos",
  "listDestinations",
  "listDeliveries",
]);

async function openAccount() {
  const api = createFixtureApi({ seeded: true });
  const { queryClient } = renderApp({ path: "/account", api });
  await screen.findByRole("heading", { name: "Account" });
  // The page is drawn before the workspace is known; prefetching starts after.
  await waitFor(() => expect(queryClient.getQueryData(queryKeys.me)).toBeDefined());
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  return api;
}

/** The sidebar link; the mobile tab bar repeats each entry. */
function navLink(name: RegExp) {
  return screen.getAllByRole("link", { name })[0]!;
}

describe("navigation prefetch", () => {
  it("loads a screen's lists when its link is hovered, and only reads", async () => {
    const api = await openAccount();
    const before = api.calls.length;

    await userEvent.hover(navLink(/Activity/));
    await userEvent.hover(navLink(/Destinations/));

    const added = api.calls.slice(before).map((c) => c.method);
    expect(added).toEqual(
      expect.arrayContaining(["listDeliveries", "listRepos", "listDestinations"]),
    );
    expect(added.every((m) => READS.has(m))).toBe(true);
  });

  it("prefetches on keyboard focus too", async () => {
    const api = await openAccount();
    const before = api.calls.length;
    navLink(/Activity/).focus();
    expect(api.calls.slice(before).map((c) => c.method)).toContain("listDeliveries");
  });
});

describe("tab bar", () => {
  it("marks the current screen with the accent rule", async () => {
    await openAccount();
    const tabs = screen.getAllByRole("link", { name: /Account/ });
    const current = tabs.find(
      (link) => link.getAttribute("aria-current") === "page" && link.querySelector(".bg-ac"),
    );
    expect(current).toBeDefined();
  });
});

describe("skip link", () => {
  it("is the first tab stop and moves focus to the screen", async () => {
    const user = userEvent.setup();
    await openAccount();
    await user.tab();
    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(skip).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("main")).toHaveFocus();
  });
});
