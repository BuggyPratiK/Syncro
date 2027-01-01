import { REQUEST_LIMITS, WORKSPACE_LIMITS, type SavedDestinationDto } from "@contracts";
import { useId, useState, type FormEvent } from "react";
import { useApi } from "../api/api-context";
import { ApiError, describeError } from "../api/errors";
import { useInvalidateWorkspace } from "../api/queries";
import { Button } from "../components/Button";
import { WebhookUrlInput } from "../components/WebhookUrlInput";
import { ErrorLine, Field } from "../components/ui";
import { useAction } from "../lib/use-action";
import { appearanceRequest } from "../lib/webhook-appearance";
import { AppearanceChoice, WebhookSteps } from "./WebhookSetup";

/** Creates a Discord destination. The webhook URL is cleared after every attempt. */
export function DestinationForm({
  workspaceId,
  activeCount,
  onCreated,
  onCancel,
  autoFocus = false,
}: {
  workspaceId: string;
  activeCount: number;
  onCreated: (destination: SavedDestinationDto) => void;
  onCancel?: () => void;
  /** Only when the form is opened by an explicit action, such as Add destination. */
  autoFocus?: boolean;
}) {
  const api = useApi();
  const invalidate = useInvalidateWorkspace(workspaceId);
  const action = useAction();
  const nameId = useId();
  const urlId = useId();
  const [displayName, setDisplayName] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [useSyncro, setUseSyncro] = useState(true);

  const atLimit = activeCount >= WORKSPACE_LIMITS.activeDestinations;
  const error = action.error;
  const urlError = error instanceof ApiError && error.code === "invalid_webhook_url" ? describeError(error) : undefined;
  const nameError =
    error instanceof ApiError && error.code === "invalid_request" && error.fields?.some((f) => f.startsWith("displayName"))
      ? `Use 1 to ${REQUEST_LIMITS.displayNameMax} characters.`
      : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = {
      displayName: displayName.trim(),
      webhookUrl: webhookUrl.trim(),
      ...appearanceRequest(useSyncro),
    };
    // Clear the secret from component state before the request settles.
    setWebhookUrl("");
    const result = await action.run(() => api.createDestination(workspaceId, body));
    if (result.ok) {
      setDisplayName("");
      void invalidate();
      onCreated(result.value);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" autoComplete="off">
      <Field
        label="Name"
        htmlFor={nameId}
        hint="You’ll only see this name in Syncro. The channel’s name is a good choice."
        error={nameError}
      >
        <input
          id={nameId}
          className="input"
          value={displayName}
          maxLength={REQUEST_LIMITS.displayNameMax}
          onChange={(e) => setDisplayName(e.target.value)}
          autoFocus={autoFocus}
          required
        />
      </Field>
      <WebhookSteps />
      <WebhookUrlInput id={urlId} value={webhookUrl} onChange={setWebhookUrl} error={urlError} />
      <AppearanceChoice checked={useSyncro} onChange={setUseSyncro} disabled={action.pending} />
      {error && !urlError && !nameError ? <ErrorLine error={error} /> : null}
      {atLimit ? (
        <p className="text-[13px] text-mu">
          This workspace already has the maximum of {WORKSPACE_LIMITS.activeDestinations} active destinations. Deactivate
          one to add another.
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="submit"
          pending={action.pending}
          disabled={!action.pending && (atLimit || !displayName.trim() || !webhookUrl.trim())}
        >
          Save destination
        </Button>
        {onCancel ? (
          <button type="button" className="text-action tap-target" onClick={onCancel} disabled={action.pending}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
