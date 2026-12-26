import { DiscordProvider } from "../../src/notifications/providers/discord.provider";
import { NotificationPayload } from "../../src/types/notification.types";

const mockPayload: NotificationPayload = {
  type: "push",
  repoFullName: "acme/syncro",
  repoUrl: "https://github.com/acme/syncro",
  branch: "main",
  pusherName: "pratik",
  commits: [
    {
      sha: "a81f23c",
      shortSha: "a81f23c",
      message: "feat: add discord notifications",
      url: "https://github.com/acme/syncro/commit/a81f23c",
      authorName: "Pratik",
    },
  ],
  totalAdditions: 10,
  totalDeletions: 2,
  totalFilesChanged: 1,
  changedFiles: ["src/notifications/providers/discord.provider.ts"],
  compareUrl: "https://github.com/acme/syncro/compare/a...b",
  timestamp: "2026-10-15T00:00:00Z",
};

// Explicit target for every send: the provider has no global/default URL.
const TARGET_URL = "https://discord.com/api/webhooks/123456789012345678/mock-token";

describe("DiscordProvider", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      DYNAMODB_TABLE_NAME: "test-table",
      GITHUB_APP_ID: "123",
    };
  });

  afterAll(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it("returns success: true when Discord API responds with 204 No Content", async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      status: 204,
    } as any);

    const provider = new DiscordProvider();
    const result = await provider.send(mockPayload, TARGET_URL);

    expect(result.success).toBe(true);
    expect(result.channel).toBe("discord");
    expect(result.retried).toBe(false);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("asks Discord to confirm the message and returns its ID", async () => {
    const id = "1300000000000000001";
    global.fetch = jest.fn().mockResolvedValueOnce(Response.json({ id, content: "" }));

    const result = await new DiscordProvider().send(mockPayload, TARGET_URL);

    expect(global.fetch).toHaveBeenCalledWith(`${TARGET_URL}?wait=true`, expect.anything());
    expect(result).toMatchObject({ success: true, messageId: id });
  });

  it.each([
    ["is not JSON", () => new Response("<html>")],
    ["has no usable ID", () => Response.json({ id: "not-an-id" })],
    [
      "breaks off",
      () => new Response(new ReadableStream({ start: (c) => c.error(new Error("connection lost")) })),
    ],
  ])("does not send again when the reply to a saved message %s", async (_case, reply) => {
    global.fetch = jest.fn().mockImplementation(async () => reply());

    const result = await new DiscordProvider({ initialDelayMs: 1 }).send(mockPayload, TARGET_URL);

    expect(result.success).toBe(true);
    expect(result.messageId).toBeUndefined();
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("handles rate limiting (429) by waiting and retrying once", async () => {
    const setTimeoutSpy = jest
      .spyOn(global, "setTimeout")
      .mockImplementation((fn: any) => {
        fn();
        return 0 as any;
      });

    const rateLimitResponse = {
      ok: false,
      status: 429,
      headers: {
        get: (header: string) => (header.toLowerCase() === "retry-after" ? "0.05" : null),
      },
    };
    const successResponse = {
      ok: true,
      status: 200,
    };

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(rateLimitResponse as any)
      .mockResolvedValueOnce(successResponse as any);

    const provider = new DiscordProvider();
    const result = await provider.send(mockPayload, TARGET_URL);

    expect(result.success).toBe(true);
    expect(result.channel).toBe("discord");
    expect(result.retried).toBe(true);
    expect(global.fetch).toHaveBeenCalledTimes(2);

    setTimeoutSpy.mockRestore();
  });

  it("returns success: false when Discord returns error code and retries fail", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: jest.fn().mockResolvedValue("Internal Server Error"),
    } as any);

    const provider = new DiscordProvider();
    const result = await provider.send(mockPayload, TARGET_URL);

    expect(result.success).toBe(false);
    expect(result.channel).toBe("discord");
    expect(result.error).toContain("Discord API error 500");
    expect(result.temporary).toBe(true);
  });

  it("does not retry permanent client errors (400, 401, 404) and returns immediately", async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: jest.fn().mockResolvedValue("Bad Request: Invalid Embed"),
    } as any);

    const provider = new DiscordProvider();
    const result = await provider.send(mockPayload, TARGET_URL);

    expect(result.success).toBe(false);
    expect(result.channel).toBe("discord");
    expect(result.statusCode).toBe(400);
    expect(result.retried).toBe(false);
    expect(result.error).toContain("Discord API error 400: Bad Request: Invalid Embed");
    expect(result.temporary).toBeUndefined();
    // Verified: Called ONLY ONCE — no retries for permanent errors!
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a deleted webhook", 404, '{"message": "Unknown Webhook", "code": 10015}', { gone: true, code: 10015 }],
    ["an invalid token", 401, '{"message": "Invalid Webhook Token", "code": 50027}', { gone: true, code: 50027 }],
    ["a rejected message", 400, '{"message": "Invalid Form Body", "code": 50035}', { code: 50035 }],
    ["a malformed message", 400, '{"message": "400: Bad Request", "code": 0}', {}],
    ["another refusal with a reason", 403, '{"message": "Missing Access", "code": 50001}', { code: 50001 }],
    // Without a reason from Discord, nothing is known about the webhook or the message.
    ["a general 404", 404, '{"message": "404: Not Found", "code": 0}', { temporary: true }],
    ["a general 401", 401, '{"message": "401: Unauthorized", "code": 0}', { temporary: true }],
    ["a 404 that is not from Discord", 404, "<html>Not Found</html>", { temporary: true }],
    ["a block by a proxy", 403, "error code: 1020", { temporary: true }],
  ] as Array<[string, number, string, { gone?: true; temporary?: true; code?: number }]>)("tells what %s means", async (_label, status, body, expected) => {
    global.fetch = jest.fn().mockResolvedValue(new Response(body, { status }));

    const result = await new DiscordProvider().send(mockPayload, TARGET_URL);

    expect(result.success).toBe(false);
    expect(result.targetGone).toBe(expected.gone);
    expect(result.temporary).toBe(expected.temporary);
    expect(result.code).toBe(expected.code);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("handles transient 5xx errors by retrying with backoff", async () => {
    const setTimeoutSpy = jest
      .spyOn(global, "setTimeout")
      .mockImplementation((fn: any) => {
        fn();
        return 0 as any;
      });

    const error500 = {
      ok: false,
      status: 500,
      text: jest.fn().mockResolvedValue("Internal Server Error"),
    };
    const success200 = {
      ok: true,
      status: 200,
    };

    global.fetch = jest
      .fn()
      .mockResolvedValueOnce(error500 as any)
      .mockResolvedValueOnce(success200 as any);

    const provider = new DiscordProvider({ initialDelayMs: 10 });
    const result = await provider.send(mockPayload, TARGET_URL);

    expect(result.success).toBe(true);
    expect(result.retried).toBe(true);
    expect(result.retryCount).toBe(1);
    expect(global.fetch).toHaveBeenCalledTimes(2);

    setTimeoutSpy.mockRestore();
  });

  it("handles transient network errors by retrying with backoff", async () => {
    const setTimeoutSpy = jest
      .spyOn(global, "setTimeout")
      .mockImplementation((fn: any) => {
        fn();
        return 0 as any;
      });

    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new Error("fetch failed (ECONNRESET)"))
      .mockResolvedValueOnce({ ok: true, status: 204 } as any);

    const provider = new DiscordProvider({ initialDelayMs: 10 });
    const result = await provider.send(mockPayload, TARGET_URL);

    expect(result.success).toBe(true);
    expect(result.retried).toBe(true);
    expect(result.retryCount).toBe(1);
    expect(global.fetch).toHaveBeenCalledTimes(2);

    setTimeoutSpy.mockRestore();
  });

  it("aborts rate limit retry when retry-after exceeds maxRetryDelayMs", async () => {
    const rateLimitResponse = {
      ok: false,
      status: 429,
      headers: {
        get: (h: string) => (h.toLowerCase() === "retry-after" ? "60" : null), // 60 seconds!
      },
      text: jest.fn().mockResolvedValue("You are being rate limited."),
    };

    global.fetch = jest.fn().mockResolvedValue(rateLimitResponse as any);

    const provider = new DiscordProvider({ maxRetryDelayMs: 2000 });
    const result = await provider.send(mockPayload, TARGET_URL);

    expect(result.success).toBe(false);
    expect(result.statusCode).toBe(429);
    expect(result.error).toContain("exceeds max delay");
    expect(result.temporary).toBe(true);
    // Did NOT sleep or retry
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("by default waits at most one second for a rate limit to pass", async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response("Rate limited", { status: 429, headers: { "retry-after": "1.1" } }),
    );

    const result = await new DiscordProvider().send(mockPayload, TARGET_URL);

    expect(result).toMatchObject({ success: false, temporary: true, statusCode: 429 });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("aborts rate limit retry when remaining execution budget is insufficient", async () => {
    const rateLimitResponse = {
      ok: false,
      status: 429,
      headers: {
        get: (h: string) => (h.toLowerCase() === "retry-after" ? "0.8" : null), // 800ms
      },
      text: jest.fn().mockResolvedValue("Rate limited"),
    };

    global.fetch = jest.fn().mockResolvedValue(rateLimitResponse as any);

    // Only 2500ms left in Lambda; 800ms + 2000ms safety buffer > 2500ms
    const provider = new DiscordProvider({
      getRemainingTimeMs: () => 2500,
    });
    const result = await provider.send(mockPayload, TARGET_URL);

    expect(result.success).toBe(false);
    expect(result.statusCode).toBe(429);
    expect(result.error).toContain("exceeds execution budget");
    expect(result.temporary).toBe(true);
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("redacts secret tokens from Discord webhook URLs in error messages", async () => {
    global.fetch = jest.fn().mockRejectedValue(
      new Error("Failed to post to https://discord.com/api/webhooks/1234567890/super_secret_token_val"),
    );

    const provider = new DiscordProvider({ maxRetries: 0 });
    const result = await provider.send(mockPayload, TARGET_URL);

    expect(result.success).toBe(false);
    expect(result.error).toContain("https://discord.com/api/webhooks/1234567890/[REDACTED]");
    expect(result.error).not.toContain("super_secret_token_val");
  });

  it("returns failure when missing Discord webhook URL", async () => {
    const provider = new DiscordProvider();
    const result = await provider.send(mockPayload, "");

    expect(result.success).toBe(false);
    expect(result.error).toBe("Missing Discord webhook URL");
  });

  it("formats and delivers pull_request payloads using buildPrEmbed", async () => {
    let capturedBody = "";
    global.fetch = jest.fn().mockImplementation((_url, options) => {
      capturedBody = options.body;
      return Promise.resolve({ ok: true, status: 200 } as any);
    });

    const prPayload: NotificationPayload = {
      type: "pull_request",
      repoFullName: "acme/syncro",
      repoUrl: "https://github.com/acme/syncro",
      branch: "main",
      pusherName: "pratik",
      commits: [],
      totalAdditions: 45,
      totalDeletions: 12,
      totalFilesChanged: 2,
      changedFiles: [],
      compareUrl: "https://github.com/acme/syncro/pull/99",
      timestamp: "2026-11-08T10:00:00Z",
      pullRequest: {
        action: "opened",
        number: 99,
        title: "feat: add pr notifications",
        url: "https://github.com/acme/syncro/pull/99",
        authorName: "pratik",
        baseBranch: "main",
        headBranch: "feature/pr",
      },
    };

    const provider = new DiscordProvider();
    const result = await provider.send(prPayload, TARGET_URL);

    expect(result.success).toBe(true);
    expect(capturedBody).toContain("PR #99 opened - acme/syncro");
  });

  it("sends to repository webhook URL passed as targetUrl parameter", async () => {
    let capturedUrl = "";
    let capturedOptions: any;
    global.fetch = jest.fn().mockImplementation((url, options) => {
      capturedUrl = String(url);
      capturedOptions = options;
      return Promise.resolve({ ok: true, status: 200 } as any);
    });

    const customRepoWebhook = "https://discord.com/api/webhooks/987654321098765432/custom-repo-channel";
    const provider = new DiscordProvider();
    const result = await provider.send(mockPayload, customRepoWebhook);

    expect(result.success).toBe(true);
    expect(capturedUrl).toBe(`${customRepoWebhook}?wait=true`);
    expect(capturedOptions.redirect).toBe("error");
    // GitHub text can contain "@everyone" or a user mention; none may ping.
    expect(JSON.parse(capturedOptions.body).allowed_mentions).toEqual({ parse: [] });
  });

  it("rejects malicious or invalid webhook URLs with SSRF protection", async () => {
    const provider = new DiscordProvider();
    const badUrl = "http://internal-metadata.aws/secret";
    const result = await provider.send(mockPayload, badUrl);

    expect(result.success).toBe(false);
    expect(result.error).toContain("Invalid Discord webhook URL");
  });
});