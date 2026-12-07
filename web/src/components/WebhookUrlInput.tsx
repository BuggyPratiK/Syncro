/**
 * Write-only input for a Discord webhook URL (a bearer secret).
 *
 * - `type="password"`, never prefilled: the parent owns the value and must
 *   clear it after every submit, successful or not;
 * - the value is never rendered as text, put in a URL, logged or cached;
 * - the shape hint is advisory only; the server validates the URL. It is
 *   checked after a paste or when the field loses focus, not on every
 *   keystroke, and clears as soon as the value looks right.
 */

import { useRef, useState, type Ref } from "react";
import { looksLikeDiscordWebhook, WEBHOOK_HINT, WEBHOOK_SHAPE_WARNING } from "../lib/discord-hint";
import { HelpTip } from "./HelpTip";
import { Field } from "./ui";

export function WebhookUrlInput({
  id,
  label = "Discord webhook URL",
  value,
  onChange,
  error,
  disabled,
  autoFocus,
  inputRef,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  /** Only when the field is opened by an explicit action, such as Replace URL. */
  autoFocus?: boolean;
  /** For a dialog that moves focus to the field itself when it opens. */
  inputRef?: Ref<HTMLInputElement>;
}) {
  const [checked, setChecked] = useState(false);
  // A cleared field (by the user, or by the parent after a submit) starts
  // unchecked again. Adjusting state during render avoids an extra pass.
  if (value === "" && checked) setChecked(false);
  // The paste event fires before the value changes, so the check is applied
  // with the change that carries the pasted text.
  const pasted = useRef(false);
  const showShapeWarning = checked && value.length > 0 && !looksLikeDiscordWebhook(value);
  const helpId = `${id}-help`;
  return (
    <Field
      label={label}
      labelAside={
        <HelpTip label="Where to find the webhook URL" describedById={helpId}>
          {WEBHOOK_HINT}
        </HelpTip>
      }
      htmlFor={id}
      hint={showShapeWarning ? WEBHOOK_SHAPE_WARNING : undefined}
      error={error}
    >
      <input
        ref={inputRef}
        id={id}
        aria-describedby={helpId}
        type="password"
        className="input font-mono text-[12px]"
        value={value}
        onChange={(event) => {
          if (pasted.current) {
            pasted.current = false;
            setChecked(true);
          }
          onChange(event.target.value);
        }}
        onPaste={() => {
          pasted.current = true;
        }}
        onBlur={() => setChecked(value.length > 0)}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        data-1p-ignore=""
        data-lpignore="true"
        disabled={disabled}
        autoFocus={autoFocus}
        required
      />
    </Field>
  );
}
