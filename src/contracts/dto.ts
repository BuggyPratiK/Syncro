/**
 * Dashboard API response shapes. They never contain: Discord webhook URLs or
 * tokens, SSM parameter names/versions (`secret_ref`), ciphertext, GitHub
 * tokens or codes, state nonces of other users, or raw DynamoDB keys.
 */

import type { Role } from "./roles";
import type { SignupMode } from "./constants";

export interface Page<T> {
  items: T[];
  /** Opaque base64url cursor, valid only for the same workspace. Absent on the last page. */
  nextCursor?: string;
}

// ─── Me / bootstrap ──────────────────────────────────────────────────────────

export type ProfileStatus = "active" | "suspended";
export type WorkspaceStatus = "active" | "suspended";

export interface WorkspaceMembershipDto {
  workspaceId: string;
  role: Role;
}

/** `GET /api/me`. `profile` is absent until bootstrap. */
export interface MeDto {
  profile?: {
    status: ProfileStatus;
    createdAt: string;
  };
  /** Active memberships of active workspaces only; empty for a suspended user. */
  workspaces: WorkspaceMembershipDto[];
}

/** `POST /api/me/bootstrap`. Idempotent: an existing profile returns `created: false`. */
export interface BootstrapResponseDto {
  created: boolean;
  workspaceId: string;
}

/** Operator-only view (`scripts/set-signup-mode.ts`); never served over HTTP. */
export interface SignupConfigDto {
  mode: SignupMode;
  dailyCap: number;
  prelaunchAllowCount: number;
}

// ─── GitHub onboarding ───────────────────────────────────────────────────────

/** `POST …/github/install-url` and `POST …/github/authorize-url`. */
export interface GitHubRedirectUrlDto {
  /** GitHub URL including the single-use `state`; expires with the state. */
  url: string;
  expiresAt: string;
}

export type InstallationAccountType = "User" | "Organization";
/** `paused`: the person who connected the organization no longer administers it, so nothing is sent. */
export type InstallationStatus = "active" | "paused" | "deleted";

export interface InstallationDto {
  installationId: string;
  accountLogin: string;
  accountType: InstallationAccountType;
  status: InstallationStatus;
  claimedAt: string;
}

export interface ListingRepoDto {
  repoId: string;
  fullName: string;
  admin: boolean;
}

/** A verified listing snapshot (`GHLISTING#`); no token is stored or returned. */
export interface RepoListingDto {
  listingId: string;
  installationId: string;
  expiresAt: string;
  repos: ListingRepoDto[];
}

/** `POST …/github/claim`. `created: false` on an idempotent re-claim. */
export interface ClaimInstallationResponseDto {
  created: boolean;
  installation: InstallationDto;
  listing: RepoListingDto;
}

// ─── Repositories ────────────────────────────────────────────────────────────

export interface RepoDto {
  repoId: string;
  fullName: string;
  installationId: string;
  watchedBranch: string;
  isActive: boolean;
  /** Absent when no destination is assigned (zero targets). */
  destinationId?: string;
  createdAt: string;
  updatedAt: string;
}

// ─── Destinations ────────────────────────────────────────────────────────────

export type DestinationStatus = "pending_secret" | "active" | "inactive";
/** `webhook_deleted`: Discord reported that the webhook no longer exists. */
export type DestinationInactiveReason = "webhook_deleted";

export interface DestinationDto {
  destinationId: string;
  provider: "discord";
  displayName: string;
  /** `pending_secret` is never a delivery target. */
  status: DestinationStatus;
  /** Only on an inactive destination that Syncro turned off by itself. */
  inactiveReason?: DestinationInactiveReason;
  /** Built from the non-secret `webhook_id`, e.g. `discord.com/api/webhooks/1234…/••••`. */
  webhookUrlMasked: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * `set`: the webhook now has the Syncro name and logo. `kept`: it already had a
 * picture, so nothing was changed. `failed`: Discord did not confirm the change.
 */
export type WebhookAppearanceResult = "set" | "kept" | "failed";

/** `failed`: Discord did not confirm the message, so it may or may not be in the channel. */
export type WelcomeMessageResult = "sent" | "failed";

/** Answer to saving a webhook URL (a new destination, or a replaced URL). */
export interface SavedDestinationDto extends DestinationDto {
  /** Omitted when the request asked to leave the webhook as it is. */
  appearance?: WebhookAppearanceResult;
  /** The message posted in the channel after saving. */
  welcome?: WelcomeMessageResult;
}

// ─── History (ledger) ────────────────────────────────────────────────────────

/**
 * `processed`: the message is in the channel. `failed`: nothing was sent, and
 * `errorMessage` says why. That includes deliveries that are tried again later.
 */
export type LedgerDeliveryStatus = "processed" | "failed";

/**
 * What a delivery was about. Optional fields are omitted when not applicable,
 * and deliveries recorded before a field was added do not have it.
 */
export interface DeliverySummaryDto {
  repoFullName: string;
  eventType: string;
  branch?: string;
  action?: string;
  commitCount?: number;
  headShortSha?: string;
  prNumber?: number;
  /** First line of the head commit's message, or the pull request's title. */
  title?: string;
  /** Closed pull requests only: merged, or closed without merging. */
  merged?: boolean;
}

/** `GET …/deliveries`. Ignored deliveries are never listed. */
export interface DeliveryDto {
  deliveryId: string;
  status: LedgerDeliveryStatus;
  receivedAt: string;
  processedAt?: string;
  summary: DeliverySummaryDto;
  /** Masked, length-capped error text; never a URL, token or credential. */
  errorMessage?: string;
}
