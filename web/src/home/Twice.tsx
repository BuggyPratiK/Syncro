import { useState } from "react";

/** Digits on a wheel; only the ones that change move. */
function Count({ n }: { n: number }) {
  return (
    <span className="count" aria-hidden="true">
      {String(n)
        .split("")
        .map((d, i, a) => (
          <span className="count-w" key={a.length - i}>
            <span data-digit={d}>
              {Array.from({ length: 10 }, (_, k) => (
                <i key={k}>{k}</i>
              ))}
            </span>
          </span>
        ))}
    </span>
  );
}

/** The counter: the same push sent again and again is posted once. */
export function Twice({ sha }: { sha: string }) {
  const [sent, setSent] = useState(1);
  const full = sent >= 99;
  return (
    <div className="twice">
      <p className="twice-n">
        <Count n={sent} />
        <span>arrived</span>
      </p>
      <div className="gate" aria-hidden="true">
        {sent > 1 && (
          <span className="gate-slip" key={sent}>
            {sha}
          </span>
        )}
        <i />
      </div>
      <p className="twice-n">
        <Count n={1} />
        <span>posted</span>
      </p>
      <div className="twice-act">
        <button type="button" className="btn btn-line" aria-disabled={full} onClick={() => !full && setSent(sent + 1)}>
          Send the same push again
        </button>
        <p role="status">{sent === 1 ? "A delivery can arrive more than once. Try it." : `Copy ${sent} was already claimed, so nothing was posted.`}</p>
      </div>
    </div>
  );
}
