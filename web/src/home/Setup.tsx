import { useState } from "react";
import { DiscordLogoIcon, GithubLogoIcon, LockIcon, SplitIcon } from "../components/icons";
import { Tick } from "./parts";

const REPOS = ["web", "api", "docs"] as const;
type Repo = (typeof REPOS)[number];
const CHANNELS = ["deploys", "reviews"] as const;
/** Height of a row in the last step, in pixels; home.css places the rows by it. */
const ROW = 52;
const HEIGHT = REPOS.length * ROW;

/** A row's distance from the middle in half rows, for row i of n. */
const place = (i: number, n: number) => 2 * i - (n - 1);
const middle = (i: number, n: number) => HEIGHT / 2 + (place(i, n) * ROW) / 2;

/** Three small screens that share their state: what is picked in the first can be matched in the last. */
export function Setup() {
  const [picked, setPicked] = useState<Repo[]>(["web", "api"]);
  const [to, setTo] = useState<Record<Repo, number>>({ web: 0, api: 0, docs: 1 });
  const shown = REPOS.filter((r) => picked.includes(r));
  return (
    <ol className="steps">
      <li>
        <div className="step-copy">
          <h3>
            <GithubLogoIcon />
            Connect GitHub
          </h3>
          <p>Install the Syncro app on the repositories you choose. It only reads them, and can’t see the others.</p>
        </div>
        <fieldset className="ui ui-pick">
          <legend>Only select repositories</legend>
          {REPOS.map((r) => (
            <label key={r}>
              <input
                type="checkbox"
                checked={picked.includes(r)}
                onChange={(e) => setPicked(e.target.checked ? [...picked, r] : picked.filter((x) => x !== r))}
              />
              <span className="box">
                <Tick />
              </span>
              example-org/{r}
            </label>
          ))}
          <p className="ui-foot">
            {picked.length} of {REPOS.length} selected
          </p>
        </fieldset>
      </li>
      <li>
        <div className="step-copy">
          <h3>
            <DiscordLogoIcon />
            Add a Discord channel
          </h3>
          <p>Paste the channel’s webhook URL. It is stored encrypted and never shown again.</p>
        </div>
        <div className="ui ui-hook" role="group" aria-label="Example: a saved Discord channel">
          <p className="ui-label">Name</p>
          <p className="ui-field">Deploys</p>
          <p className="ui-label">Webhook URL</p>
          <p className="ui-field ui-dots">
            <span className="sr">Hidden</span>
            <span aria-hidden="true">{"•".repeat(26)}</span>
          </p>
          <p className="ui-foot ui-ok">
            <Tick /> Saved. The URL won’t be shown again.
          </p>
        </div>
      </li>
      <li>
        <div className="step-copy">
          <h3>
            <SplitIcon />
            Pick what goes where
          </h3>
          <p>Point each repository at a channel. Watch every branch, or just one.</p>
          <p className="step-note">
            <LockIcon />
            <span>Private repository? The whole channel can read its posts.</span>
          </p>
        </div>
        <div className="ui ui-map" role="group" aria-label="Example: repositories matched to channels">
          <div className="map">
            {shown.map((r, i) => (
              <button
                key={r}
                type="button"
                data-place={place(i, shown.length)}
                onClick={() => setTo({ ...to, [r]: (to[r] + 1) % CHANNELS.length })}
                aria-label={`example-org/${r} posts to ${CHANNELS[to[r]]}. Change channel`}
              >
                <span className="org">example-org/</span>
                {r}
              </button>
            ))}
            <svg viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
              {shown.map((r, i) => {
                const a = middle(i, shown.length);
                const b = middle(to[r], CHANNELS.length);
                return <path key={r} d={`M0 ${a}C50 ${a} 50 ${b} 100 ${b}`} />;
              })}
            </svg>
            {CHANNELS.map((c, i) => (
              <span
                key={c}
                className="chan"
                data-on={shown.some((r) => to[r] === i) ? "" : undefined}
                data-place={place(i, CHANNELS.length)}
              >
                # {c}
              </span>
            ))}
          </div>
          <p className="ui-foot">{shown.length ? "Press a repository to send it to the other channel." : "Select a repository in the first step."}</p>
        </div>
      </li>
    </ol>
  );
}
