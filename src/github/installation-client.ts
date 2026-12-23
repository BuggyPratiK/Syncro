/** GitHub API client for one installation of the App, with a time limit on every request. */

import type { App } from "@octokit/app";
import { RELAY } from "../contracts/constants";

export type InstallationOctokit = Awaited<ReturnType<App["getInstallationOctokit"]>>;

/** `fetch` with the standard GitHub time limit for requests that set none. */
const fetchWithTimeout: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(RELAY.githubRequestTimeoutMs),
  });

/**
 * Octokit requests the access token inside the first API call and does not pass
 * that call's abort signal on, so the limit is set on the client's own `fetch`.
 * Cancelling the token request matters beyond one caller: Octokit shares a
 * pending one across the container, so a stuck request would also hold up later
 * ones.
 */
export async function createInstallationClient(app: App, installationId: number): Promise<InstallationOctokit> {
  const octokit = await app.getInstallationOctokit(installationId);
  const { DEFAULTS } = octokit.request.endpoint;
  DEFAULTS.request = { ...DEFAULTS.request, fetch: fetchWithTimeout };
  return octokit;
}
