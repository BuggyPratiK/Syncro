/**
 * Operator tool for production data that no customer-facing API may change.
 *
 *   npm run operator -- suspend --workspace ws_<uuid>            (dry run)
 *   npm run operator -- suspend --workspace ws_<uuid> --apply    (asks, then writes)
 *   npm run operator -- unsuspend --user logto:abcdef123456 --apply
 *   npm run operator -- release --installation 12345678 --apply
 *   npm run operator -- delete --workspace ws_<uuid> --apply
 *   npm run operator -- expire-history --apply
 *
 * Without --apply it only shows what would change. With it, the AWS account,
 * region and table are shown first and the target's ID (or, for a command on
 * the whole table, the table's name) has to be typed again.
 * There is no way to skip the question, so it cannot run unattended.
 *
 * Runs with the operator's own AWS credentials (use MFA-backed credentials).
 */

import { createInterface } from "readline/promises";
import { DescribeTableCommand, DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { SSMClient } from "@aws-sdk/client-ssm";
import { planDeletion } from "./delete";
import { planHistoryExpiry } from "./expire-history";
import { OperatorError, type OperatorContext, type Plan } from "./plan";
import { planAccountRelease, planInstallationRelease, planRepositoryRelease } from "./release";
import { planSuspension } from "./suspension";
import { isValidId, type IdKind } from "../../src/contracts/ids";

/** What a command can act on. Each is also the name of its option. */
const TARGETS = {
  workspace: { id: "workspaceId", example: "ws_<uuid>" },
  user: { id: "userId", example: "logto:abcdef123456" },
  "github-account": { id: "githubId", example: "12345678" },
  installation: { id: "githubId", example: "12345678" },
  repository: { id: "githubId", example: "12345678" },
} as const satisfies Record<string, { id: IdKind; example: string }>;
type TargetKind = keyof typeof TARGETS;

/** A command on one target, or on the whole table. */
type CommandKind = TargetKind | "table";

type Planner = (ctx: OperatorContext, id: string) => Promise<Plan>;

const COMMANDS: Record<string, Partial<Record<CommandKind, Planner>>> = {
  suspend: {
    workspace: (ctx, id) => planSuspension(ctx, { kind: "workspace", id }, "suspended"),
    user: (ctx, id) => planSuspension(ctx, { kind: "user", id }, "suspended"),
  },
  unsuspend: {
    workspace: (ctx, id) => planSuspension(ctx, { kind: "workspace", id }, "active"),
    user: (ctx, id) => planSuspension(ctx, { kind: "user", id }, "active"),
  },
  release: {
    "github-account": planAccountRelease,
    installation: planInstallationRelease,
    repository: planRepositoryRelease,
  },
  delete: { workspace: planDeletion },
  "expire-history": { table: planHistoryExpiry },
};

const USAGE = [
  "Usage: npm run operator -- <command> <target> [--apply] [--table NAME] [--region NAME]",
  ...Object.entries(COMMANDS).map(
    ([command, planners]) =>
      `  ${command} ${Object.keys(planners)
        .filter((kind) => kind !== "table")
        .map((kind) => `--${kind} ID`)
        .join(" | ")}`,
  ),
].join("\n");

export interface OperatorArgs {
  command: string;
  target: { kind: CommandKind; id: string };
  apply: boolean;
  table: string;
  region: string;
  paramPrefix: string;
}

export interface OperatorClients {
  dynamo: DynamoDBClient;
  ssm: OperatorContext["ssm"];
}

export function parseArgs(argv: string[], env: NodeJS.ProcessEnv = process.env): OperatorArgs {
  const [command, ...rest] = argv;
  if (!Object.hasOwn(COMMANDS, command ?? "")) throw new OperatorError(USAGE);

  const targets: OperatorArgs["target"][] = [];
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
      case "--apply":
        apply = true;
        break;
      case "--table":
        table = value();
        break;
      case "--region":
        region = value();
        break;
      default: {
        const kind = flag.slice(2) as TargetKind;
        if (!flag.startsWith("--") || !Object.hasOwn(COMMANDS[command], kind)) {
          throw new OperatorError(`Unknown option for ${command}: ${flag}\n${USAGE}`);
        }
        const id = value();
        if (!isValidId(TARGETS[kind].id, id)) throw new OperatorError(`${flag} needs an ID like ${TARGETS[kind].example}`);
        targets.push({ kind, id });
      }
    }
  }
  if (COMMANDS[command].table) targets.push({ kind: "table", id: table });
  if (targets.length !== 1) throw new OperatorError(`Name exactly one target\n${USAGE}`);
  return { command, target: targets[0], apply, table, region, paramPrefix: env.SSM_PARAM_PREFIX ?? "/syncro/prod" };
}

export interface OperatorIo {
  print: (line: string) => void;
  /** The operator's answer, or `undefined` when nobody can be asked. */
  ask: (question: string) => Promise<string | undefined>;
}

/** Shows the plan and, with `--apply`, carries it out once confirmed. Returns whether anything was written. */
export async function run({ dynamo, ssm }: OperatorClients, args: OperatorArgs, io: OperatorIo): Promise<boolean> {
  // The table's ARN names the account and region the credentials really reach.
  const described = await dynamo.send(new DescribeTableCommand({ TableName: args.table }));
  const [, , , region, account] = (described.Table?.TableArn ?? "").split(":");
  if (!region || !account) throw new OperatorError("AWS did not say which account this table belongs to");
  io.print(`AWS account ${account}, region ${region}, table ${args.table}`);

  const plan = await COMMANDS[args.command][args.target.kind]!(
    { doc: DynamoDBDocumentClient.from(dynamo), table: args.table, ssm, paramPrefix: args.paramPrefix },
    args.target.id,
  );
  plan.lines.forEach(io.print);
  if (!plan.apply) return false;
  if (!args.apply) {
    io.print("Dry run: nothing written. Add --apply to make this change.");
    return false;
  }

  const answer = await io.ask(`Type ${args.target.id} to confirm: `);
  if (answer === undefined) throw new OperatorError("Nothing written: --apply needs a terminal to confirm in");
  if (answer.trim() !== args.target.id) throw new OperatorError("Nothing written: that does not match");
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
  let clients: { dynamo: DynamoDBClient; ssm: SSMClient } | undefined;
  try {
    const args = parseArgs(process.argv.slice(2));
    clients = {
      dynamo: new DynamoDBClient({
        region: args.region,
        ...(process.env.DYNAMODB_ENDPOINT ? { endpoint: process.env.DYNAMODB_ENDPOINT } : {}),
      }),
      ssm: new SSMClient({ region: args.region }),
    };
    await run(clients, args, { print: (line) => console.log(line), ask: askInTerminal });
  } catch (error) {
    // AWS messages can name the operator's own identity; the error name is enough.
    console.error(error instanceof OperatorError ? error.message : `Failed: ${(error as Error)?.name ?? "error"}`);
    process.exitCode = 1;
  } finally {
    clients?.dynamo.destroy();
    clients?.ssm.destroy();
  }
}

if (require.main === module) {
  void main();
}
