import { useRef, useState, type CSSProperties } from "react";
import { ArrowClockwiseIcon } from "../components/icons";
import { turnOnce } from "../lib/motion";
import { InView, Mark } from "./parts";
import type { Push } from "./push";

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

function Paper({ push }: { push: Push }) {
  return (
    <>
      <span>{push.sha}</span>
      <em>{push.msg}</em>
    </>
  );
}

const MOST = 99;
/** Sheets drawn in the pile; it does not grow past them. */
const PILE = 12;

/**
 * The same push, sent again and again. The first one goes through the gate and
 * is posted, and the gate shuts behind it: the delivery is claimed. Every copy
 * after that runs into the gate, is stamped and drops onto a pile.
 */
export function Twice({ push }: { push: Push }) {
  const [sent, setSent] = useState(1);
  // Copies on their way. Each is taken off the list when it lands; the rest of them lie on the pile.
  const [moving, setMoving] = useState<number[]>([]);
  const again = useRef<SVGSVGElement>(null);
  const full = sent >= MOST;
  const pile = Math.min(PILE, sent - 1 - moving.length);
  const land = (n: number) => (e: { target: EventTarget | null; currentTarget: EventTarget | null }) => {
    if (e.target === e.currentTarget) setMoving((m) => m.filter((x) => x !== n));
  };
  const send = () => {
    if (full) return;
    setSent(sent + 1);
    turnOnce(again.current);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setMoving([...moving, sent + 1]);
  };
  return (
    <InView className="twice" at={0} rise={60}>
      <p className="twice-n">
        <Count n={sent} />
        <span>arrived</span>
      </p>
      <div className="stage" aria-hidden="true">
        <div className="stage-in">
          <div className="pile">
            {Array.from({ length: pile }, (_, i) => (
              <i key={i} />
            ))}
          </div>
          <span className="copy copy-first">
            <Paper push={push} />
          </span>
          {moving.map((n, i) => (
            <span
              key={n}
              className="copy"
              style={{ "--pile": Math.min(PILE, pile + i) } as CSSProperties}
              onAnimationEnd={land(n)}
              // Turning on reduced motion cuts the flight short. React has no prop for that event.
              ref={(el) => {
                const cut = land(n);
                el?.addEventListener("animationcancel", cut);
                return () => el?.removeEventListener("animationcancel", cut);
              }}
            >
              <Paper push={push} />
              <b>Already claimed</b>
            </span>
          ))}
        </div>
        <span className="stage-gate" key={moving.at(-1) ?? 0} data-hit={moving.length > 0 || undefined} />
        <div className="stage-out">
          <div className="posted">
            <span className="mini-av">
              <Mark size={14} />
            </span>
            <span>
              <b>Syncro</b> <span className="post-app">APP</span>
              <em>
                MAIN updated<span className="wide-only"> - example-org/web</span>
              </em>
            </span>
          </div>
        </div>
      </div>
      <p className="twice-n">
        <Count n={1} />
        <span>posted</span>
      </p>
      <div className="twice-act">
        <button type="button" className="btn btn-line" aria-disabled={full} onClick={send}>
          <ArrowClockwiseIcon ref={again} size={18} />
          Send the same push again
        </button>
        <p role="status">
          {sent === 1 ? "A delivery can arrive more than once. Try it." : `Copy ${sent} was already claimed, so nothing was posted.`}
        </p>
      </div>
    </InView>
  );
}
