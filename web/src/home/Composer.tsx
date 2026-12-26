import { useState, type FormEvent } from "react";
import { SkipForwardIcon } from "../components/icons";
import { SAMPLE, pushOf, type Push } from "./push";

/** Where the visitor writes a commit. An empty field pushes the sample. */
export function Composer({
  pushed,
  onPush,
  onSkip,
}: {
  pushed: Push;
  onPush: (push: Push, field: DOMRect) => void;
  onSkip: () => void;
}) {
  const [msg, setMsg] = useState("");
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onPush(pushOf(msg, pushed.n + 1), e.currentTarget.getBoundingClientRect());
    // On a phone the keyboard would cover what happens next.
    if (matchMedia("(pointer: coarse)").matches) e.currentTarget.querySelector("input")?.blur();
  };
  return (
    <div className="try">
      <label htmlFor="msg">Try it with a commit of your own</label>
      <form className="field" onSubmit={submit}>
        <input
          id="msg"
          value={msg}
          onChange={(e) => setMsg(e.target.value)}
          placeholder={SAMPLE.msg}
          maxLength={72}
          autoComplete="off"
          enterKeyHint="go"
          aria-describedby="msg-note"
        />
        <button type="submit">Push</button>
      </form>
      <div className="try-note">
        <p id="msg-note" role="status">
          <span key={pushed.n}>{pushed.n === 0 ? "A demo. Nothing leaves this page." : "Pushed at 02:14. Scroll to go with it, or"}</span>
        </p>
        {pushed.n > 0 && (
          <button type="button" className="link" onClick={onSkip}>
            skip to 09:00
            <SkipForwardIcon size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
