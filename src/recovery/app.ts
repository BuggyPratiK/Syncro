import { App } from "@octokit/app";
import { getRecoveryEnv } from "../config/env";
import { readGithubAppPrivateKey } from "../config/secrets";

/** The GitHub App client of the scheduled jobs. Created for every run, so a rotated key is picked up. */
export async function createApp(): Promise<App> {
  const env = getRecoveryEnv();
  const privateKey = await readGithubAppPrivateKey(env.GITHUB_APP_PRIVATE_KEY_PARAM);
  return new App({ appId: env.GITHUB_APP_ID, privateKey });
}
