/** `/sign-in` opens the hosted sign-in page once per visit, and never traps the Back button. */

import { act, fireEvent, screen } from "@testing-library/react";
import { useNavigate } from "react-router";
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

  it("waits for a press when the visitor returns from the privacy notice", async () => {
    arriveBy("navigate");
    const signIn = vi.fn();
    function Back() {
      const navigate = useNavigate();
      return <button onClick={() => void navigate(-1)}>Browser back</button>;
    }
    renderApp({ path: "/sign-in", strict: true, auth: fakeAuth({ isAuthenticated: false, signIn }), children: <Back /> });
    fireEvent.click(screen.getByRole("link", { name: "Privacy" }));
    expect(await screen.findByRole("heading", { name: "Privacy notice" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Browser back" }));
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeVisible();
    expect(signIn).toHaveBeenCalledTimes(1);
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
