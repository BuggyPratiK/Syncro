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
import { EnvelopeIcon, GithubLogoIcon, LockIcon, SkipForwardIcon, XLogoIcon } from "../components/icons";
import { LINKS } from "../links";
import { DOCS_LINKS, PATHS } from "../paths";
import { Composer } from "./Composer";
import { Dial } from "./Dial";
import type { Film } from "./film/film";
import { layOutRest } from "./lay-out";
import { Log } from "./Log";
import { Morning } from "./Morning";
import { Brand, Btn } from "./parts";
import { SAMPLE, type Push } from "./push";
import { Setup } from "./Setup";
import { Slip } from "./Slip";
import firstTall from "./still/first-tall.webp";
import firstWide from "./still/first-wide.webp";
import heroTall from "./still/hero-tall.webp";
import heroWide from "./still/hero-wide.webp";
import { Twice } from "./Twice";

/** One caption for each stop of the push. */
const CAPTIONS = [
  { title: "You push.", body: "It’s late. GitHub signs the delivery and sends it straight to Syncro." },
  { title: "The signature matches.", body: "If it didn’t, the delivery would stop here." },
  { title: "It’s claimed once.", body: "If GitHub sends the same delivery again, the copy is dropped here." },
  { title: "The details are filled in.", body: "Syncro asks GitHub for the line counts and the changed files." },
  { title: "It’s in the channel.", body: "It’s still 02:14, and your Activity page shows the push as Sent." },
];

const PROMISE =
  "Syncro checks GitHub’s signature on every delivery, posts it once even if it arrives twice, and keeps a record for 30 days, including the reason when something couldn’t be sent.";

/** Upright phones, in the same terms as film.ts, which frames the scene for them. */
const PHONE = ["(min-height: 500px)", "(max-aspect-ratio: 13/10)"].map((q) => `(max-width: 799px) and ${q}`);
const STILL = "(prefers-reduced-motion: reduce)";

/**
 * The scene's first frame as a picture. Browsers need a second or more to get the
 * scene ready on a first visit, and this holds its place until then. With reduced
 * motion there is no opening, so the picture shows the scene after it.
 */
const First = () => (
  <picture className="hero-first" aria-hidden="true">
    <source media={PHONE.map((q) => `${STILL} and ${q}`).join(", ")} srcSet={heroTall} />
    <source media={STILL} srcSet={heroWide} />
    <source media={PHONE.join(", ")} srcSet={firstTall} />
    <img src={firstWide} alt="" fetchPriority="high" />
  </picture>
);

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
    const page = root.current;
    if (!page) return;
    Promise.all([import("./film/film"), layOutRest(page)])
      .then(([{ startFilm }]) => {
        if (!gone && root.current) film.current = startFilm(root.current, field.current);
      })
      // The file could not be loaded, for example because the connection dropped, or the film could not start.
      .catch(() => root.current?.setAttribute("data-plain", ""));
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
      <div className="stills" aria-hidden="true">
        <div />
        <div />
        <div />
        <div />
      </div>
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
          <a className="nav-a wide-only" href={PATHS.docs}>
            Docs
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
          <First />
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
            <div className="hero-act">
              <Btn href={PATHS.signIn}>Start setup</Btn>
              <p>Free and open source</p>
            </div>
            <Composer pushed={push} onPush={send} onSkip={skip} />
          </div>
        </section>

        <section id="night" className="film" aria-labelledby="night-h">
          <h2 id="night-h" className="sr">
            One push, from 02:14 to 09:00
          </h2>
          <div className="film-in">
            <button type="button" className="link film-skip" onClick={skip}>
              Skip to 09:00
              <SkipForwardIcon size={14} />
            </button>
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

        <section className="morning" data-later="" aria-labelledby="morning-h">
          <Morning push={push} />
        </section>

        <section id="once" className="once" data-later="" aria-labelledby="once-h">
          <h2 id="once-h">You set it up once.</h2>
          <Setup />
          <Btn href={PATHS.signIn}>Start setup</Btn>
        </section>

        <section id="promise" className="promise" data-later="" aria-labelledby="promise-h">
          <div className="why">
            <h2 id="promise-h">Why not Discord’s own GitHub webhook?</h2>
            <p>
              Discord can take GitHub’s webhooks directly, which is free and enough for a simple feed. Syncro is for teams that rely on
              the channel: it sends a message again if Discord was down, and you can look up what was sent.{" "}
              <a href={DOCS_LINKS.comparison}>Compare the two</a>.
            </p>
          </div>
          <p className="promise-text">
            {PROMISE.split(" ").map((w, i) => (
              <span key={i}>
                <span data-w>{w}</span>{" "}
              </span>
            ))}
          </p>
          <Log push={push} />
          <Twice push={push} />
          <div className="notes">
            <p>
              <b>
                <LockIcon />
                Using a private repository?
              </b>{" "}
              Everyone in the channel can read the commit messages, branch names and pull request titles you send there.
            </p>
            <p>
              <b>Syncro is free and open source.</b> It can only read your repositories, and{" "}
              <a href={LINKS.repository}>its code is on GitHub</a>.
            </p>
            <p>
              <b>Slack and Telegram are planned.</b> For now, Syncro only posts to Discord.
            </p>
          </div>
        </section>

        <section className="close" aria-labelledby="close-h">
          <div className="close-in">
            <h2 id="close-h">Set it up before bed.</h2>
            <p>Sign up with email or Google, install the GitHub app, and paste one webhook URL.</p>
            <Btn href={PATHS.signIn} size="lg">
              Start setup
            </Btn>
          </div>
        </section>
      </main>
      <Slip push={push} />
      <footer className="ftr">
        <nav aria-label="Footer">
          <a className="nav-a" href="#night">
            How it works
          </a>
          <a className="nav-a" href="#once">
            Setup
          </a>
          <a className="nav-a" href={PATHS.docs}>
            Docs
          </a>
          <a className="nav-a" href={LINKS.repository}>
            <GithubLogoIcon />
            GitHub
          </a>
          <a className="nav-a" href={LINKS.x} aria-label="BuggyPratiK on X">
            <XLogoIcon />
          </a>
          <a className="nav-a" href={LINKS.contact}>
            <EnvelopeIcon />
            Contact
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
