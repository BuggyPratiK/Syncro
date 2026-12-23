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
      paramPrefix: "/syncro/prod",
    });
    expect(parseArgs(["unsuspend", "--user", UID, "--apply", "--table", "t"], {})).toMatchObject({
      command: "unsuspend",
      target: { kind: "user", id: UID },
      apply: true,
      table: "t",
    });
  });

  it("takes no target for a command on the whole table, which is confirmed by the table's name", () => {
    expect(parseArgs(["expire-history"], {})).toMatchObject({ target: { kind: "table", id: "syncro" }, apply: false });
    expect(parseArgs(["expire-history", "--table", "t"], {})).toMatchObject({ target: { kind: "table", id: "t" }, table: "t" });
  });

  it("takes a GitHub ID for each kind of claim", () => {
    for (const kind of ["github-account", "installation", "repository"]) {
      expect(parseArgs(["release", `--${kind}`, "123"], {})).toMatchObject({ command: "release", target: { kind, id: "123" } });
    }
  });

  it.each([
    [[]],
    [["constructor", "--user", UID]],
    [["release", "--workspace", WS]],
    [["delete", "--user", UID]],
    [["expire-history", "--workspace", WS]],
    [["suspend", "--table", "t"]],
    [["release", "--repository", "octo/repo"]],
    [["release", "--installation", "1", "--repository", "2"]],
    [["suspend", "--repository", "123"]],
    [["suspend", "--constructor", "123"]],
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
