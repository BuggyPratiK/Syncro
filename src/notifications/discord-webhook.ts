/**
 * What Syncro does with a Discord webhook when its URL is saved: it checks that
 * the webhook exists, gives it the Syncro name and logo, so that messages do
 * not appear under the name Discord made up for it, and posts a welcome
 * message, so that the user sees at once that the channel is the right one.
 *
 * Discord names every new webhook itself, so a name does not show whether
 * somebody chose it. A picture does: a new webhook has none. A webhook with a
 * picture is therefore left alone, name included.
 *
 * The stored name and picture are changed once, instead of overriding them in
 * every message, so that later changes made in Discord stay.
 *
 * None of these functions throws: when Discord cannot be reached, the URL is still
 * saved. The URL is a bearer secret and is never logged.
 */

import { WEBHOOK_SETUP } from "../contracts/constants";
import { logger } from "../utils/logger";
import { validateDiscordWebhookUrl } from "../utils/url-validator";
import { refusalCode, WEBHOOK_GONE_CODES } from "./discord-refusal";
import { SYNCRO_LOGO_DATA_URI } from "./syncro-logo";
import type { DiscordEmbed } from "./templates/discord-embed";

/**
 * `missing`: Discord says that there is no such webhook. `unknown`: it gave no
 * usable answer, which says nothing about the webhook.
 */
export type WebhookState = "no_picture" | "has_picture" | "missing" | "unknown";

export interface DiscordWebhookClient {
  inspect(webhookUrl: string): Promise<WebhookState>;
  /** Sets the Syncro name and logo; false when Discord did not confirm it. */
  brand(webhookUrl: string): Promise<boolean>;
  /** Posts the welcome message; false when Discord did not confirm it. */
  welcome(webhookUrl: string): Promise<boolean>;
}

const WELCOME_EMBED: Pick<DiscordEmbed, "title" | "description" | "color"> = {
  title: "Syncro is connected",
  description: "Pushes and pull requests from the repositories that use this channel will appear here.",
  color: 0xb8341a,
};

/** The URL is checked again here, so that no caller can send a request to another host. */
async function request(
  step: "inspect" | "brand" | "welcome",
  rawUrl: string,
  init: RequestInit = {},
  query = "",
): Promise<Response | undefined> {
  const { valid, cleanedUrl } = validateDiscordWebhookUrl(rawUrl);
  if (!valid || !cleanedUrl) return undefined;
  try {
    return await fetch(`${cleanedUrl}${query}`, {
      ...init,
      redirect: "error",
      signal: AbortSignal.timeout(WEBHOOK_SETUP.requestTimeoutMs),
    });
  } catch (error) {
    // Only the error's name: its message could contain the URL.
    logger.warn("Discord webhook request failed", { step, error: error instanceof Error ? error.name : "unknown" });
    return undefined;
  }
}

/** The reply as text, or nothing when the connection breaks while it is read. */
const textOf = (response: Response): Promise<string> => response.text().catch(() => "");

async function inspect(webhookUrl: string): Promise<WebhookState> {
  const response = await request("inspect", webhookUrl);
  if (!response) return "unknown";
  const body = await textOf(response);
  if (!response.ok) {
    const code = refusalCode(body);
    logger.warn("Discord webhook could not be read", { status: response.status, code });
    return code !== undefined && WEBHOOK_GONE_CODES.has(code) ? "missing" : "unknown";
  }
  try {
    const { avatar } = JSON.parse(body) as { avatar?: unknown };
    if (avatar === null) return "no_picture";
    return typeof avatar === "string" ? "has_picture" : "unknown";
  } catch {
    return "unknown";
  }
}

async function brand(webhookUrl: string): Promise<boolean> {
  const response = await request("brand", webhookUrl, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: WEBHOOK_SETUP.name, avatar: SYNCRO_LOGO_DATA_URI }),
  });
  if (!response) return false;
  if (!response.ok) {
    logger.warn("Discord refused the webhook name and logo", {
      status: response.status,
      code: refusalCode(await textOf(response)),
    });
  }
  return response.ok;
}

/** Sent once and never retried: after a lost reply, a second try would post it twice. */
async function welcome(webhookUrl: string): Promise<boolean> {
  const init: RequestInit = {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ embeds: [WELCOME_EMBED], allowed_mentions: { parse: [] } }),
  };
  // Without `wait`, Discord also answers with success when it fails to save the message.
  const response = await request("welcome", webhookUrl, init, "?wait=true");
  if (!response) return false;
  if (!response.ok) {
    logger.warn("Discord refused the welcome message", {
      status: response.status,
      code: refusalCode(await textOf(response)),
    });
  }
  return response.ok;
}

export const discordWebhook: DiscordWebhookClient = { inspect, brand, welcome };
