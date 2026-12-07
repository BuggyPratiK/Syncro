/**
 * Clipboard writes for non-secret identifiers only (delivery IDs, commit
 * SHAs). Webhook URLs, masked or not, must never be passed here.
 * Resolves false when the browser refuses access, so callers can say so.
 */
export async function copyText(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}
