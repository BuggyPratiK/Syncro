/** What Syncro posts, worded as its templates word it and drawn as Discord draws it. */

import type { ReactNode } from "react";
import { Mark } from "./parts";
import type { Commit } from "./push";

/** The parts of a message a question can point at. */
export type Lit = "title" | "who" | "what" | "do";

/** A message from Syncro as Discord draws it (colours are Discord's own). */
function Message({
  time,
  title,
  merged,
  lit,
  children,
}: {
  time: string;
  title: string;
  merged?: boolean;
  lit?: Lit;
  children: ReactNode;
}) {
  return (
    <div className="post">
      <span className="post-av">
        <Mark size={20} />
      </span>
      <div className="post-main">
        <p className="post-meta">
          <b>Syncro</b> <span className="post-app">APP</span> <span className="post-time">{time}</span>
        </p>
        <div className="post-embed" data-merged={merged || undefined}>
          <Line on={lit === "title"}>
            <p className="post-title">{title}</p>
          </Line>
          {children}
          <p className="post-foot">Syncro • GitHub Notification Bot</p>
        </div>
      </div>
    </div>
  );
}

/** One answer in a message. Lit, it is marked the way Discord marks a line that mentions you. */
const Line = ({ on, children }: { on: boolean; children: ReactNode }) => (
  <div className="post-line" data-lit={on ? "" : undefined}>
    {children}
  </div>
);

const REPO = "example-org/web";
const STATS = "+84 / -12 • 5 files changed";

/** The message for a push. */
export function PushPost({ commits, lit }: { commits: Commit[]; lit?: Lit }) {
  return (
    <Message time="Today at 02:14" title={`MAIN updated - ${REPO}`} lit={lit}>
      <Line on={lit === "who"}>
        <p className="post-desc">
          <b>
            {commits.length} commit{commits.length === 1 ? "" : "s"}
          </b>{" "}
          pushed by <b>you</b> • {STATS}
        </p>
      </Line>
      <Line on={lit === "what"}>
        <p className="post-field">Commits</p>
        <ul className="post-commits">
          {commits.map((c) => (
            <li key={c.sha + c.msg}>
              <code>{c.sha}</code> {c.msg}
            </li>
          ))}
        </ul>
      </Line>
      <Line on={lit === "do"}>
        <p className="post-field">Sync your repo before starting work</p>
        <pre className="post-code">git pull origin main</pre>
      </Line>
      <p className="post-links">
        <span>View Changes</span> • <span>Repository</span>
      </p>
    </Message>
  );
}

/** The message for a pull request, opened or merged. */
export function PullPost({ merged, lit }: { merged?: boolean; lit?: Lit }) {
  return (
    <Message
      time={merged ? "Today at 08:44" : "Today at 07:31"}
      title={`PR #41 ${merged ? "merged into main" : "opened"} - ${REPO}`}
      merged={merged}
      lit={lit}
    >
      <Line on={lit === "who"}>
        <p className="post-desc">
          <b>Keep people signed in after a deploy</b>
          <br />
          Opened by <b>mira</b>
        </p>
      </Line>
      <div className="post-pair">
        <Line on={false}>
          <p className="post-field">Branches</p>
          <p>
            <code>stay-signed-in</code> ➔ <code>main</code>
          </p>
        </Line>
        <Line on={lit === "what"}>
          <p className="post-field">Changes</p>
          <p>{STATS}</p>
        </Line>
      </div>
      <Line on={lit === "do"}>
        {merged ? (
          <>
            <p className="post-field">Sync your local branch with main</p>
            <pre className="post-code">git pull origin main</pre>
          </>
        ) : (
          <>
            <p className="post-field">Review Required</p>
            <p>
              Review the proposed changes before merging into <code>main</code>.
            </p>
          </>
        )}
      </Line>
      <p className="post-links">
        <span>View Pull Request</span> • <span>Repository</span>
      </p>
    </Message>
  );
}
