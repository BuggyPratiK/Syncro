/**
 * The signed-out landing page: "Push it and go to bed." One push at 02:14 is
 * followed until the team reads it at nine.
 *
 * It is rendered to HTML at build time, so its text is there before any script.
 * It must therefore render the same without a browser, and must not use `style`
 * props: the Content Security Policy blocks style attributes in served HTML.
 * The film (film/film.ts) is loaded afterwards and moves what is written here.
 */

import { useEffect, useRef, useState } from "react";
import { PATHS } from "../paths";
import { Composer } from "./Composer";
import { Dial } from "./Dial";
import type { Film } from "./film/film";
import { Brand, Btn } from "./parts";
import { SAMPLE, type Push } from "./push";
import { Slip } from "./Slip";

const REPOSITORY = "https://github.com/BuggyPratiK/Syncro";

/** One caption for each stop of the push. */
const CAPTIONS = [
  { title: "You push.", body: "It’s late. GitHub signs the delivery and sends it on." },
  { title: "The signature matches.", body: "If it didn’t, the delivery would stop here." },
  { title: "It’s claimed, once.", body: "A second copy of the same delivery goes no further." },
  { title: "The details are filled in.", body: "Line counts and changed files, straight from GitHub." },
  { title: "It’s in the channel.", body: "Still 02:14. Your Activity page has it too, marked Processed." },
];

const STEPS = [
  { title: "Connect GitHub", body: "Install the Syncro app on the repositories you choose. It can’t see the others." },
  { title: "Add a Discord channel", body: "Paste the channel’s webhook URL. It is stored encrypted and never shown again." },
  { title: "Pick what goes where", body: "Point each repository at a channel. Watch every branch, or just one." },
];

const PROMISE =
  "Every delivery is signed, or it’s stopped. Every push is posted once, even if it arrives twice. And every one is written down, with the reason if it failed.";

/**
 * Loads the film once the page is on screen, and hands it the visitor's pushes.
 * Without it the page still reads from top to bottom.
 */
function useFilm() {
  const root = useRef<HTMLDivElement>(null);
  const film = useRef<Film | null>(null);
  const field = useRef<DOMRect | null>(null);
  const [push, setPush] = useState<Push>(SAMPLE);

  useEffect(() => {
    let gone = false;
    import("./film/film").then(
      ({ startFilm }) => {
        if (!gone && root.current) film.current = startFilm(root.current, field.current !== null);
      },
      // The file could not be loaded, for example because the connection dropped.
      () => root.current?.setAttribute("data-plain", ""),
    );
    return () => {
      gone = true;
      film.current?.stop();
      film.current = null;
    };
  }, []);

  // After React has put the new message on the slip, so it never takes off with the old one.
  useEffect(() => {
    if (push.n > 0 && field.current) film.current?.push(field.current);
  }, [push]);

  return {
    root,
    push,
    send: (next: Push, from: DOMRect) => {
      field.current = from;
      setPush(next);
    },
    skip: () => {
      if (film.current) film.current.skip();
      else document.getElementById("morning-h")?.scrollIntoView();
    },
  };
}

export function HomePage() {
  const { root, push, send, skip } = useFilm();
  return (
    <div className="home" ref={root}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <div className="backdrop" aria-hidden="true" />
      <canvas aria-hidden="true" />
      <header className="hdr" data-lead="">
        <span className="hdr-bar" aria-hidden="true">
          <i />
        </span>
        <Brand />
        <nav aria-label="Main">
          <a className="nav-a wide-only" data-nav="night" href="#night">
            How it works
          </a>
          <a className="nav-a wide-only" data-nav="once" href="#once">
            Setup
          </a>
          <a className="nav-a" href={PATHS.signIn}>
            Sign in
          </a>
          <Btn href={PATHS.signIn} size="sm">
            Start setup
          </Btn>
        </nav>
      </header>
      <main id="main">
        <section className="hero" aria-labelledby="h">
          <div className="hero-still" aria-hidden="true" />
          <h1 id="h">
            <span className="line">
              <span>Push it and</span>
            </span>{" "}
            <span className="line">
              <span>go to bed.</span>
            </span>
          </h1>
          <div className="hero-foot">
            <p>Syncro posts every GitHub push and pull request to your Discord. Whoever is up next already knows.</p>
            <Btn href={PATHS.signIn}>Start setup</Btn>
            <Composer pushed={push} onPush={send} onSkip={skip} />
          </div>
        </section>

        <section id="night" className="film" aria-labelledby="night-h">
          <h2 id="night-h" className="sr">
            One push, from 02:14 to 09:00
          </h2>
          <div className="film-in">
            {CAPTIONS.map((c) => (
              <article className="cap" key={c.title}>
                <h3>{c.title}</h3>
                <p>{c.body}</p>
              </article>
            ))}
            <p className="sleep">Then you sleep.</p>
            <Dial />
          </div>
        </section>

        <section className="morning" aria-labelledby="morning-h">
          <div className="morning-copy">
            <h2 id="morning-h" tabIndex={-1}>
              By nine, everyone already knows.
            </h2>
            <p>{push.n ? "Your push has been in the channel since 02:14." : "The push has been in the channel since 02:14."}</p>
            <Btn href={PATHS.signIn}>Set it up for your team</Btn>
          </div>
        </section>

        <section id="once" className="once" aria-labelledby="once-h">
          <h2 id="once-h">You set it up once.</h2>
          <ol className="steps">
            {STEPS.map((s) => (
              <li key={s.title}>
                <div className="step-copy">
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="promise" className="promise" aria-labelledby="promise-h">
          <div className="why">
            <h2 id="promise-h">Why not Discord’s own GitHub webhook?</h2>
            <p>
              Discord can take GitHub’s webhooks directly. It’s free, and for a simple feed it’s enough. Syncro is for when people rely
              on the channel.
            </p>
          </div>
          <p className="promise-text">
            {PROMISE.split(" ").map((w, i) => (
              <span key={i}>
                <span data-w>{w}</span>{" "}
              </span>
            ))}
          </p>
          <div className="notes">
            <p>
              <b>Private repositories.</b> Everyone in the channel can read the commit messages, branch names and pull request titles you
              send there.
            </p>
            <p>
              <b>Slack and Telegram.</b> Planned. Today Syncro posts to Discord only.
            </p>
          </div>
        </section>

        <section className="close" aria-labelledby="close-h">
          <div className="close-in">
            <h2 id="close-h">Tonight, sleep on it.</h2>
            <p>Sign in with Google, install the GitHub app, and paste one webhook URL.</p>
            <Btn href={PATHS.signIn} size="lg">
              Start setup
            </Btn>
          </div>
        </section>
      </main>
      <Slip push={push} />
      <footer className="ftr">
        <p>Syncro posts GitHub activity to Discord.</p>
        <nav aria-label="Footer">
          <a className="nav-a" href="#night">
            How it works
          </a>
          <a className="nav-a" href="#once">
            Setup
          </a>
          <a className="nav-a" href={REPOSITORY}>
            GitHub
          </a>
          <a className="nav-a" href={PATHS.privacy}>
            Privacy
          </a>
          <a className="nav-a" href={PATHS.terms}>
            Terms
          </a>
        </nav>
      </footer>
    </div>
  );
}
