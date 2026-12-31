import { readFileSync } from "fs";
import path from "path";
import { discordWebhook } from "../../src/notifications/discord-webhook";
import { SYNCRO_LOGO_DATA_URI } from "../../src/notifications/syncro-logo";

const TOKEN = "very-secret-webhook-token-value";
const URL_ = `https://discord.com/api/webhooks/123456789012345678/${TOKEN}`;

const reply = (status: number, body: unknown) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

describe("discordWebhook", () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn<Promise<Response>, [string, RequestInit]>();
  let logs: string[];

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as unknown as typeof fetch;
    logs = [];
    for (const level of ["log", "info", "warn", "error"] as const) {
      jest.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(JSON.stringify(args)));
    }
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
    expect(logs.join()).not.toContain(TOKEN);
  });

  it.each([
    ["a new webhook", { name: "Spidey Bot", avatar: null }, "no_picture"],
    ["a webhook with a picture", { name: "Builds", avatar: "a1b2c3" }, "has_picture"],
    ["a reply that does not say", { name: "Builds" }, "unknown"],
    ["a reply that is not JSON", "<html></html>", "unknown"],
  ])("inspect: %s", async (_name, body, state) => {
    fetchMock.mockResolvedValueOnce(reply(200, body));
    await expect(discordWebhook.inspect(URL_)).resolves.toBe(state);
    expect(fetchMock).toHaveBeenCalledWith(URL_, expect.objectContaining({ redirect: "error" }));
  });

  it.each([
    [404, 10015],
    [401, 50027],
  ])("inspect: a webhook that Discord does not know (%i, code %i)", async (status, code) => {
    fetchMock.mockResolvedValueOnce(reply(status, { message: "Unknown", code }));
    await expect(discordWebhook.inspect(URL_)).resolves.toBe("missing");
  });

  it.each([
    ["a 404 without a reason", 404, "<html>not found</html>"],
    ["a rate limit", 429, { message: "Slow down", retry_after: 1 }],
    ["a server error", 503, ""],
  ])("inspect: %s says nothing about the webhook", async (_name, status, body) => {
    fetchMock.mockResolvedValueOnce(reply(status, body));
    await expect(discordWebhook.inspect(URL_)).resolves.toBe("unknown");
  });

  it("brand: sets the Syncro name and logo", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, {}));
    await expect(discordWebhook.brand(URL_)).resolves.toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(URL_);
    expect(init).toMatchObject({ method: "PATCH", redirect: "error" });
    expect(JSON.parse(init.body as string)).toEqual({ name: "Syncro", avatar: SYNCRO_LOGO_DATA_URI });
  });

  it("brand: reports a refused change", async () => {
    fetchMock.mockResolvedValueOnce(reply(400, { code: 50035 }));
    await expect(discordWebhook.brand(URL_)).resolves.toBe(false);
  });

  it("welcome: posts one message that pings nobody, and waits until Discord has saved it", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { id: "123456789012345678" }));
    await expect(discordWebhook.welcome(URL_)).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${URL_}?wait=true`);
    expect(init).toMatchObject({ method: "POST", redirect: "error" });
    expect(JSON.parse(init.body as string)).toEqual({
      embeds: [expect.objectContaining({ title: "Syncro is connected" })],
      allowed_mentions: { parse: [] },
    });
  });

  it.each([
    ["a forum channel", 400, { code: 220001 }],
    ["a server error", 503, ""],
  ])("welcome: reports a refusal and does not try again (%s)", async (_name, status, body) => {
    fetchMock.mockResolvedValue(reply(status, body));
    await expect(discordWebhook.welcome(URL_)).resolves.toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("never throws, and keeps the URL out of the logs, when a request fails", async () => {
    fetchMock.mockRejectedValue(new TypeError(`fetch failed: ${URL_}`));
    await expect(discordWebhook.inspect(URL_)).resolves.toBe("unknown");
    await expect(discordWebhook.brand(URL_)).resolves.toBe(false);
    await expect(discordWebhook.welcome(URL_)).resolves.toBe(false);
    expect(logs.join()).toContain("TypeError");
  });

  it("sends nothing to an address that is not a Discord webhook", async () => {
    const other = "https://example.com/api/webhooks/123456789012345678/x";
    await expect(discordWebhook.inspect(other)).resolves.toBe("unknown");
    await expect(discordWebhook.brand(other)).resolves.toBe(false);
    await expect(discordWebhook.welcome(other)).resolves.toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the same logo as the website", () => {
    const file = readFileSync(path.join(__dirname, "../../web/public/syncro-logo.png"));
    expect(SYNCRO_LOGO_DATA_URI).toBe(`data:image/png;base64,${file.toString("base64")}`);
  });
});
