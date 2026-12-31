/** `/sign-in` opens the hosted sign-in page once per visit, and never traps the Back button. */

import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFixtureApi } from "../dev/fixture-api";
import { fakeAuth, renderApp } from "../test/render";

afterEach(() => {
  vi.useRealTimers();
});

function arriveBy(type: NavigationTimingType) {
  vi.spyOn(performance, "getEntriesByType").mockReturnValue([{ type } as PerformanceNavigationTiming]);
}

function open(auth: Parameters<typeof fakeAuth>[0] = {}) {
  const signIn = vi.fn();
  const api = createFixtureApi({ seeded: true });
  renderApp({ path: "/sign-in", api, strict: true, auth: fakeAuth({ isAuthenticated: false, signIn, ...auth }) });
  return { api, signIn };
}

describe("/sign-in", () => {
  it("opens the hosted sign-in page once on a fresh visit", () => {
    arriveBy("navigate");
    const { api, signIn } = open();
    expect(screen.getByText("Opening sign-in…")).toBeVisible();
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(api.calls).toEqual([]);
  });

  it("asks for the hosted page's pictures while that page opens", () => {
    arriveBy("navigate");
    const asked: string[] = [];
    vi.spyOn(HTMLImageElement.prototype, "src", "set").mockImplementation((src) => void asked.push(src));
    open();
    expect(asked).toContain("/sign-in.webp");
    expect(asked).toContain("/hosted/owl-head.webp");
  });

  it.each(["back_forward", "reload"] as const)("waits for a press after %s", (type) => {
    arriveBy(type);
    const { signIn } = open();
    expect(signIn).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it("offers the button when the browser brings the page back from memory", () => {
    arriveBy("navigate");
    const { signIn } = open();
    act(() => void window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true })));
    expect(screen.getByRole("button", { name: "Sign in" })).toBeVisible();
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it("leaves the app for the privacy notice, so that a return from there counts as going back", () => {
    arriveBy("back_forward");
    open();
    const link = screen.getByRole("link", { name: "Privacy" });
    expect(link).toHaveAttribute("href", "/privacy");
    // The router handles its own links by cancelling the browser's navigation.
    const followed = vi.fn((event: MouseEvent) => {
      expect(event.defaultPrevented).toBe(false);
      event.preventDefault();
    });
    window.addEventListener("click", followed, { once: true });
    fireEvent.click(link);
    expect(followed).toHaveBeenCalledTimes(1);
  });

  it("offers the button when the hosted page does not open", () => {
    vi.useFakeTimers();
    arriveBy("navigate");
    open();
    act(() => void vi.advanceTimersByTime(8000));
    expect(screen.getByRole("button", { name: "Sign in" })).toBeVisible();
  });

  it("waits while the session is being read", () => {
    arriveBy("navigate");
    expect(open({ isLoading: true }).signIn).not.toHaveBeenCalled();
  });

  it("sends a signed-in visitor into the app", async () => {
    arriveBy("navigate");
    const { signIn } = open({ isAuthenticated: true });
    expect(await screen.findByRole("heading", { name: "Repositories" })).toBeVisible();
    expect(signIn).not.toHaveBeenCalled();
  });
});
