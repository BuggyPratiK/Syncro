import { cancellationReasons } from "../../src/db/dynamo-errors";
import { sendTransaction, type TxItem } from "../../src/db/transaction";
import { OperatorError, type OperatorContext } from "./plan";

/** Applies one step of a longer change: all `items` or none. */
export async function write(ctx: OperatorContext, items: TxItem[]): Promise<void> {
  try {
    await sendTransaction(items, ctx.doc);
  } catch (error) {
    if (!cancellationReasons(error).some((r) => r.code === "ConditionalCheckFailed")) throw error;
    throw new OperatorError("Stopped: the workspace changed meanwhile. Run it again to see and finish what is left.");
  }
}
