/**
 * Operator tool for production data that no customer-facing API may change.
 *
 *   npm run operator -- suspend --workspace ws_<uuid>            (dry run)
 *   npm run operator -- suspend --workspace ws_<uuid> --apply    (asks, then writes)
 *   npm run operator -- unsuspend --user logto:abcdef123456 --apply
 *
 * Without --apply it only shows what would change. With it, the AWS account,
 * region and table are shown first and the target's ID has to be typed again.
 * There is no way to skip the question, so it cannot run unattended.
 *
 * Runs with the operator's own AWS credentials (use MFA-backed credentials).
 */

import { createInterface } from "readline/promises";
import { DescribeTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { OperatorError, type OperatorContext, type Plan } from "./plan";
import { planSuspension, type SuspensionTarget } from "./suspension";
import { isValidId } from "../../src/contracts/ids";

const COMMANDS = ["suspend", "unsuspend"] as const;
type Command = (typeof COMMANDS)[number];

const USAGE = `Usage: npm run operator -- <${COMMANDS.join("|")}> <--workspace ID | --user ID> [--apply] [--table NAME] [--region NAME]`;

export interface OperatorArgs {
  command: Command;
  target: SuspensionTarget;
  apply: boolean;
  table: string;
  region: string;
}

export function parseArgs(argv: string[], env: NodeJS.ProcessEnv = process.env): OperatorArgs {
  const [command, ...rest] = argv;
  if (!(COMMANDS as readonly string[]).includes(command)) throw new OperatorError(USAGE);

  const targets: SuspensionTarget[] = [];
  let apply = false;
  let table = env.DYNAMODB_TABLE_NAME ?? "syncro";
  let region = env.AWS_REGION ?? "ap-southeast-2";

  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    const value = (): string => {
      const v = rest[++i];
      if (v === undefined || v.startsWith("--")) throw new OperatorError(`${flag} needs a value`);
      return v;
    };
    switch (flag) {
      case "--workspace": {
        const id = value();
        if (!isValidId("workspaceId", id)) throw new OperatorError("--workspace needs an ID like ws_<uuid>");
        targets.push({ kind: "workspace", id });
        break;
      }
      case "--user": {
        const id = value();
        if (!isValidId("userId", id)) throw new OperatorError("--user needs an ID like logto:abcdef123456");
        targets.push({ kind: "user", id });
        break;
      }
      case "--apply":
        apply = true;
        break;
      case "--table":
        table = value();
        break;
      case "--region":
        region = value();
        break;
      default:
        throw new OperatorError(`Unknown option: ${flag}\n${USAGE}`);
    }
  }
  if (targets.length !== 1) throw new OperatorError(`Name exactly one target\n${USAGE}`);
  return { command: command as Command, target: targets[0], apply, table, region };
}

function planFor(ctx: OperatorContext, args: OperatorArgs): Promise<Plan> {
  return planSuspension(ctx, args.target, args.command === "suspend" ? "suspended" : "active");
}

export interface OperatorIo {
  print: (line: string) => void;
  /** The operator's answer, or `undefined` when nobody can be asked. */
  ask: (question: string) => Promise<string | undefined>;
}

/** Shows the plan and, with `--apply`, carries it out once confirmed. Returns whether anything was written. */
export async function run(client: DynamoDBClient, args: OperatorArgs, io: OperatorIo): Promise<boolean> {
  // The table's ARN names the account and region the credentials really reach.
  const described = await client.send(new DescribeTableCommand({ TableName: args.table }));
  const [, , , region, account] = (described.Table?.TableArn ?? "").split(":");
  if (!region || !account) throw new OperatorError("AWS did not say which account this table belongs to");
  io.print(`AWS account ${account}, region ${region}, table ${args.table}`);

  const plan = await planFor({ doc: DynamoDBDocumentClient.from(client), table: args.table }, args);
  plan.lines.forEach(io.print);
  if (!plan.apply) return false;
  if (!args.apply) {
    io.print("Dry run: nothing written. Add --apply to make this change.");
    return false;
  }

  const answer = await io.ask(`Type ${args.target.id} to ${args.command} it: `);
  if (answer === undefined) throw new OperatorError("Nothing written: --apply needs a terminal to confirm in");
  if (answer.trim() !== args.target.id) throw new OperatorError("Nothing written: the ID does not match");
  await plan.apply();
  io.print("Done.");
  return true;
}

async function askInTerminal(question: string): Promise<string | undefined> {
  if (!process.stdin.isTTY) return undefined;
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await terminal.question(question);
  } finally {
    terminal.close();
  }
}

async function main(): Promise<void> {
  let client: DynamoDBClient | undefined;
  try {
    const args = parseArgs(process.argv.slice(2));
    client = new DynamoDBClient({
      region: args.region,
      ...(process.env.DYNAMODB_ENDPOINT ? { endpoint: process.env.DYNAMODB_ENDPOINT } : {}),
    });
    await run(client, args, { print: (line) => console.log(line), ask: askInTerminal });
  } catch (error) {
    // AWS messages can name the operator's own identity; the error name is enough.
    console.error(error instanceof OperatorError ? error.message : `Failed: ${(error as Error)?.name ?? "error"}`);
    process.exitCode = 1;
  } finally {
    client?.destroy();
  }
}

if (require.main === module) {
  void main();
}
