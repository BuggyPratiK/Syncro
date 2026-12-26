/** After sign-in the user is back on the screen they asked for, and never anywhere else. */

import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { APP_PATHS, PATHS } from "../paths";
import { AuthProvider, useAuth } from "./auth-context";
import { LogtoAuth } from "./logto-auth";
import { LogtoCallback } from "./LogtoCallback";
import { rememberReturnPath, takeReturnPath } from "./return-path";

const logto = vi.hoisted(() => ({ signIn: vi.fn(async () => {}), finish: () => {} }));
vi.mock("@logto/react", () => ({
  LogtoProvider: ({ children }: { children: unknown }) => children,
  useLogto: () => ({ isAuthenticated: false, isLoading: false, signIn: logto.signIn }),
  useHandleSignInCallback: (done: () => void) => {
    logto.finish = done;
    return { error: undefined };
  },
}));

const KEY = "syncro.returnPath";

describe("the remembered screen", () => {
  it("is used once", () => {
    rememberReturnPath("/activity");
    expect(takeReturnPath()).toBe("/activity");
    expect(takeReturnPath()).toBe("/app");
  });

  it("is forgotten when sign-in starts from somewhere else", () => {
    rememberReturnPath("/activity");
    rememberReturnPath("/sign-in");
    expect(takeReturnPath()).toBe("/app");
  });

  it.each(["/github/setup", "/callback", "//evil.example", "https://evil.example", "/activity?code=x", ""])(
    "is never %j",
    (path) => {
      rememberReturnPath(path);
      expect(sessionStorage.getItem(KEY)).toBeNull();
      sessionStorage.setItem(KEY, path);
      expect(takeReturnPath()).toBe("/app");
    },
  );

  it("covers every screen of the app that needs a session", () => {
    const others: string[] = [PATHS.app, PATHS.signIn, PATHS.callback, PATHS.githubSetup];
    for (const path of APP_PATHS.filter((p) => !others.includes(p))) {
      rememberReturnPath(path);
      expect(takeReturnPath(), path).toBe(path);
    }
  });

  it("falls back to the app's start when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("denied");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    expect(() => rememberReturnPath("/activity")).not.toThrow();
    expect(takeReturnPath()).toBe("/app");
  });
});

describe("signing in", () => {
  it("remembers the screen it was started from", () => {
    window.history.replaceState(null, "", "/destinations");
    function Button() {
      const { signIn } = useAuth();
      return <button onClick={signIn}>Sign in</button>;
    }
    render(
      <LogtoAuth config={{ logtoEndpoint: "https://t.logto.app", logtoAppId: "a", apiResource: "r", apiBase: "https://api" }}>
        <Button />
      </LogtoAuth>,
    );
    screen.getByRole("button").click();
    expect(logto.signIn).toHaveBeenCalledWith(`${window.location.origin}/callback`);
    expect(takeReturnPath()).toBe("/destinations");
  });

  it.each([
    ["/activity", "/activity"],
    ["/app", "/app"],
  ])("started on %s ends on %s", async (from, to) => {
    rememberReturnPath(from);
    const Where = () => <output>{useLocation().pathname}</output>;
    render(
      <AuthProvider value={{} as never}>
        <MemoryRouter initialEntries={["/callback"]}>
          <Routes>
            <Route path="/callback" element={<LogtoCallback />} />
            <Route path="*" element={<Where />} />
          </Routes>
        </MemoryRouter>
      </AuthProvider>,
    );
    logto.finish();
    expect(await screen.findByText(to)).toBeVisible();
  });
});
