/**
 * The parts of adding or replacing a Discord webhook that explain it: what to
 * do in Discord, whether Syncro may set the webhook's name and picture, and
 * what did not work afterwards.
 *
 * The steps say that the name and picture can be skipped, because by the time
 * somebody comes back to paste the URL they have already been to Discord.
 */

import type { SavedDestinationDto } from "@contracts";
import { useId, type ReactNode } from "react";
import { StatusMark } from "../components/StatusMark";
import { SectionHeader } from "../components/ui";
import { hasWebhookProblem } from "../lib/webhook-appearance";
import { DOCS_LINKS } from "../paths";

/** A label as it is written in Discord. */
function InDiscord({ children }: { children: ReactNode }) {
  return <strong className="font-semibold">{children}</strong>;
}

/** Opens beside the form, so that nothing typed is lost. */
function DocsLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a className="text-action tap-target" href={href} target="_blank" rel="noreferrer">
      {children} <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export function WebhookSteps({ replacing = false }: { replacing?: boolean }) {
  const steps = [
    <>
      Click your server’s name, then open <InDiscord>Server Settings</InDiscord>,{" "}
      <InDiscord>Integrations</InDiscord> and <InDiscord>Webhooks</InDiscord>.
    </>,
    <>
      Click <InDiscord>New Webhook</InDiscord>{" "}
      {replacing ? "or open one you already have." : "and choose the channel."}
      <span className="mt-1 block">
        You can skip its name and picture, because Syncro sets them when you save. If you want your
        own, set both there and Syncro leaves them alone.
      </span>
    </>,
    <>
      Click <InDiscord>Copy Webhook URL</InDiscord>, then paste it below. When you save,
      Syncro posts a welcome message in that channel
      {replacing ? ", and the old URL is no longer used." : "."}
    </>,
  ];
  return (
    <section>
      <SectionHeader aside={<DocsLink href={DOCS_LINKS.webhook}>Guide with pictures</DocsLink>}>
        In Discord
      </SectionHeader>
      <ol className="text-[13px]">
        {steps.map((step, i) => (
          <li key={i} className="flex gap-3 border-b border-ru py-2">
            <span className="shrink-0 font-mono text-[12px] leading-[1.6] text-mu" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className="min-w-0">{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function AppearanceChoice({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const noteId = useId();
  return (
    <div className="flex items-start gap-4">
      <div className="min-w-0 flex-1">
        <label className="flex cursor-pointer items-start gap-3 py-1 text-[13px] max-sm:py-3.25">
          <input
            type="checkbox"
            className="mt-0.75 shrink-0"
            checked={checked}
            disabled={disabled}
            aria-describedby={noteId}
            onChange={(event) => onChange(event.target.checked)}
          />
          <span>Show messages as Syncro, with its logo</span>
        </label>
        <p id={noteId} className="pl-6.25 text-[12px] text-mu">
          A webhook that already has a picture stays as it is. If you only gave it a name, untick
          this to keep that name. You can change both in Discord at any time.
        </p>
      </div>
      <img
        src="/syncro-logo.png"
        alt=""
        width={40}
        height={40}
        className={`mt-1 shrink-0 rounded-sm border border-ru transition-opacity duration-(--duration-fast) ${
          checked ? "" : "opacity-30"
        }`}
      />
    </div>
  );
}

/** Says that the destination is saved, what did not work in Discord, and where to read on. */
export function WebhookProblems({
  saved,
  onDismiss,
}: {
  saved: SavedDestinationDto;
  onDismiss?: () => void;
}) {
  if (!hasWebhookProblem(saved)) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-y border-wa py-2.5 text-[13px]"
    >
      {saved.welcome === "failed" ? (
        <>
          <StatusMark kind="pending" label="Welcome message not confirmed" />
          <DocsLink href={DOCS_LINKS.noWelcomeMessage}>What to check</DocsLink>
        </>
      ) : null}
      {saved.appearance === "failed" ? (
        <>
          <StatusMark kind="pending" label="Name and logo not set" />
          <DocsLink href={DOCS_LINKS.webhookNameAndPicture}>Set them in Discord yourself</DocsLink>
        </>
      ) : null}
      <span className="min-w-0 wrap-anywhere">“{saved.displayName}” is still saved.</span>
      {onDismiss ? (
        <button type="button" className="text-action tap-target" onClick={onDismiss}>
          Dismiss
        </button>
      ) : null}
    </div>
  );
}
