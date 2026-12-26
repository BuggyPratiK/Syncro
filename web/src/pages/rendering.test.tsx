import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { createFixtureApi } from "../dev/fixture-api";
import { LINKS } from "../links";
import { fakeAuth, renderApp } from "../test/render";

const MARKUP = '<img src=x onerror="window.__xss=1"><b>bold</b>';

describe("stored strings", () => {
  it("render markup from the API as text in Activity", async () => {
    const user = userEvent.setup();
    const api = createFixtureApi({ seeded: true });
    vi.spyOn(api, "listDeliveries").mockResolvedValue({
      items: [
        {
          deliveryId: "11111111-2222-4333-8444-555555555555",
          status: "failed",
          receivedAt: "2026-11-18T10:00:00.000Z",
          summary: { repoFullName: `octo/${MARKUP}`, eventType: "push", branch: MARKUP },
          errorMessage: `Commit message: ${MARKUP}`,
        },
      ],
    });
    const { container } = renderApp({ path: "/activity", api });

    const row = await screen.findByRole("button", { expanded: false });
    await user.click(row);

    // Once in the row (the failed row's cause, wide screens) and once in the detail.
    const details = document.getElementById("delivery-11111111-2222-4333-8444-555555555555")!;
    expect(within(details).getByText(`Commit message: ${MARKUP}`)).toBeVisible();
    expect(screen.getAllByText(`Commit message: ${MARKUP}`)).toHaveLength(2);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect((window as unknown as { __xss?: number }).__xss).toBeUndefined();
  });

  it("render destination names and repository names as text", async () => {
    const api = createFixtureApi({ seeded: true });
    const real = await api.listDestinations("ws_6f1c2d3e-4a5b-4c6d-8e7f-901234567890");
    vi.spyOn(api, "listDestinations").mockResolvedValue({
      items: [{ ...real.items[0], displayName: MARKUP }],
    });
    const { container } = renderApp({ path: "/destinations", api });
    expect(await screen.findByRole("heading", { name: MARKUP })).toBeVisible();
    expect(container.querySelector("img")).toBeNull();
  });
});

describe("destination turned off by Syncro", () => {
  it.each([
    ["says why when the webhook was deleted in Discord", { inactiveReason: "webhook_deleted" as const }, 1],
    ["gives no reason when a user turned it off", {}, 0],
  ])("%s", async (_label, extra, shown) => {
    const errors = vi.spyOn(console, "error");
    const api = createFixtureApi({ seeded: true });
    const real = await api.listDestinations("ws_6f1c2d3e-4a5b-4c6d-8e7f-901234567890");
    vi.spyOn(api, "listDestinations").mockResolvedValue({
      items: [{ ...real.items[0], status: "inactive", ...extra }],
    });
    renderApp({ path: "/destinations", api });

    expect(await screen.findByRole("button", { name: "Reactivate" })).toBeVisible();
    expect(screen.queryAllByText(/no longer exists in Discord/)).toHaveLength(shown);
    // React reports marks that share a key here; it could then repeat or drop one.
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("route guard", () => {
  it.each([
    "/",
    "/repositories",
    "/activity",
    "/destinations",
    "/account",
    "/onboarding",
    "/github/setup",
  ])("shows sign-in and calls no API for %s when signed out", async (path) => {
    const api = createFixtureApi({ seeded: true });
    const signIn = vi.fn();
    renderApp({ path, api, auth: fakeAuth({ isAuthenticated: false, signIn }) });

    const button = await screen.findByRole("button", { name: "Sign in" });
    expect(api.calls).toEqual([]);
    await userEvent.setup().click(button);
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it("keeps the legal pages public", async () => {
    renderApp({ path: "/privacy", auth: fakeAuth({ isAuthenticated: false }) });
    expect(await screen.findByRole("heading", { name: "Privacy notice" })).toBeVisible();
    expect(screen.getByText(/stores its data in Sydney/)).toBeVisible();
  });

  it.each(["/privacy", "/terms"])("says who runs Syncro and how to reach them on %s", async (path) => {
    renderApp({ path, auth: fakeAuth({ isAuthenticated: false }) });
    expect((await screen.findAllByText(/run by Pratik Mahajan/))[0]).toBeVisible();
    for (const link of screen.getAllByRole("link", { name: /@/ })) {
      expect(link).toHaveAttribute("href", LINKS.contact);
    }
    expect(screen.queryByText(/TEXT REQUIRED/)).not.toBeInTheDocument();
  });

  it("puts the vermilion backdrop on the sign-in screen only", async () => {
    const { container, unmount } = renderApp({
      path: "/repositories",
      auth: fakeAuth({ isAuthenticated: false }),
    });
    await screen.findByRole("button", { name: "Sign in" });
    expect(container.querySelector(".signin-backdrop")).not.toBeNull();
    unmount();

    const signedIn = renderApp({ path: "/repositories" });
    await screen.findByText("octo-dev/api");
    expect(signedIn.container.querySelector(".signin-backdrop")).toBeNull();
  });

  it("sends a user without a workspace to onboarding, which creates it", async () => {
    const api = createFixtureApi({ seeded: false });
    renderApp({ path: "/repositories", api });
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/onboarding"));
    expect(await screen.findByRole("heading", { name: "Connect GitHub" })).toBeVisible();
    expect(api.calls.filter((c) => c.method === "bootstrap")).toHaveLength(1);
  });

  it("gives the step on screen the taller progress segment", async () => {
    const { container } = renderApp({
      path: "/onboarding",
      api: createFixtureApi({ seeded: false }),
    });
    await screen.findByRole("heading", { name: "Connect GitHub" });
    const current = () => [...container.querySelectorAll("[data-current]")];
    const segments = () => [...(current()[0]?.parentElement?.children ?? [])];

    expect(current()).toHaveLength(1);
    expect(segments().indexOf(current()[0]!)).toBe(1);

    await userEvent.click(screen.getByRole("button", { name: /Add a Discord destination/ }));
    expect(current()).toHaveLength(1);
    expect(segments().indexOf(current()[0]!)).toBe(3);
  });
});

describe("tab titles", () => {
  it.each([
    ["/repositories", "Repositories · Syncro"],
    ["/activity", "Activity · Syncro"],
    ["/destinations", "Destinations · Syncro"],
    ["/account", "Account · Syncro"],
    ["/privacy", "Privacy notice · Syncro"],
  ])("%s names the tab %s", async (path, title) => {
    renderApp({ path, api: createFixtureApi({ seeded: true }) });
    await waitFor(() => expect(document.title).toBe(title));
  });
});
