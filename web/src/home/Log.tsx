import { StatusMark } from "../components/StatusMark";
import { describeEvent, eventReference } from "../lib/format";
import { deliveryStatus } from "../lib/status";
import type { DeliveryDto } from "@contracts";
import { InView } from "./parts";
import { SAMPLE_REST, type Push } from "./push";

/**
 * The morning's three messages as the dashboard's Activity screen lists them,
 * newest first, and one push to another repository that did not get through.
 * The status mark and the wording of each event are the dashboard's own.
 */
export function Log({ push }: { push: Push }) {
  const web = "example-org/web";
  const pull = { eventType: "pull_request", repoFullName: web, prNumber: 41 } as const;
  const rows: { at: string; event: DeliveryDto["summary"]; why?: string }[] = [
    { at: "08:44", event: { ...pull, action: "closed", merged: true } },
    { at: "07:31", event: { ...pull, action: "opened" } },
    {
      at: "05:51",
      event: { eventType: "push", repoFullName: "example-org/api", headShortSha: "5d0e7b2", commitCount: 1 },
      // The backend's own wording when Discord is down.
      why: "Discord did not accept the message (temporary problem, status 503)",
    },
    {
      at: "02:14",
      event: {
        eventType: "push",
        repoFullName: web,
        headShortSha: push.sha,
        commitCount: push.n ? 1 : 1 + SAMPLE_REST.length,
      },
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
        {rows.map(({ at, event, why }) => {
          const { what, amount } = describeEvent(event);
          return (
            <li className="log-row" key={at}>
              <time>{at}</time>
              <span className="log-repo">{event.repoFullName}</span>
              <span className="log-event">
                <span className="font-sans">{[what, amount].filter(Boolean).join(" · ")}</span> {eventReference(event)}
                {why && <span className="log-why">{why}</span>}
              </span>
              <span className="log-mark">
                <StatusMark {...deliveryStatus(why ? "failed" : "processed")} />
              </span>
            </li>
          );
        })}
      </InView>
      <p className="ui-foot">Sample rows from the Activity screen.</p>
    </div>
  );
}
