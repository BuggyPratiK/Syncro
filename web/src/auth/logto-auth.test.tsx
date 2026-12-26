/** What the app gets from the Logto SDK, and what the SDK is asked for. */

import { act, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfig } from "../config";
import { useAuth } from "./auth-context";
import { LogtoAuth } from "./logto-auth";
import { RequireAuth } from "./RequireAuth";

const sdk = vi.hoisted(() => ({
  state: { isAuthenticated: true, isLoading: false },
  config: undefined as unknown,
}));
vi.mock("@logto/react", () => ({
  LogtoProvider: ({ config, children }: { config: unknown; children: unknown }) => {
    sdk.config = config;
    return children;
  },
  useLogto: () => ({ ...sdk.state }),
}));

const config: AppConfig = { logtoEndpoint: "https://t.logto.app", logtoAppId: "app1", apiBase: "https://api.example.com" };
const wrapper = ({ children }: { children: ReactNode }) => <LogtoAuth config={config}>{children}</LogtoAuth>;

beforeEach(() => {
  sdk.state = { isAuthenticated: true, isLoading: false };
});

it("asks Logto for a renewable session and nothing about the user", () => {
  renderHook(useAuth, { wrapper });
  expect(sdk.config).toEqual({
    endpoint: "https://t.logto.app",
    appId: "app1",
    includeReservedScopes: false,
    scopes: ["openid", "offline_access"],
  });
});

describe("while the SDK is loading", () => {
  it("changes nothing for a signed-in user", () => {
    const { result, rerender } = renderHook(useAuth, { wrapper });
    const before = result.current;
    sdk.state = { isAuthenticated: true, isLoading: true };
    rerender();
    expect(result.current).toBe(before);
    expect(before).toMatchObject({ isAuthenticated: true, isLoading: false });
  });

  it("shows neither the app nor the sign-in page before the session is known", () => {
    sdk.state = { isAuthenticated: false, isLoading: true };
    render(<RequireAuth>the app</RequireAuth>, { wrapper });
    expect(screen.queryByText("the app")).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();
  });

  it("keeps the app closed when signing in again after the session ended", () => {
    const { result, rerender } = renderHook(useAuth, { wrapper });
    act(() => result.current.endSession());
    // The SDK reports the old session until the browser leaves for the sign-in page.
    sdk.state = { isAuthenticated: true, isLoading: true };
    rerender();
    expect(result.current).toMatchObject({ isAuthenticated: false, isLoading: true });
  });
});
