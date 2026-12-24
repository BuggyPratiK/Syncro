import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { CaretDownIcon } from "../components/icons";
import { PATHS } from "../paths";
import { PullPost, PushPost, type Lit } from "./messages";
import { Btn, InView } from "./parts";
import { SAMPLE, SAMPLE_REST, type Push } from "./push";

function Said({ who, at, children }: { who: "mira" | "theo"; at: string; children: string }) {
  return (
    <div className="said">
      <span className="said-av" data-who={who} aria-hidden="true">
        {who[0].toUpperCase()}
      </span>
      <div>
        <p className="post-meta">
          <b>{who}</b> <span className="post-time">{at}</span>
        </p>
        <p>{children}</p>
      </div>
    </div>
  );
}

/** What people ask in a channel, and the line of each message that answers it. */
const ASKS: { tab: string; asks: { q: string; lit: Lit; a: string }[] }[] = [
  {
    tab: "A push",
    asks: [
      { q: "Who pushed?", lit: "who", a: "You did. The message starts with the name." },
      { q: "What changed?", lit: "what", a: "The commits are listed, with their messages." },
      { q: "Do I need to pull?", lit: "do", a: "Yes, and the command is there to copy." },
    ],
  },
  {
    tab: "A pull request",
    asks: [
      { q: "Whose is it?", lit: "who", a: "Mira opened it." },
      { q: "How big is it?", lit: "what", a: "84 lines added, 12 removed, 5 files." },
      { q: "Is it waiting for a review?", lit: "do", a: "Yes, it says so." },
    ],
  },
  {
    tab: "A merge",
    asks: [
      { q: "Is it in?", lit: "title", a: "Yes, it was merged into main." },
      { q: "How big was it?", lit: "what", a: "84 lines added, 12 removed, 5 files." },
      { q: "Do I need to pull?", lit: "do", a: "Yes, and the command is there to copy." },
    ],
  },
];

/** Turns the channel a few degrees towards the pointer. The listener sits on the flat wrapper, so the edges never slip from under it. */
function tilt(e: PointerEvent<HTMLElement>) {
  if (e.pointerType !== "mouse") return;
  const el = e.currentTarget;
  const pane = el.querySelector<HTMLElement>(".pane");
  if (!pane) return;
  const b = el.getBoundingClientRect();
  const on = e.type !== "pointerleave";
  pane.style.setProperty("--ry", on ? `${(((e.clientX - b.left) / b.width - 0.5) * 5).toFixed(2)}deg` : "0deg");
  pane.style.setProperty("--rx", on ? `${((0.5 - (e.clientY - b.top) / b.height) * 4).toFixed(2)}deg` : "0deg");
}

/** The morning: three things Syncro posts, each as its own stretch of one channel, and the questions they answer. */
export function Morning({ push }: { push: Push }) {
  const [on, setOn] = useState(0);
  // A question lights its answer while it is pointed at; pressed, it stays lit.
  const [over, setOver] = useState(-1);
  const [kept, setKept] = useState(-1);
  const asked = over >= 0 ? over : kept;
  const lit = asked >= 0 ? ASKS[on].asks[asked].lit : undefined;
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const show = (i: number) => {
    setOn(i);
    setKept(-1);
    setOver(-1);
  };
  const key = (e: KeyboardEvent) => {
    const n = ASKS.length;
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    const to = step ? (on + step + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    show(to);
    tabs.current[to]?.focus();
  };
  const talk = [
    <>
      <PushPost commits={push.n ? [push] : [SAMPLE, ...SAMPLE_REST]} lit={lit} />
      <Said who="mira" at="Today at 08:52">
        saw this went in overnight. pulling it now
      </Said>
      <Said who="theo" at="Today at 08:57">
        same. that was blocking me
      </Said>
    </>,
    <>
      <Said who="mira" at="Today at 07:28">
        morning. small one coming up for review
      </Said>
      <PullPost lit={lit} />
      <Said who="theo" at="Today at 07:46">
        reading it over coffee
      </Said>
    </>,
    <>
      <Said who="theo" at="Today at 08:41">
        looks good to me, go ahead
      </Said>
      <PullPost merged lit={lit} />
      <Said who="theo" at="Today at 08:49">
        pulled. all good here
      </Said>
    </>,
  ];
  return (
    <>
      <div className="morning-copy">
        <h2 id="morning-h" tabIndex={-1}>
          By nine, everyone already knows.
        </h2>
        <p>{push.n ? "Your push has been in the channel since 02:14." : "The push has been in the channel since 02:14."}</p>
        <Btn href={PATHS.signIn}>Set it up for your team</Btn>
      </div>
      <div className="asks">
        <p>
          <span id="asks-h">Nobody had to ask.</span> Press a question to see why.
        </p>
        <ul aria-labelledby="asks-h">
          {ASKS[on].asks.map(({ q, a }, i) => (
            <li key={q}>
              <button
                type="button"
                aria-pressed={kept === i}
                onClick={() => setKept(kept === i ? -1 : i)}
                onPointerEnter={(e) => e.pointerType === "mouse" && setOver(i)}
                onPointerLeave={() => setOver(-1)}
              >
                {q}
                <CaretDownIcon size={18} />
              </button>
              {/* On a phone the lit line can be off screen. Screen readers hear the status below. */}
              <div className="ask-a" data-on={kept === i || undefined} aria-hidden="true">
                <p>{a}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className="sr" role="status">
          {kept >= 0 ? ASKS[on].asks[kept].a : ""}
        </p>
      </div>
      <div className="pane-at" onPointerMove={tilt} onPointerLeave={tilt}>
        <InView className="pane-in" at={0.2}>
          <div className="tabs" role="tablist" aria-label="What Syncro posts" onKeyDown={key}>
            {ASKS.map(({ tab }, i) => (
              <button
                key={tab}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                type="button"
                role="tab"
                id={`tab-${i}`}
                className="nav-a"
                aria-selected={i === on}
                aria-controls={`talk-${i}`}
                tabIndex={i === on ? 0 : -1}
                onClick={() => show(i)}
              >
                {tab}
              </button>
            ))}
          </div>
          <div className="pane" data-asked={lit ? "" : undefined}>
            <p className="pane-head">
              <span aria-hidden="true">#</span> deploys <em>Example channel</em>
            </p>
            <div className="talks">
              {talk.map((t, i) => (
                <div
                  key={ASKS[i].tab}
                  role="tabpanel"
                  id={`talk-${i}`}
                  aria-labelledby={`tab-${i}`}
                  className="talk"
                  data-on={i === on ? "" : undefined}
                  inert={i !== on}
                >
                  {t}
                </div>
              ))}
            </div>
          </div>
        </InView>
      </div>
    </>
  );
}
