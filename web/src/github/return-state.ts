/**
 * Navigation state the GitHub return page hands to the next screen: which
 * GitHub step just succeeded. It holds no code, state or token, only the kind
 * of return, and the receiving screen clears it after reading it once.
 */

export interface GitHubReturnState {
  /** `install`: an installation was claimed; `authorize`: a listing was loaded. */
  fromGitHub: "install" | "authorize";
}

export function readGitHubReturn(state: unknown): GitHubReturnState["fromGitHub"] | null {
  if (typeof state !== "object" || state === null) return null;
  const from = (state as { fromGitHub?: unknown }).fromGitHub;
  return from === "install" || from === "authorize" ? from : null;
}
