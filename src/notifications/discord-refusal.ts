/** How to read Discord's reason for refusing a webhook request. */

/** Discord's error codes for "Unknown webhook" and "Invalid webhook token provided". */
export const WEBHOOK_GONE_CODES: ReadonlySet<number> = new Set([10015, 50027]);

/**
 * The specific reason Discord gives for refusing a request, if it gives one.
 * Code 0 is a general error, and a reply in another format comes from something
 * in between, such as a proxy. Neither says anything about the webhook or the
 * message: during an outage, every webhook may be answered like that.
 *
 * Codes: https://docs.discord.com/developers/topics/opcodes-and-status-codes#json
 */
export function refusalCode(body: string): number | undefined {
  try {
    const { code } = JSON.parse(body) as { code?: unknown };
    return typeof code === "number" && code > 0 ? code : undefined;
  } catch {
    return undefined;
  }
}
