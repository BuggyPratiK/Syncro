/**
 * Operator tool: arguments. What the commands do is covered against DynamoDB Local.
 */

import { parseArgs } from "../../scripts/operator";
import { OperatorError } from "../../scripts/operator/plan";

const WS = "ws_11111111-1111-4111-8111-111111111111";
const UID = "logto:abcdef123456";

describe("operator parseArgs", () => {
  it("is a dry run on the production table unless told otherwise", () => {
    expect(parseArgs(["suspend", "--workspace", WS], {})).toEqual({
      command: "suspend",
      target: { kind: "workspace", id: WS },
      apply: false,
      table: "syncro",
      region: "ap-southeast-2",
    });
    expect(parseArgs(["unsuspend", "--user", UID, "--apply", "--table", "t"], {})).toMatchObject({
      command: "unsuspend",
      target: { kind: "user", id: UID },
      apply: true,
      table: "t",
    });
  });

  it.each([
    [[]],
    [["remove", "--user", UID]],
    [["suspend"]],
    [["suspend", "--apply"]],
    [["suspend", "--user"]],
    [["suspend", "--user", "--apply"]],
    [["suspend", "--user", WS]],
    [["suspend", "--workspace", UID]],
    [["suspend", "--workspace", `${WS}#META`]],
    [["suspend", "--user", UID, "--workspace", WS]],
    [["suspend", "--user", UID, "--yes"]],
  ])("rejects %p", (argv) => {
    expect(() => parseArgs(argv, {})).toThrow(OperatorError);
  });
});
