/** Off switch for the dashboard API: what it changes, and that failures are never silent. */

import { ApiGatewayV2Client, UpdateApiCommand } from "@aws-sdk/client-apigatewayv2";
import { handler } from "../../src/ops/dashboard-off-switch";

const ALARM = { alarmData: { alarmName: "syncro-dashboard-api-flood", state: { value: "ALARM" } } };

describe("dashboard off switch", () => {
  const saved = { ...process.env };
  let send: jest.SpyInstance;

  beforeEach(() => {
    process.env.API_ID = "api123";
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    send = jest.spyOn(ApiGatewayV2Client.prototype, "send");
    send.mockResolvedValue({ DisableExecuteApiEndpoint: true });
  });

  afterEach(() => {
    process.env = { ...saved };
  });

  it("disables the endpoint and changes nothing else", async () => {
    await handler(ALARM);

    expect(send).toHaveBeenCalledTimes(1);
    const command = send.mock.calls[0][0] as UpdateApiCommand;
    expect(command).toBeInstanceOf(UpdateApiCommand);
    expect(command.input).toEqual({ ApiId: "api123", DisableExecuteApiEndpoint: true });
  });

  it.each([
    ["the alarm has recovered", { alarmData: { state: { value: "OK" } } }],
    ["the event is not an alarm", {}],
  ])("changes nothing when %s", async (_label, event) => {
    await handler(event);
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ["left the endpoint on", { DisableExecuteApiEndpoint: false }],
    ["returned no settings", {}],
  ])("fails, so the operator is told, when API Gateway %s", async (_label, api) => {
    send.mockResolvedValue(api);
    await expect(handler(ALARM)).rejects.toThrow("not disabled");
  });

  it("fails when API Gateway refuses the change", async () => {
    send.mockRejectedValue(new Error("TooManyRequestsException"));
    await expect(handler(ALARM)).rejects.toThrow("TooManyRequestsException");
  });

  it("fails when it is not configured", async () => {
    delete process.env.API_ID;
    await expect(handler(ALARM)).rejects.toThrow("API_ID");
    expect(send).not.toHaveBeenCalled();
  });
});
