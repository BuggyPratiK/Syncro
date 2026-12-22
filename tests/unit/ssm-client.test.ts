/**
 * Every place that talks to SSM uses a client with time limits. The SDK client
 * is replaced by one that records its settings; nothing reaches AWS.
 */

import { SSMClient } from "@aws-sdk/client-ssm";
import { AWS_REQUEST_TIMEOUTS } from "../../src/config/aws-timeouts";
import { resetEnvCacheForTests } from "../../src/config/env";
import { getSenderSecrets } from "../../src/config/secrets";
import { getGitHubOAuthClientSecret } from "../../src/dashboard/secrets";
import {
  createDestinationSecretReader,
  createDestinationSecretWriter,
} from "../../src/secrets/destination-secrets";

jest.mock("@aws-sdk/client-ssm", () => ({
  ...jest.requireActual("@aws-sdk/client-ssm"),
  SSMClient: jest.fn(function (this: { send: () => Promise<never> }) {
    this.send = () => Promise.reject(new Error("blocked in tests"));
  }),
}));

const EXPECTED = {
  region: "ap-southeast-2",
  maxAttempts: 2,
  requestHandler: AWS_REQUEST_TIMEOUTS,
};

describe("SSM client time limits", () => {
  const saved = { ...process.env };

  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    Object.assign(process.env, {
      LOGTO_ISSUER: "https://tenant.logto.app/oidc",
      LOGTO_JWKS_URI: "https://tenant.logto.app/oidc/jwks",
      API_AUDIENCE: "https://api.syncro.test",
      LOGTO_SPA_CLIENT_ID: "spaclientid01",
      CORS_ORIGIN: "https://syncro.vercel.app",
      GITHUB_APP_CLIENT_ID: "Iv23liTestClient01",
      GITHUB_APP_SLUG: "syncro-test",
      GITHUB_OAUTH_CLIENT_SECRET_PARAM: "/syncro/prod/dashboard/github-oauth-client-secret",
    });
    resetEnvCacheForTests();
  });

  afterEach(() => {
    process.env = { ...saved };
    resetEnvCacheForTests();
  });

  it("applies to the sender secrets", async () => {
    await expect(getSenderSecrets()).rejects.toThrow("Secret unavailable");
    expect(jest.mocked(SSMClient).mock.calls).toEqual([[EXPECTED]]);
  });

  it("applies to the dashboard OAuth client secret", async () => {
    await expect(getGitHubOAuthClientSecret()).rejects.toThrow("Secret unavailable");
    expect(jest.mocked(SSMClient).mock.calls).toEqual([[EXPECTED]]);
  });

  it("applies to the destination reader and writer, which share one client", () => {
    createDestinationSecretReader();
    createDestinationSecretWriter();
    expect(jest.mocked(SSMClient).mock.calls).toEqual([[EXPECTED]]);
  });
});
