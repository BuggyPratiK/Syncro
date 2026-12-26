import { Mark } from "./parts";
import { SAMPLE, SAMPLE_REST, type Push } from "./push";

const STAMPS = ["Signed", "Claimed", "Filled in", "Posted"];

/** The message as it is posted, small enough to fold into the slip. */
function Mini({ push }: { push: Push }) {
  const commits = push.n ? [push] : [SAMPLE, ...SAMPLE_REST];
  return (
    <div className="mini">
      <span className="mini-av">
        <Mark size={16} />
      </span>
      <div className="mini-main">
        <p>
          <b>Syncro</b> <span className="post-app">APP</span> <span className="post-time">Today at 02:14</span>
        </p>
        <div className="mini-embed">
          <p className="post-title">MAIN updated - example-org/web</p>
          <p>
            <b>
              {commits.length} commit{commits.length === 1 ? "" : "s"}
            </b>{" "}
            pushed by <b>you</b> • +84 / -12 • 5 files changed
          </p>
          <p className="mini-field">Commits</p>
          {commits.map((c) => (
            <p className="mini-line" key={c.sha}>
              <code>{c.sha}</code> {c.msg}
            </p>
          ))}
          {commits.length === 1 && (
            <>
              <p className="mini-field">Sync your repo before starting work</p>
              <pre className="post-code">git pull origin main</pre>
            </>
          )}
          <p className="post-foot">Syncro • GitHub Notification Bot</p>
        </div>
      </div>
    </div>
  );
}

/**
 * The delivery's paper slip. It rides above the light and is stamped at each
 * stop. Once it is posted it unfolds, and the message is inside: the flap
 * carries the slip on its front and the lower half of the message on its back.
 * The captions say the same in words.
 */
export function Slip({ push }: { push: Push }) {
  return (
    <div className="slip" aria-hidden="true" data-later="">
      {/* Rough edges for the ink. */}
      <svg width="0" height="0" className="slip-ink">
        <filter id="ink" x="-10%" y="-20%" width="120%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="4" result="grain" />
          <feDisplacementMap in="SourceGraphic" in2="grain" scale="1.6" result="rough" />
          <feColorMatrix in="grain" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -5 3.6" result="worn" />
          <feComposite in="rough" in2="worn" operator="in" />
        </filter>
      </svg>
      <span className="slip-pole" />
      <div className="slip-in">
        <div className="leaf leaf-base">
          <Mini push={push} />
        </div>
        <div className="leaf-flap">
          <div className="leaf slip-face">
            <p className="slip-top">
              <span>{push.sha}</span>
              <span className="slip-stat">
                +84 <i>−12</i>
              </span>
              <span>main</span>
            </p>
            <p className="slip-msg">{push.msg}</p>
            <ol>
              {STAMPS.map((t) => (
                <li key={t}>
                  <span>{t}</span>
                  <b>{t}</b>
                </li>
              ))}
            </ol>
            <span className="leaf-shade" />
          </div>
          <div className="leaf leaf-back">
            <Mini push={push} />
            <span className="leaf-shade" />
          </div>
        </div>
      </div>
    </div>
  );
}
