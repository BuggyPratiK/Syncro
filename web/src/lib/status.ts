/**
 * Status vocabulary. Every label is paired with a glyph by `StatusMark`.
 *
 * The delivery list returns only `processed` and `failed` deliveries. A
 * delivery that ended without a Discord message is listed as failed with the
 * reason, whether it is tried again later or not, so `processed` means that
 * Discord accepted the message.
 */

import type { DestinationStatus, LedgerDeliveryStatus } from "@contracts";
import type { StatusKind } from "../components/StatusMark";

export interface StatusView {
  kind: StatusKind;
  label: string;
}

/** Outbound notification states (handoff vocabulary). */
export function notificationStatus(status: "sent" | "failed" | "pending", retryCount = 0): StatusView {
  switch (status) {
    case "sent":
      return { kind: "ok", label: "Delivered" };
    case "failed":
      return { kind: "failed", label: "Failed" };
    case "pending":
      return { kind: "pending", label: retryCount > 0 ? `Pending · retry ${retryCount}` : "Pending" };
  }
}

/** An ignored delivery always carries its reason. */
export function ignoredStatus(reason: string): StatusView {
  return { kind: "ignored", label: `Ignored · ${reason}` };
}

export function deliveryStatus(status: LedgerDeliveryStatus): StatusView {
  return status === "processed" ? { kind: "ok", label: "Sent" } : { kind: "failed", label: "Failed" };
}

export function repoStatus(isActive: boolean): StatusView {
  return isActive ? { kind: "ok", label: "Active" } : { kind: "ignored", label: "Paused" };
}

export function destinationStatus(status: DestinationStatus): StatusView {
  switch (status) {
    case "active":
      return { kind: "ok", label: "Active" };
    case "inactive":
      return { kind: "ignored", label: "Inactive" };
    case "pending_secret":
      return { kind: "pending", label: "Setup incomplete" };
  }
}
