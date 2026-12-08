/**
 * Write-only input for a Discord webhook URL (a bearer secret).
 *
 * - `type="password"`, never prefilled: the parent owns the value and must
 *   clear it after every submit, successful or not;
 * - a Show toggle may reveal what the user is typing right now (a stored URL
 *   is never sent to the browser). It starts hidden and goes back to hidden
 *   whenever the field is cleared, so every submit ends hidden; while shown
 *   the field keeps autocomplete and spellcheck off;
 * - the value is never rendered as text, put in a URL, logged or cached;
 * - the shape hint is advisory only; the server validates the URL. It is
 *   checked after a paste or when the field loses focus, not on every
 *   keystroke, and clears as soon as the value looks right.
 */

import { useRef, useState, type Ref } from "react";
import { looksLikeDiscordWebhook, WEBHOOK_HINT, WEBHOOK_SHAPE_WARNING } from "../lib/discord-hint";
import { HelpTip } from "./HelpTip";
import { EyeIcon, EyeSlashIcon } from "./icons";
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
  const [revealed, setRevealed] = useState(false);
  // Back to hidden whenever the value is cleared (by the user, or by the
  // parent after a submit).
  const [previous, setPrevious] = useState(value);
  if (value !== previous) {
    setPrevious(value);
    if (value === "" && revealed) setRevealed(false);
  }
  // Set on the first toggle, so the icon swap animates only after a click.
  const [toggled, setToggled] = useState(false);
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
      <span className="secret-field">
        <input
          ref={inputRef}
          id={id}
          aria-describedby={helpId}
          type={revealed ? "text" : "password"}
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
        <button
          type="button"
          className="secret-toggle"
          aria-label="Show webhook URL"
          aria-pressed={revealed}
          aria-controls={id}
          data-toggled={toggled || undefined}
          disabled={disabled}
          // Keep focus (and the caret) in the field when clicked.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            setToggled(true);
            setRevealed((shown) => !shown);
          }}
        >
          {revealed ? <EyeSlashIcon key="hide" size={16} /> : <EyeIcon key="show" size={16} />}
        </button>
      </span>
    </Field>
  );
}
