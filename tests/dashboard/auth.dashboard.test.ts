/**
 * Logto ID-token verification: rejection matrix with locally generated
 * keys. No network access.
 */

import {
  SignJWT,
  createLocalJWKSet,
  exportJWK,
  generateKeyPair,
  errors,
  type CryptoKey,
  type JWTVerifyGetKey,
} from "jose";
import { AuthError, createAuthenticator, type AuthConfig } from "../../src/dashboard/auth";

const CONFIG: AuthConfig = {
  issuer: "https://tenant.logto.app/oidc",
  clientId: "spaclientid01",
  jwksUri: "https://tenant.logto.app/oidc/jwks",
};
const SUB = "abcdef123456";

let privateKey: CryptoKey;
let keys: JWTVerifyGetKey;
let otherPrivateKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("ES384");
  privateKey = pair.privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "ES384" };
  keys = createLocalJWKSet({ keys: [jwk] });
  otherPrivateKey = (await generateKeyPair("ES384")).privateKey;
});

interface TokenOptions {
  claims?: Record<string, unknown>;
  header?: Record<string, unknown>;
  key?: CryptoKey;
  sub?: string | null;
  issuer?: string;
  audience?: string | string[];
  expiresAt?: number;
  notBefore?: number;
}

async function token(o: TokenOptions = {}): Promise<string> {
  const nowS = Math.floor(Date.now() / 1000);
  const jwt = new SignJWT({ auth_time: nowS, ...o.claims })
    .setProtectedHeader({ alg: "ES384", kid: "k1", ...o.header })
    .setIssuer(o.issuer ?? CONFIG.issuer)
    .setAudience(o.audience ?? CONFIG.clientId)
    .setIssuedAt(nowS)
    .setExpirationTime(o.expiresAt ?? nowS + 3600);
  if (o.sub !== null) jwt.setSubject(o.sub ?? SUB);
  if (o.notBefore !== undefined) jwt.setNotBefore(o.notBefore);
  return jwt.sign(o.key ?? privateKey);
}

const authenticate = () => createAuthenticator(CONFIG, keys);

async function reason(header: string | undefined, auth = authenticate()): Promise<string> {
  const error = await auth(header).then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(AuthError);
  return (error as AuthError).reason;
}

