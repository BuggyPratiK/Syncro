/** Off switch for the webhook API: what it changes, and that failures are never silent. */

import { APIGatewayClient, UpdateStageCommand } from "@aws-sdk/client-api-gateway";
import { handler } from "../../src/ops/webhook-off-switch";

const ALARM = { alarmData: { alarmName: "syncro-webhook-api-flood", state: { value: "ALARM" } } };
const stageWith = (rate: number, burst: number) => ({
  methodSettings: { "*/*": { throttlingRateLimit: rate, throttlingBurstLimit: burst } },
});

describe("webhook off switch", () => {
  const saved = { ...process.env };
  let send: jest.SpyInstance;

  beforeEach(() => {
    process.env.REST_API_ID = "api123";
    process.env.STAGE_NAME = "v1";
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    send = jest.spyOn(APIGatewayClient.prototype, "send");
    send.mockResolvedValue(stageWith(0, 0));
  });

  afterEach(() => {
    process.env = { ...saved };
  });

  it("sets both limits of every route to zero", async () => {
    await handler(ALARM);

    expect(send).toHaveBeenCalledTimes(1);
    const command = send.mock.calls[0][0] as UpdateStageCommand;
    expect(command).toBeInstanceOf(UpdateStageCommand);
    expect(command.input).toEqual({
      restApiId: "api123",
      stageName: "v1",
      patchOperations: [
        { op: "replace", path: "/*/*/throttling/rateLimit", value: "0" },
        { op: "replace", path: "/*/*/throttling/burstLimit", value: "0" },
      ],
    });
  });

  it.each([
    ["the alarm has recovered", { alarmData: { state: { value: "OK" } } }],
    ["the event is not an alarm", {}],
  ])("changes nothing when %s", async (_label, event) => {
    await handler(event);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ["kept the old limits", stageWith(2, 20)],
    ["changed only one limit", stageWith(0, 20)],
    ["returned no settings", {}],
  ])("fails, so the operator is told, when API Gateway %s", async (_label, stage) => {
    send.mockResolvedValue(stage);
    await expect(handler(ALARM)).rejects.toThrow("not set to zero");
  });

  it("fails when API Gateway refuses the change", async () => {
    send.mockRejectedValue(new Error("TooManyRequestsException"));
    await expect(handler(ALARM)).rejects.toThrow("TooManyRequestsException");
  });

  it("fails when it is not configured", async () => {
    delete process.env.REST_API_ID;
    await expect(handler(ALARM)).rejects.toThrow("REST_API_ID");
    expect(send).not.toHaveBeenCalled();
  });
});
