/**
 * Session renewal with the real Logto SDK and a local stand-in for Logto's
 * server. The dashboard API accepts only a current ID token, and the SDK renews
 * that one only as part of renewing its access token.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { useAuth } from "./auth-context";
import { LogtoAuth } from "./logto-auth";
import { RequireAuth } from "./RequireAuth";

const ES384 = { name: "ECDSA", namedCurve: "P-384", hash: "SHA-384" };
const HOUR = 3600;

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
const encode = (value: object) => base64url(new TextEncoder().encode(JSON.stringify(value)));

interface Answer {
  status?: number;
  body: unknown;
}

let server: Server;
let endpoint: string;
let issuer: string;
let keys: CryptoKeyPair;
/** The refresh tokens Logto was sent, in order. */
let renewals: string[];
/** Lets a test decide when, and with what, Logto answers a renewal. */
let answerRenewal: () => Promise<Answer>;

async function idToken(name: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: issuer, aud: "app1", sub: name, iat: now, exp: now + HOUR };
  const input = `${encode({ alg: "ES384", kid: "k1" })}.${encode(claims)}`;
  const signature = await crypto.subtle.sign(ES384, keys.privateKey, new TextEncoder().encode(input));
  return `${input}.${base64url(new Uint8Array(signature))}`;
}

const subject = (token: string | null) =>
  token && (JSON.parse(atob(token.split(".")[1]!.replace(/-/g, "+").replace(/_/g, "/"))) as { sub: string }).sub;

async function answer(path: string | undefined, body: string): Promise<Answer> {
  switch (path) {
    case "/oidc/.well-known/openid-configuration":
      return {
        body: {
          issuer,
          jwks_uri: `${issuer}/jwks`,
          token_endpoint: `${issuer}/token`,
          authorization_endpoint: `${issuer}/auth`,
          userinfo_endpoint: `${issuer}/me`,
          end_session_endpoint: `${issuer}/session/end`,
          revocation_endpoint: `${issuer}/token/revocation`,
        },
      };
    case "/oidc/jwks": {
      const key = await crypto.subtle.exportKey("jwk", keys.publicKey);
      return { body: { keys: [{ ...key, kid: "k1", alg: "ES384", use: "sig" }] } };
    }
    case "/oidc/token":
      renewals.push(new URLSearchParams(body).get("refresh_token") ?? "none");
      return answerRenewal();
    default:
      return { status: 404, body: {} };
  }
}

beforeAll(async () => {
  keys = await crypto.subtle.generateKey(ES384, true, ["sign", "verify"]);
  server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => (body += String(chunk)));
    request.on("end", async () => {
      const result = await answer(request.url, body);
      response.writeHead(result.status ?? 200, { "content-type": "application/json" });
      response.end(JSON.stringify(result.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  issuer = `${endpoint}/oidc`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  renewals = [];
  answerRenewal = async () => ({
    body: {
      access_token: "opaque",
      id_token: await idToken(`renewal ${renewals.length}`),
      refresh_token: `refresh ${renewals.length}`,
      scope: "openid offline_access",
      expires_in: HOUR,
    },
  });
  localStorage.setItem("logto:app1:idToken", await idToken("sign-in"));
  localStorage.setItem("logto:app1:refreshToken", "refresh 0");
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

async function openApp() {
  let read: () => Promise<string | null> = async () => null;
  function Screen() {
    const { getIdToken } = useAuth();
    const [text, setText] = useState("");
    return (
      <>
        <input aria-label="Name" value={text} onChange={(e) => setText(e.target.value)} />
        <button onClick={() => (read = getIdToken)}>ready</button>
      </>
    );
  }
  render(
    <LogtoAuth config={{ logtoEndpoint: endpoint, logtoAppId: "app1", apiBase: "https://api.example.com" }}>
      <RequireAuth>
        <Screen />
      </RequireAuth>
    </LogtoAuth>,
  );
  await userEvent.click(await screen.findByRole("button", { name: "ready" }));
  return async () => subject(await read());
}

it("renews the ID token once an hour, however many requests need it", async () => {
  const token = await openApp();
  await expect(Promise.all([token(), token(), token()])).resolves.toEqual(["renewal 1", "renewal 1", "renewal 1"]);

  vi.setSystemTime(Date.now() + (HOUR - 5) * 1000);
  await expect(token()).resolves.toBe("renewal 1");
  expect(renewals).toEqual(["refresh 0"]);

  vi.setSystemTime(Date.now() + 10 * 1000);
  await expect(token()).resolves.toBe("renewal 2");
  expect(renewals).toEqual(["refresh 0", "refresh 1"]);
});

it("keeps the screen and what the user typed during a slow renewal", async () => {
  const token = await openApp();
  await userEvent.type(screen.getByLabelText("Name"), "Team alerts");
  const field = screen.getByLabelText("Name");

  const renewed = answerRenewal;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  answerRenewal = async () => {
    await held;
    return renewed();
  };
  const pending = token();
  await waitFor(() => expect(renewals).toHaveLength(1));
  expect(screen.getByLabelText("Name")).toBe(field);

  release();
  await expect(pending).resolves.toBe("renewal 1");
  expect(screen.getByLabelText("Name")).toBe(field);
  expect(field).toHaveValue("Team alerts");
});

it("gives no token, rather than the old one, when Logto refuses the renewal", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const token = await openApp();
  answerRenewal = async () => ({ status: 400, body: { code: "oidc.invalid_grant", message: "Grant request is invalid." } });
  await expect(token()).resolves.toBeNull();
});
