/** The Lambda entry point hands its Logto settings to the token check. */

jest.mock("../../src/dashboard/auth", () => {
  const actual = jest.requireActual("../../src/dashboard/auth");
  return { ...actual, createAuthenticator: jest.fn(actual.createAuthenticator) };
});

import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { resetEnvCacheForTests } from "../../src/config/env";
import { createAuthenticator } from "../../src/dashboard/auth";
import { handler } from "../../src/dashboard/handler";

const request = {
  version: "2.0",
  routeKey: "$default",
  rawPath: "/api/me",
  rawQueryString: "",
  headers: {},
  requestContext: { requestId: "req-1", http: { method: "GET", path: "/api/me" } },
  isBase64Encoded: false,
} as unknown as APIGatewayProxyEventV2;

it("accepts both addresses of the Logto tenant", async () => {
  const saved = { ...process.env };
  try {
    Object.assign(process.env, {
      LOGTO_ISSUER: "https://auth.example.com/oidc",
      LOGTO_ALTERNATE_ISSUER: "https://tenant.logto.app/oidc",
      LOGTO_JWKS_URI: "https://tenant.logto.app/oidc/jwks",
      LOGTO_SPA_CLIENT_ID: "spaclientid01",
      CORS_ORIGIN: "https://syncro.vercel.app",
      GITHUB_APP_CLIENT_ID: "Iv23liTestClient01",
      GITHUB_APP_SLUG: "syncro-test",
      GITHUB_OAUTH_CLIENT_SECRET_PARAM: "/syncro/prod/dashboard/github-oauth-client-secret",
    });
    resetEnvCacheForTests();
    await handler(request);
    expect(createAuthenticator).toHaveBeenCalledWith({
      issuer: "https://auth.example.com/oidc",
      alternateIssuer: "https://tenant.logto.app/oidc",
      clientId: "spaclientid01",
      jwksUri: "https://tenant.logto.app/oidc/jwks",
    });
  } finally {
    process.env = saved;
    resetEnvCacheForTests();
  }
});
