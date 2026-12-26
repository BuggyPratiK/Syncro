/** What each wait shows, and to whom. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createFixtureApi } from "../dev/fixture-api";
import { queryKeys } from "../api/queries";
import { fakeAuth, renderApp } from "../test/render";
import { AppLoader } from "./loading";

const never = () => new Promise<never>(() => {});

describe("before the app has loaded", () => {
  it("app.html shows the same mark as the app's own loader", () => {
    const html = readFileSync(join(import.meta.dirname, "..", "..", "app.html"), "utf8");
    const page = new DOMParser().parseFromString(html.replace(/>\s+</g, "><"), "text/html");
    const { container } = render(<AppLoader />);
    const mark = page.querySelector("#root > .loading-appear");
    expect(mark?.className).toBe(container.firstElementChild!.className);
    expect(mark?.querySelector("svg")?.isEqualNode(container.querySelector("svg"))).toBe(true);
  });
});

describe("while the workspace is being read", () => {
  it.each([
    ["/repositories", "Repositories"],
    ["/repositories/add", "Add repositories"],
    ["/activity", "Activity"],
    ["/destinations", "Destinations"],
  ])("%s already has its frame and title", (path, title) => {
    const api = createFixtureApi({ seeded: true });
    vi.spyOn(api, "getMe").mockImplementation(never);
    renderApp({ path, api });
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getAllByRole("navigation", { name: "Main" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Loading…")).toHaveRole("status");
  });

  it("the account page is usable, and keeps focus when the workspace arrives", async () => {
    const api = createFixtureApi({ seeded: true });
    const { queryClient } = renderApp({ path: "/account", api });
    const signOut = screen.getByRole("button", { name: "Sign out" });
    signOut.focus();
    await waitFor(() => expect(queryClient.getQueryData(queryKeys.me)).toBeDefined());
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(signOut).toHaveFocus();
  });
});

describe("a placeholder that is being held", () => {
  it("offers no action until the list is on screen", async () => {
    vi.useFakeTimers();
    try {
      // Past any wait that earlier tests recorded in real time.
      vi.advanceTimersByTime(3_600_000);
      const api = createFixtureApi({ seeded: true, latencyMs: 130 });
      renderApp({ path: "/destinations", api });
      // Workspace at 130 ms, lists at 260 ms: the placeholder appeared at 200 ms.
      await act(() => vi.advanceTimersByTimeAsync(140));
      await act(() => vi.advanceTimersByTimeAsync(160));
      expect(api.calls.map((c) => c.method)).toContain("listDestinations");
      expect(screen.getByRole("button", { name: "Add destination" })).toBeDisabled();
      expect(screen.getByText("Loading…")).toBeInTheDocument();
      await act(() => vi.advanceTimersByTimeAsync(300));
      expect(screen.getByRole("button", { name: "Add destination" })).toBeEnabled();
      expect(screen.queryByText("Loading…")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("while the session is being read", () => {
  it("shows no signed-in frame, because the visitor may be signed out", () => {
    const api = createFixtureApi({ seeded: true });
    renderApp({ path: "/repositories", api, auth: fakeAuth({ isAuthenticated: false, isLoading: true }) });
    expect(screen.getByText("Loading…")).toHaveRole("status");
    expect(screen.queryByRole("navigation", { name: "Main" })).toBeNull();
    expect(api.calls).toEqual([]);
  });
});
