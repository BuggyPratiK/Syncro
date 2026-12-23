import { StatusMark } from "../components/StatusMark";
import { describeEvent } from "../lib/format";
import { deliveryStatus } from "../lib/status";
import { InView } from "./parts";
import { SAMPLE_REST, type Push } from "./push";

/**
 * The morning's three messages as the dashboard's Activity screen lists them,
 * newest first, and one push to another repository that did not get through. The status mark and the wording of each event are the dashboard's own.
 */
export function Log({ push }: { push: Push }) {
  const web = "example-org/web";
  const pull = { eventType: "pull_request", repoFullName: web, prNumber: 41 } as const;
  const rows: { at: string; repo?: string; what: string; why?: string }[] = [
    { at: "08:44", what: describeEvent({ ...pull, action: "closed" }) },
    { at: "07:31", what: describeEvent({ ...pull, action: "opened" }) },
    {
      at: "05:51",
      repo: "example-org/api",
      what: describeEvent({ eventType: "push", repoFullName: "example-org/api", branch: "main", headShortSha: "5d0e7b2", commitCount: 1 }),
      // The backend's own wording when Discord is down.
      why: "Discord did not accept the message (temporary problem, status 503)",
    },
    {
      at: "02:14",
      what: describeEvent({
        eventType: "push",
        repoFullName: web,
        branch: "main",
        headShortSha: push.sha,
        commitCount: push.n ? 1 : 1 + SAMPLE_REST.length,
      }),
    },
  ];
  return (
    <div className="ui log">
      <div className="log-row log-head label" aria-hidden="true">
        <span>Time</span>
        <span>Repository</span>
        <span>Event</span>
        <span>Status</span>
      </div>
      <InView as="ol" at={0.05} label="Example: recorded deliveries">
        {rows.map(({ at, repo = web, what, why }) => (
          <li className="log-row" key={at}>
            <time>{at}</time>
            <span className="log-repo">{repo}</span>
            <span className="log-event">
              {what}
              {why && <span className="log-why">{why}</span>}
            </span>
            <span className="log-mark">
              <StatusMark {...deliveryStatus(why ? "failed" : "processed")} />
            </span>
          </li>
        ))}
      </InView>
      <p className="ui-foot">Sample rows from the Activity screen.</p>
    </div>
  );
}
