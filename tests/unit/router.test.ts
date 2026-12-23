import { routeWebhookEvent } from "../../src/webhooks/router";
import * as handlers from "../../src/webhooks/handlers";
import { APIGatewayProxyEvent } from "aws-lambda";

jest.mock("../../src/webhooks/handlers", () => ({
  handlePushEvent: jest.fn().mockResolvedValue(undefined),
  handlePullRequestEvent: jest.fn().mockResolvedValue(undefined),
  handleInstallationEvent: jest.fn().mockResolvedValue(undefined),
}));

describe("routeWebhookEvent", () => {
  function createEvent(headers: Record<string, string>): APIGatewayProxyEvent {
    return {
      headers,
      multiValueHeaders: {},
      httpMethod: "POST",
      isBase64Encoded: false,
      path: "/webhooks/github",
      pathParameters: null,
      queryStringParameters: null,
      multiValueQueryStringParameters: null,
      stageVariables: null,
      requestContext: {} as any,
      resource: "",
      body: null,
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("returns handled: false when X-GitHub-Event header is missing", async () => {
    const event = createEvent({});
    const result = await routeWebhookEvent(event, {}, "delivery-1");
    expect(result.handled).toBe(false);
    expect(handlers.handlePushEvent).not.toHaveBeenCalled();
  });

  it("returns handled: false for unsupported events (e.g., issues)", async () => {
    const event = createEvent({ "x-github-event": "issues" });
    const result = await routeWebhookEvent(event, {}, "delivery-1");
    expect(result.handled).toBe(false);
    expect(result.eventType).toBe("issues");
    expect(handlers.handlePushEvent).not.toHaveBeenCalled();
  });

  it("dispatches push events to handlePushEvent and returns handled: true", async () => {
    const event = createEvent({ "x-github-event": "push" });
    const payload = {
      repository: { id: 12345 },
      installation: { id: 9999 },
    };

    const result = await routeWebhookEvent(event, payload, "delivery-1");
    expect(result.handled).toBe(true);
    expect(result.eventType).toBe("push");
    expect(handlers.handlePushEvent).toHaveBeenCalledWith(payload, "delivery-1", 9999, undefined);
  });

  it("dispatches installation events to handleInstallationEvent", async () => {
    const payload = { action: "deleted", installation: { id: 9999 } };

    const result = await routeWebhookEvent(createEvent({ "x-github-event": "installation" }), payload, "delivery-1");

    expect(result).toEqual({ handled: true, eventType: "installation" });
    expect(handlers.handleInstallationEvent).toHaveBeenCalledWith(payload, "delivery-1");
  });

  it("dispatches pull_request events to handlePullRequestEvent and returns handled: true", async () => {
    const event = createEvent({ "x-github-event": "pull_request" });
    const payload = {
      repository: { id: 12345 },
      action: "opened",
      pull_request: { number: 10 },
    };

    const result = await routeWebhookEvent(event, payload, "delivery-pr-1");
    expect(result.handled).toBe(true);
    expect(result.eventType).toBe("pull_request");
    // No installation in the payload: passed through as undefined (the handler then ignores it).
    expect(handlers.handlePullRequestEvent).toHaveBeenCalledWith(payload, "delivery-pr-1", undefined, undefined);
  });

  it("passes the payload's installation ID to the pull_request handler", async () => {
    const event = createEvent({ "x-github-event": "pull_request" });
    const payload = { repository: { id: 12345 }, installation: { id: 9999 }, action: "opened", pull_request: { number: 10 } };
    await routeWebhookEvent(event, payload, "delivery-pr-2");
    expect(handlers.handlePullRequestEvent).toHaveBeenCalledWith(payload, "delivery-pr-2", 9999, undefined);
  });
});