describe("authenticate", () => {
  it("accepts a valid Logto ID token and returns the Syncro user ID", async () => {
    const user = await authenticate()(`Bearer ${await token()}`);
    expect(user).toEqual({ userId: `logto:${SUB}`, issuer: CONFIG.issuer });
  });

  it.each<[string, TokenOptions]>([
    ["a JWT typ header", { header: { typ: "JWT" } }],
    ["its audience as a list of one", { audience: [CONFIG.clientId] }],
    ["an azp naming the dashboard", { claims: { azp: CONFIG.clientId } }],
  ])("accepts a token with %s", async (_label, options) => {
    await expect(authenticate()(`Bearer ${await token(options)}`)).resolves.toMatchObject({ userId: `logto:${SUB}` });
  });

  describe("with a second address for the tenant", () => {
    const alternateIssuer = "https://auth.example.com/oidc";
    const either = () => createAuthenticator({ ...CONFIG, alternateIssuer }, keys);

    it.each([CONFIG.issuer, alternateIssuer])("accepts a token from %s and reports that address", async (issuer) => {
      expect(await either()(`Bearer ${await token({ issuer })}`)).toEqual({ userId: `logto:${SUB}`, issuer });
    });

    it.each([
      "https://other.logto.app/oidc",
      "https://auth.example.com",
      "https://auth.example.com/oidc/",
      "https://auth.example.com.evil.test/oidc",
    ])("rejects a token from %s", async (issuer) => {
      expect(await reason(`Bearer ${await token({ issuer })}`, either())).toBe("invalid_token");
    });

    it("still checks the signature and the audience", async () => {
      const forged = await token({ issuer: alternateIssuer, key: otherPrivateKey });
      const foreign = await token({ issuer: alternateIssuer, audience: "otherclient" });
      expect(await reason(`Bearer ${forged}`, either())).toBe("invalid_token");
      expect(await reason(`Bearer ${foreign}`, either())).toBe("invalid_token");
    });

    it("rejects that address when it is not configured", async () => {
      expect(await reason(`Bearer ${await token({ issuer: alternateIssuer })}`)).toBe("invalid_token");
    });
  });

  it("accepts the lowercase bearer scheme", async () => {
    await expect(authenticate()(`bearer ${await token()}`)).resolves.toMatchObject({ userId: `logto:${SUB}` });
  });

  it("allows 5 seconds of clock skew and no more", async () => {
    const nowS = Math.floor(Date.now() / 1000);
    await expect(authenticate()(`Bearer ${await token({ expiresAt: nowS - 3 })}`)).resolves.toBeDefined();
    expect(await reason(`Bearer ${await token({ expiresAt: nowS - 30 })}`)).toBe("invalid_token");
    expect(await reason(`Bearer ${await token({ notBefore: nowS + 30 })}`)).toBe("invalid_token");
  });

  it.each([
    ["absent", undefined, "missing_token"],
    ["empty", "", "missing_token"],
    ["another scheme", "Basic dXNlcjpwYXNz", "malformed_header"],
    ["no token", "Bearer ", "malformed_header"],
    ["not a JWT", "Bearer abc", "malformed_header"],
    ["extra parts", "Bearer a.b.c.d", "malformed_header"],
    ["oversized", `Bearer ${"a".repeat(5000)}.${"b".repeat(5000)}.c`, "malformed_header"],
  ])("rejects an %s authorization header", async (_label, header, expected) => {
    expect(await reason(header)).toBe(expected);
  });

  it.each<[string, TokenOptions]>([
    ["wrong issuer", { issuer: "https://other.logto.app/oidc" }],
    ["another application's audience", { audience: "otherclient" }],
    ["another application beside the dashboard", { audience: [CONFIG.clientId, "otherclient"] }],
    ["an azp naming another application", { claims: { azp: "otherclient" } }],
    ["an API resource as its audience", { audience: "https://api.syncro.test", claims: { client_id: CONFIG.clientId } }],
    ["no sub", { sub: null }],
    ["sub in the wrong format", { sub: "ABCDEF123456" }],
    ["sub too short", { sub: "abc123" }],
    ["an access-token typ", { header: { typ: "at+jwt" } }],
    ["a logout-token typ", { header: { typ: "logout+jwt" } }],
    ["foreign signing key", { key: undefined }],
  ])("rejects a token with %s", async (label, options) => {
    const t = label === "foreign signing key" ? await token({ key: otherPrivateKey }) : await token(options);
    expect(await reason(`Bearer ${t}`)).toBe("invalid_token");
  });

  it("rejects a token that lacks a required claim", async () => {
    const nowS = Math.floor(Date.now() / 1000);
    const complete = { iss: CONFIG.issuer, aud: CONFIG.clientId, sub: SUB, iat: nowS, exp: nowS + 600 };
    const sign = (claims: Record<string, unknown>) =>
      new SignJWT(claims).setProtectedHeader({ alg: "ES384", kid: "k1" }).sign(privateKey);
    await expect(authenticate()(`Bearer ${await sign(complete)}`)).resolves.toBeDefined();
    for (const claim of Object.keys(complete)) {
      const claims: Record<string, unknown> = { ...complete };
      delete claims[claim];
      expect([claim, await reason(`Bearer ${await sign(claims)}`)]).toEqual([claim, "invalid_token"]);
    }
  });

  it("rejects an opaque access token", async () => {
    expect(await reason("Bearer Vn2kF0Qm8yT3bX7cR1sL5wZ9aD4eG6hJ")).toBe("malformed_header");
  });

  it("rejects a tampered token", async () => {
    const [h, p, s] = (await token()).split(".");
    const claims = JSON.parse(Buffer.from(p, "base64url").toString());
    const forged = Buffer.from(JSON.stringify({ ...claims, sub: "zzzzzzzzzzzz" })).toString("base64url");
    expect(await reason(`Bearer ${h}.${forged}.${s}`)).toBe("invalid_token");
  });

  it("rejects alg none and HMAC tokens", async () => {
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const nowS = Math.floor(Date.now() / 1000);
    const claims = enc({ iss: CONFIG.issuer, aud: CONFIG.clientId, sub: SUB, iat: nowS, exp: nowS + 600 });
    expect(await reason(`Bearer ${enc({ alg: "none" })}.${claims}.sig`)).toBe("invalid_token");
    const hmac = await new SignJWT()
      .setProtectedHeader({ alg: "HS256", kid: "k1" })
      .setSubject(SUB)
      .setIssuer(CONFIG.issuer)
      .setAudience(CONFIG.clientId)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("shared-secret-shared-secret-32by"));
    expect(await reason(`Bearer ${hmac}`)).toBe("invalid_token");
  });

  it("reports an unreachable or timed-out key set separately from a bad token", async () => {
    const t = await token();
    const timeout: JWTVerifyGetKey = async () => {
      throw new errors.JWKSTimeout();
    };
    const httpError: JWTVerifyGetKey = async () => {
      throw new errors.JOSEError("Expected 200 OK from the JSON Web Key Set HTTP response");
    };
    const network: JWTVerifyGetKey = async () => {
      throw new TypeError("fetch failed");
    };
    for (const k of [timeout, httpError, network]) {
      expect(await reason(`Bearer ${t}`, createAuthenticator(CONFIG, k))).toBe("jwks_unavailable");
    }
  });
});
