/**
 * The film behind the landing page: one continuous shot of the mark as a
 * monument on a salt lake. Scrolling moves the clock, and the camera walks round
 * the stone once in a day: a push at 02:14 crosses it in the dark, the moon sets,
 * the sun comes up on the other side. The mark belongs to the night: once the
 * message is in the channel the camera leaves it, and at sunset the word itself
 * rises from the lake.
 *
 * The page is complete without this file. It is loaded once the text is on
 * screen and works on the finished markup, writing styles straight to the
 * elements, because React would be too slow for every frame of a scroll.
 */

import { ARC_HORIZON, NINE, PUSHED } from "../times";
import { makeDial } from "./dial";
import { lake } from "./lake";
import { LENGTH, along, alongSoft, markField } from "./mark";
import { clamp, docTop, followScroll, inOut, lerp, outQuint, play, prefersReduced, smooth, span, spline } from "./math";
import { Scene, type Camera, type Vec3 } from "./scene";
import { air, backdrop, behind, css, skyAt, sunHeight, wantsInk } from "./sky";
import { CAM, FILM, FILM_SCREENS, FIRST, LIGHT, MARK_UNTIL, NIGHT, OPEN, PACE, RISE, TALL, TIME, WORD_FROM } from "./timeline";
import { WORD_W, buildWord, type Word } from "./word";

export interface Film {
  /** The visitor pushed: the slip takes off from the form's place on screen. */
  push: (field: DOMRect) => void;
  /** Plays the night quickly and ends at the morning. */
  skip: () => void;
  stop: () => void;
}

/** Odometer digits for a time in minutes: each wheel turns only as the one to its right passes 9. */
function wheels(min: number): number[] {
  const m = min % 60;
  const h = Math.floor(min / 60) + span(m, 59, 60);
  const ones = m % 10;
  const tens = Math.floor(m / 10) + span(ones, 9, 10);
  const hOnes = h % 10;
  return [Math.floor(h / 10), hOnes, tens % 6, ones];
}

/** Pixels per degree of the sun's height. */
const PER_DEGREE = 0.46;
const arcY = (min: number) => ARC_HORIZON - sunHeight(min) * PER_DEGREE;

/** What the sky is doing, in the words a person would use. */
const moment = (min: number) =>
  min < 153 ? "The moon goes down" : min < 300 ? "Deep night" : min < 370 ? "First light" : min < 430 ? "Sunrise" : "Morning";
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(Math.round(min) % 60).padStart(2, "0")}`;

/** Fast at first: the word is out of the water before its first tip can be mistaken for anything else. */
const outQuad = (t: number) => 1 - (1 - t) ** 2;

/** Moves a towards b, covering the same share of the gap per second at any frame rate. */
const ease = (a: number, b: number, dt: number, ms: number) => b + (a - b) * Math.exp(-dt / ms);

/**
 * Type this large takes the browser a moment to draw the first time. Kept a hair
 * above invisible, it is drawn while the hero is read and not in mid-scroll.
 * It also stays readable to screen readers wherever the page is.
 */
const show = (o: number) => Math.max(o, 0.002).toFixed(3);

/** The same condition as in home.css. */
const LOW = "(max-height: 499px) and (min-aspect-ratio: 13/10)";

/** Room for the menu where the slip hangs right under it. */
const MENU = 60;

const TAKE = 3600;
/** The picture of the first frame fades out over the scene in this time (home.css), and then the opening sets off. */
const HANDOVER = 300;
/** Sets off gently, because it starts from a picture that has been standing still. */
const settling = (t: number) => (1 - t ** 1.7) ** 4;
const PULSE_EVERY = 7500;
const PULSE_RUN = 3600;
/** The visitor's push: the slip flies to the stone, then rides the light across it. */
const RUN = 4400;
const FLY = 0.17;

/** pushed: where the form was, if the visitor pushed before this was loaded. */
export function startFilm(root: HTMLElement, pushed: DOMRect | null): Film {
  const cv = root.querySelector("canvas");
  if (!cv) throw new Error("the landing page has no canvas");
  const reduced = prefersReduced();
  const q = (s: string) => root.querySelector<HTMLElement>(s);
  const film = q(".film");
  const slip = q(".slip");
  const slipIn = q(".slip-in");
  const pole = q(".slip-pole");
  const flap = q(".leaf-flap");
  const shades = Array.from(root.querySelectorAll<HTMLElement>(".leaf-shade"));
  const stamps = Array.from(root.querySelectorAll<HTMLElement>(".slip li"));
  const header = q(".hdr");
  const bar = q(".hdr-bar");
  const behindAll = q(".backdrop");
  const stills = Array.from(root.querySelectorAll<HTMLElement>(".stills > div"));
  const barColour = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const clock = q(".clock");
  const dialEl = q(".dial");
  const arc = q(".arc");
  const says = q("[data-moment]");
  const discs = Array.from(root.querySelectorAll<SVGCircleElement>(".arc circle"));
  const sleep = q(".sleep");
  const skipper = q(".film-skip");
  const promise = q(".promise");
  const notes = q(".notes");
  const close = q(".close-in");
  const caps = Array.from(root.querySelectorAll<HTMLElement>(".cap"));
  const words = Array.from(root.querySelectorAll<HTMLElement>("[data-w]"));
  const reels = Array.from(root.querySelectorAll<HTMLElement>("[data-wheel]"));
  const links = Array.from(root.querySelectorAll<HTMLElement>("[data-nav]"));
  const leads = Array.from(root.querySelectorAll<HTMLElement>(".hero .btn, .morning .btn, .once > .btn"));
  const stops = [".morning", ".once", ".promise", ".close"].map(q);
  const scene = new Scene(cv, [() => lake("mark"), () => lake("word")], {
    needs: ["uMark"],
    onFirstFrame: () => {
      root.removeAttribute("data-still");
      // Under the picture of the same frame it is simply there. Anywhere else on the page it fades in.
      root.setAttribute("data-ready", scrollY < at.screen / 2 ? "now" : "");
      root.setAttribute("data-begun", "");
      // Once it has faded in there is nothing left to stand in for.
      setTimeout(() => root.toggleAttribute("data-shown", scene.ok), 1500);
      setTimeout(open, HANDOVER);
    },
    onGone: () => {
      root.removeAttribute("data-ready");
      root.removeAttribute("data-shown");
      root.setAttribute("data-still", "");
      // The scene can give up while it is still being made, before there is anything to paint with.
      queueMicrotask(() => paint());
    },
  });
  if (!scene.ok) root.setAttribute("data-still", "");
  const st = {
    tau: 0,
    // The same place before reduced motion turns it into a still frame.
    raw: 0,
    // Skipping to the morning: how far the slip has gone, then what else is on screen, and the camera's way from there into the night.
    away: 0,
    leaving: 0,
    bridge: 1,
    pose: null as Camera | null,
    cam: null as Camera | null,
    drift: 0,
    y: 0,
    moving: false,
    held: false,
    arcW: 0,
    minute: -1,
    take: 1,
    clock: 0,
    pulse: -1,
    // How fast the water runs, 0 to 1. It gathers way and runs out slowly, and never stops dead with the mouse.
    flow: 0,
    water: 0,
    snap: 1,
    // Pointer in the window, -1 to 1, and the lantern it carries over the stone: x, z, strength.
    tx: 0,
    ty: 0,
    mx: 0,
    my: 0,
    px: -1,
    py: -1,
    ptr: [0, 0, 0] as [number, number, number],
    aim: [0, 0, 0] as [number, number, number],
    // The visitor's push, 0 to 1, where its slip took off, and whether there has been one.
    run: 1,
    from: [0, 0] as [number, number],
    sent: pushed !== null,
    // How far the slip has opened in the hero, after the visitor's push has been posted.
    open: pushed ? 1 : 0,
    stamped: 0,
    word: null as Word | null,
    slipW: slipIn?.offsetWidth ?? 0,
    slipH: 0,
    h1Top: 0,
    // Middle of the notes, down the page.
    notesAt: 0,
    h1End: 0,
    // Top and bottom of the page's own filled buttons.
    leads: [] as [number, number][],
    capEnd: [] as number[],
    /** Right end of the last caption's text. */
    capRight: 0,
    // A phone's demo in the hero: how far the page has made room for it, and whether it should.
    demo: 0,
    demoOn: false,
    // Where the page was when the visitor pushed.
    pushY: 0,
    barAt: 0,
  };
  /*
   * Where things are down the page, measured when something changes size and not
   * on every frame. `screen` is the height of one screen as the stylesheet means it
   * (svh). The window's own height will not do: on a phone it changes whenever the
   * address bar comes or goes, and the hours would jump with it.
   */
  const at = {
    screen: innerHeight,
    /** Upright phone, a phone on its side (too low for text above the lake, so it stands beside it), or anything wider. */
    form: "wide" as "phone" | "low" | "wide",
    film: 0,
    /** The film's last position before it unpins. */
    over: 0,
    stops: [] as number[],
    promise: 0,
    notesEnd: 0,
    /** Scroll positions between which the word comes out of the lake. */
    rise: [0, 1] as [number, number],
    /** The hero's camera distance and height on the picture that put the stone into that space. */
    fit: null as { dist: number; sy: number } | null,
    /** The same, lower and smaller, while a push is shown above the stone. */
    fitDemo: null as { dist: number; sy: number } | null,
  };
  if (scene.ok) {
    void markField().then(({ size, data }) => {
      if (!gone) scene.addMap("uMark", size, size, data, 4);
    });
  }
  let gone = false;
  let intro = () => undefined as void;
  // The opening waits for the first picture, so it is never half over before it can be seen.
  const open = () => {
    if (st.take === 0 && !gone) intro = play(TAKE, (t) => t, (t) => (st.take = t));
  };
  const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 300));
  idle(() => {
    if (!scene.ok) return;
    void buildWord("Syncro", '"Newsreader Display"', 460, innerWidth < 800 ? 1200 : 1920).then((w) => {
      if (!w || gone) return;
      scene.addMap("uWord", w.w, w.h, w.data);
      st.word = w;
      measure();
      paint();
    });
  });

  /** Draws the sun's path as wide as the clock above it. */
  const measureArc = () => {
    if (!clock || !dialEl || !arc) return;
    st.arcW = Math.round(clock.offsetWidth * 0.8);
    dialEl.style.width = `${st.arcW}px`;
    const x = (min: number) => (((min - PUSHED) / (NINE - PUSHED)) * st.arcW).toFixed(1);
    let d = "";
    for (let m = PUSHED; m <= NINE; m += 7) d += `${d ? "L" : "M"}${x(m)} ${arcY(m).toFixed(1)}`;
    let line = `M0 ${ARC_HORIZON}H${st.arcW}`;
    for (let h = 3; h <= 9; h++) line += `M${x(h * 60)} ${ARC_HORIZON}v5`;
    arc.querySelector(".arc-path")?.setAttribute("d", d);
    arc.querySelector(".arc-line")?.setAttribute("d", line);
  };
  measureArc();
  void document.fonts.ready.then(measureArc);

  const tauAt = (y: number) => {
    if (y < at.film) return span(y, 0, at.film);
    if (y < at.over) return spline((y - at.film) / at.screen, PACE)[0];
    let prev = at.over;
    let tau = 1 + FILM;
    for (const [i, top] of at.stops.entries()) {
      if (i === 0) {
        prev = Math.max(at.over, top);
        if (y < prev) return tau;
        continue;
      }
      if (y < top) return tau + span(y, prev, top);
      prev = top;
      tau++;
    }
    return tau;
  };
  /** The scroll position of a place between two of the stops after the film. */
  const yOf = (tau: number) => {
    const i = Math.min(2, Math.floor(tau - 9));
    const from = i === 0 ? Math.max(at.over, at.stops[0]) : at.stops[i];
    return lerp(from, at.stops[i + 1], tau - 9 - i);
  };

  /** Page position at which the clock shows a time. The clock only ever runs forward down the page, so halving finds it. */
  const placeOf = (min: number) => {
    let [a, b] = [0, FILM_SCREENS];
    for (let i = 0; i < 26; i++) {
      const mid = (a + b) / 2;
      if (spline(spline(mid, PACE)[0], TIME)[0] < min) a = mid;
      else b = mid;
    }
    // Several places show 02:14; the night starts at the last of them.
    if (min <= PUSHED) {
      [a, b] = [0, FILM_SCREENS];
      for (let i = 0; i < 26; i++) {
        const mid = (a + b) / 2;
        if (spline(mid, PACE)[0] < NIGHT[0]) a = mid;
        else b = mid;
      }
    }
    return at.film + b * at.screen;
  };

  /** The corners of the stone, for finding its place on screen. */
  const corners = [-2.9, 2.9].flatMap((x) => [-2.9, 2.9].flatMap((z) => [0, 0.98].map((y): Vec3 => [x, y, z])));
  /** The hero's camera, moved back and up or down until the stone stands between two heights of the page. */
  const fitStone = (top: number, bottom: number) => {
    const [, az, el, dist, foc, sx, sy] = TALL[0];
    const cam: Camera = { at: [0, 0.2, 0], az, el, dist, foc, sx, sy };
    for (let i = 0; i < 6; i++) {
      const ys = corners.map((c) => scene.project(c, cam)[1]);
      const [a, b] = [Math.min(...ys), Math.max(...ys)];
      cam.dist = clamp((cam.dist * (b - a)) / Math.max(40, bottom - top), 17, 44);
      cam.sy += ((a + b) / 2 - (top + bottom) / 2) / (cv.clientHeight / 2);
    }
    return { dist: cam.dist, sy: cam.sy };
  };

  /** Finds everything's place again. Run when the window, a font or a card has changed size. */
  const measure = () => {
    if (!film) return;
    at.screen = film.querySelector<HTMLElement>(".film-in")?.offsetHeight || innerHeight;
    at.form = matchMedia(LOW).matches ? "low" : innerWidth < 800 ? "phone" : "wide";
    at.film = docTop(film);
    at.over = at.film + film.offsetHeight - at.screen;
    at.stops = stops.flatMap((s, i) => (s ? [docTop(s) + (i === 3 ? at.screen * 0.4 : 0)] : []));
    at.promise = promise ? docTop(promise) : 0;
    at.notesEnd = notes ? docTop(notes) + notes.offsetHeight : 0;
    const foot = q(".hero-foot");
    const button = q(".hero-foot .btn");
    at.fit = at.fitDemo = null;
    if (at.form === "phone" && foot && button) {
      at.fit = fitStone(st.h1End - 2, docTop(foot) + 2);
      at.fitDemo = fitStone(st.h1End + st.slipH + 14, docTop(button) - 8);
    }
    if (at.stops.length === 4) {
      // The word starts once the last lines are clear of the water it comes out of, and so never stands behind them.
      const w = st.word;
      const cam = wordCamera();
      const water = scene.project([0, 0, 0.17], cam)[1];
      const top = w ? scene.project([0, w.top + w.low, 0.17], cam)[1] : water - 120;
      const from = Math.max(yOf(RISE[0]), at.notesEnd - water + 28);
      at.rise = [from, Math.max(yOf(RISE[1]), from + (water - top) * 1.6)];
    }
  };
  /** Width of the picture for a height of one. */
  const across = () => innerWidth / Math.max(1, cv.clientHeight);
  /** An upright tablet shows less to the sides than the shot was framed for: the camera steps back until it all fits. */
  const narrower = () => (at.form === "wide" ? clamp(across() / 1.25, 0.5, 1) : 1);
  /** How far back the camera stands for the word. It is as wide as the window lets it be. */
  const wordDistance = (foc: number) => {
    const aspect = across();
    const share = { phone: 0.88, low: 0.44, wide: 0.8 }[at.form];
    return (WORD_W / 2 / share / (at.form === "low" ? aspect : Math.min(aspect, 1.75))) * foc;
  };
  const keys = () => (at.form === "phone" ? TALL : CAM);
  /**
   * How far the picture is moved to the side, in half screen heights. A phone on its
   * side has more of those across, and everything stands in the half without text.
   */
  const aside = (tau: number, sx: number, word: number) => {
    if (at.form !== "low") return sx * narrower();
    const aspect = across();
    const told = smooth(span(tau, 0.4, 1)) * (1 - smooth(span(tau, 5.6, 6.4)));
    return lerp(((sx + 0.55 * told) * aspect) / 1.6, 0.47 * aspect, word);
  };
  const wordCamera = (): Camera => {
    const [az, el, , foc, sx, sy] = spline(12, keys());
    return { at: [0, 1, 0], az, el, dist: wordDistance(foc), foc, sx: aside(12, sx, 1), sy };
  };

  const paint = (cut = false) => {
    const { tau, take } = st;
    const phone = at.form === "phone";
    const low = at.form === "low";
    const v = spline(tau, keys());
    if (at.fit && at.fitDemo && tau < 0.6) {
      // On a phone the hero's text decides where the stone can stand.
      const k = 1 - smooth(span(tau, 0, 0.6));
      v[2] = lerp(v[2], lerp(at.fit.dist, at.fitDemo.dist, smooth(st.demo)), k);
      v[5] = lerp(v[5], lerp(at.fit.sy, at.fitDemo.sy, smooth(st.demo)), k);
    }
    // Reduced motion keeps the camera still, but the hours still pass: that is colour, not movement.
    const inNight = st.raw >= NIGHT[0] && st.raw <= NIGHT[1];
    const time = spline(inNight ? st.raw : tau, TIME)[0];
    // Without the scene a few pictures stand in, each with the light of its own hour, and no glow around the sun.
    const picture = scene.ok || tau < 0.55 ? -1 : tau < 6.1 ? 0 : tau < 7.5 ? 1 : st.y < at.over + at.screen * 0.12 ? 2 : tau > 11.7 ? 3 : -1;
    const sky = scene.ok
      ? skyAt(time)
      : { ...skyAt(picture === 1 ? Math.min(time, 240) : picture === 2 ? NINE : time), warm: [0, 0, 0] as Vec3 };

    const told = spline(tau, LIGHT)[0];
    // The opening belongs to the hero: whoever jumps ahead of it does not take it along.
    const drawn = tau > 1 ? LENGTH : LENGTH * inOut(span(take, 0.22, 0.96));
    // While the visitor's push takes off the strip goes dark, then the light sets out again from the start.
    const ran = st.run < FLY ? LENGTH : LENGTH * inOut(span(st.run, FLY + 0.02, 0.94)) + 0.02;
    const dark = st.run < FLY ? smooth(span(st.run, 0, FLY * 0.6)) : 0;
    const prog = Math.min(told, drawn, ran);
    const arrived = smooth(span(prog, LENGTH - 0.7, LENGTH));

    const f = clamp(v[6]);
    const near = alongSoft(prog, 0.35, 1.1);
    const settle = settling(take) * (1 - smooth(span(tau, 0.4, 1)));
    const first = phone ? FIRST.phone : FIRST.wide;
    // The first frame has to match its picture, wherever the pointer is.
    const lean = (1 - 0.65 * smooth(span(tau, 0.4, 1.2))) * (1 - settle);
    const [vw, vh] = [innerWidth, at.screen];
    const { over } = at;
    const w = st.word;
    const word = smooth(span(tau, WORD_FROM - 0.5, WORD_FROM));
    const back = wordDistance(v[3]);
    const obj = tau < MARK_UNTIL ? 1 : tau > WORD_FROM && st.word ? 2 : 0;
    // As the film unpins, the mark leaves with the night. Once it is out of sight the view drifts back to the middle.
    // On a phone it stands over the clock, so it has to be gone before the clock comes up to it.
    const leave = smooth(span(st.y, over, over + vh * (phone ? 0.3 : 0.75))) * (1 - smooth(span(tau, MARK_UNTIL, 10.4)));
    let cam: Camera = {
      at: [near[0] * f, lerp(lerp(0.2, 0.35, f), 1, word), near[2] * f],
      az: v[0] - 22 * settle + st.mx * 3.2 * lean,
      el: v[1] + 12 * settle - st.my * 1.8 * lean,
      dist: lerp(lerp(v[2] / narrower(), back, word), first.dist, settle),
      foc: v[3],
      sx: lerp(aside(tau, v[4], word), first.sx, settle) - 2.4 * leave,
      sy: lerp(v[5], first.sy, settle),
    };
    if (st.bridge < 1 && st.pose) {
      // Skipping ahead: the camera walks from where it stood in the hero into the night.
      const [p, k] = [st.pose, st.bridge];
      cam = {
        at: [0, 1, 2].map((i) => lerp(p.at[i], cam.at[i], k)) as Vec3,
        az: lerp(p.az, cam.az, k),
        el: lerp(p.el, cam.el, k),
        dist: lerp(p.dist, cam.dist, k),
        foc: lerp(p.foc, cam.foc, k),
        sx: lerp(p.sx, cam.sx, k),
        sy: lerp(p.sy, cam.sy, k),
      };
    }
    st.cam = cam;
    const xz = along(prog);
    scene.set(
      cam,
      {
        uZen: sky.zen,
        uMid: sky.mid,
        uHor: sky.hor,
        uWarm: sky.warm,
        uSun: sky.sun,
        uMoon: sky.moon,
        uKey: sky.key,
        uKeyC: sky.keyColour,
        uWater: sky.water,
        uStars: sky.stars,
        uMoonOn: sky.moonOn,
        uSunUp: smooth(span(sky.height, -1.5, 0.5)),
        uLamp: sky.lamp * (1 - dark),
        uHead: obj === 1 ? 1 - arrived : 0,
        uObj: Math.min(obj, 1),
        uRise: w ? lerp(-w.top - 0.1, w.low - 0.05, outQuad(span(st.y, at.rise[0], at.rise[1]))) : 0,
        uWordTop: w?.top ?? 0,
        uWordLow: w?.low ?? 0,
        uWordBox: w?.box ?? [1, 1, 0],
        uTail: w?.tail ?? 0,
        uFill: arrived,
        uPulse: st.pulse,
        uPtr: st.ptr,
        uH: 1.05,
        uProg: prog,
        uTime: st.water / 1000 + tau * 6 + st.drift,
        uHeadXZ: [xz[0], xz[2]],
      },
      cut,
      // Between the two the lake is empty and both programs draw the same picture.
      tau > (MARK_UNTIL + WORD_FROM) / 2 ? 1 : 0,
    );

    // A plain sky stands in until the picture is there.
    if (behindAll && !root.hasAttribute("data-shown")) {
      behindAll.style.background = backdrop(sky, 0.5 - (Math.tan((cam.el * Math.PI) / 180) * cam.foc + cam.sy) / 2);
    }

    if (!scene.ok) stills.forEach((el, i) => el.toggleAttribute("data-on", i === picture));

    // Type takes whichever of ink or paper reads better on what is behind it, each piece for itself.
    const ink = (el: HTMLElement | null, x: number, y: number) =>
      el?.toggleAttribute("data-ink", wantsInk(behind(sky, scene.view(x, y))));
    ink(header, vw * 0.7, 40);
    // Where the page's own text passes under the menu, the menu stands on a strip of the sky behind it.
    const passing = (tau < 1 && st.y > st.h1Top - (header?.offsetHeight ?? 0)) || (st.y > over && st.y < at.notesEnd);
    header?.toggleAttribute("data-bar", passing);
    if (bar && passing) {
      // Halfway between the sky's colour at the edge and in the middle.
      const [edge, mid] = [0, 0.5].map((x) => air(sky, scene.view(vw * x, 40)));
      bar.style.backgroundColor = css(edge.map((c, i) => (c + mid[i]) / 2) as Vec3);
    }
    // The phone browser's own bar takes the colour of the sky it borders on. Asked for sparingly: each change repaints it.
    if (barColour && performance.now() - st.barAt > 180) {
      const top = css(air(sky, scene.view(vw * 0.5, 2)));
      if (top !== barColour.content) {
        barColour.content = top;
        st.barAt = performance.now();
      }
    }
    ink(sleep, vw * 0.22, phone ? 126 : vh * (low ? 0.3 : 0.22));
    ink(clock, vw * 0.76, vh * (phone ? 0.8 : 0.735));
    ink(arc, vw * 0.76, vh * 0.92);
    ink(close, vw * (low ? 0.25 : 0.5), vh * 0.26);
    notes?.toggleAttribute("data-dusk", tau > 11 && !wantsInk(behind(sky, scene.view(vw * 0.3, clamp(st.notesAt - st.y, 0, vh)))));

    if (slip && slipIn && pole && flap) {
      const flying = st.run < FLY;
      const spot = scene.project(along(flying ? 0 : prog, 0.56));
      const e = flying ? smooth(span(st.run, 0, FLY)) : 1;
      // The slip leans to whichever side has room, slides across its pole as the light crosses the screen, and never leaves it.
      const wide = st.slipW;
      const left = clamp(spot[0] - smooth(span(spot[0] / vw, 0.55, 0.95)) * wide, low ? vw * 0.5 : 12, vw - wide - 12);
      const side = (spot[0] - left) / wide;
      const mast = phone ? 10 : vh < 760 ? 14 : 64;
      // On a phone the page makes room for the slip only while the push is shown. Scrolling on puts it away.
      const y = phone && tau < 0.9 ? scrollY : st.y;
      const inHero = !st.sent ? 0 : phone ? (st.demoOn ? 1 : st.demo) * (1 - smooth(span(y - st.pushY, 40, 130))) : 1;
      const on = Math.max(inHero, smooth(span(tau, 0.9, 1.15))) * (1 - smooth(span(tau, 5.85, 6.1))) * (1 - st.away);
      // On a phone it stays under the headline, and in the film under the captions, which reach further down there.
      const step = clamp(tau - 1, 0, caps.length - 1);
      const [cap, next] = [st.capEnd[Math.floor(step)] ?? 0, st.capEnd[Math.ceil(step)] ?? 0];
      const hero = tau < 0.5;
      const below = hero ? st.h1End - y + 6 : lerp(cap, next, smooth(span(step % 1, 0.8, 1))) + 18;
      // Beside the text it only has to stay clear of the menu.
      const under = phone ? below : low || hero ? MENU : 0;
      const roof = under > 0 ? under + st.slipH + mast : 0;
      // Open: in the hero once the push has landed, and again in the film.
      const inFilm = reduced ? Number(tau > OPEN[0]) : smooth(span(tau, OPEN[0], OPEN[1]));
      const fold = Math.max(st.open * (1 - smooth(span(tau, 0.04, 0.3))), inFilm);
      // The flap falls towards the reader. On wide screens the slip rises as it opens, so the stone stays in view.
      let rise = phone || low ? 0 : st.slipH * fold;
      let px = lerp(st.from[0], spot[0], e);
      let py = lerp(st.from[1], spot[1], e) - Math.sin(e * Math.PI) * 60;
      let hold = mast * e;
      if (hero) {
        // The pole's foot never leaves the light, and the pole reaches the slip however far that has opened.
        // Without room above, the pole gets shorter, down to nothing, and the slip covers the stone.
        hold = Math.min(hold + rise, py - (under + st.slipH) * e);
        rise = 0;
      } else py = Math.max(py, roof * e);
      if (!phone && inFilm > 0) {
        // Posted: the message lets go of the stone and hangs clear of the caption: beside it, or below where there is no room.
        const edge = Math.min(vw * (vw < 1100 ? 0.61 : 0.575), vw - wide - (low ? 16 : 36));
        const top = low ? MENU : Math.max(vh * 0.2, edge < st.capRight + 12 ? st.capEnd[4] + 28 : 0);
        px = lerp(px, edge + side * wide, inFilm);
        py = lerp(py, top + 2 * st.slipH, inFilm);
        hold *= 1 - inFilm;
        rise = st.slipH * inFilm;
      }
      flap.style.transform = `rotateX(${(-180 * fold).toFixed(2)}deg)`;
      slip.toggleAttribute("data-open", fold > 0.002);
      const turn = Math.sin(fold * Math.PI);
      shades.forEach((el) => (el.style.opacity = (turn * 0.6).toFixed(3)));
      slip.style.opacity = show(on);
      slip.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
      slipIn.style.transform = `translate(${(-100 * side * e).toFixed(2)}%, calc(-100% - ${(hold + rise).toFixed(1)}px))`;
      pole.style.transform = `scaleY(${(Math.max(0, hold) / 64).toFixed(3)})`;
      const far = flying ? 0 : prog / LENGTH;
      const count = [0.24, 0.46, 0.68, 0.985].filter((mark) => far > mark).length;
      if (count !== st.stamped) {
        stamps.forEach((el, i) => el.toggleAttribute("data-on", i < count));
        slip.toggleAttribute("data-filled", count > 2);
        // The slip gives under each stamp. Scrolling back lifts the ink without a blow.
        if (count > st.stamped && !reduced) {
          slipIn.animate([{ translate: "0 0" }, { translate: "0 7px", offset: 0.35 }, { translate: "0 0" }], {
            duration: 260,
            delay: 70,
            easing: "cubic-bezier(0.2, 0, 0, 1)",
          });
        }
        st.stamped = count;
      }
    }

    caps.forEach((el, i) => {
      const a = 1 + i;
      const inn = span(tau, a + (i === 0 ? 0 : 0.04), a + 0.3);
      const out = span(tau, a + 0.78, a + 0.98);
      const o = smooth(inn) * (1 - smooth(out)) * (1 - st.leaving);
      el.style.opacity = show(o);
      el.style.transform = `translate3d(0, ${((1 - outQuint(inn)) * 40 - smooth(out) * 24).toFixed(1)}px, 0)`;
    });

    // While the page moves the wheels turn freely; at rest they stop on a whole minute.
    const face = reduced ? Math.round(time) : lerp(time, Math.round(time), smooth(st.snap));
    wheels(face).forEach((n, i) => {
      if (reels[i]) reels[i].style.transform = `translate3d(0, ${(-n * 1.2).toFixed(3)}em, 0)`;
    });
    if (clock) {
      // Gone before the page carries it up under the menu.
      const on = smooth(span(tau, 0.85, 1.15)) * (1 - smooth(span(st.y, over + vh * 0.06, over + vh * (phone ? 0.34 : 0.42)))) * smooth(st.bridge) * (1 - st.leaving);
      // Full size for the whole stretch it can be dragged in, so it never changes under a hand.
      const grow = smooth(span(tau, 5.8, NIGHT[0]));
      clock.style.opacity = show(on);
      clock.style.transform = `scale(${lerp(0.36, 0.8, grow).toFixed(4)})`;
      if (arc && dialEl) {
        const min = clamp(time, PUSHED, NINE);
        arc.style.opacity = show(on * smooth(span(grow, 0.6, 1)));
        dialEl.toggleAttribute("data-live", grow > 0.9 && on > 0.6);
        const spot = `translate(${(((min - PUSHED) / (NINE - PUSHED)) * st.arcW).toFixed(2)}px, ${arcY(min).toFixed(2)}px)`;
        discs.forEach((c) => (c.style.transform = spot));
        const whole = Math.round(min);
        if (whole !== st.minute) {
          st.minute = whole;
          dialEl.setAttribute("aria-valuenow", String(whole));
          dialEl.setAttribute("aria-valuetext", `${hhmm(whole)}, ${moment(whole)}`);
          if (says && says.textContent !== moment(whole)) says.textContent = moment(whole);
        }
      }
    }
    if (sleep) {
      const o = smooth(span(tau, 5.98, NIGHT[0])) * (1 - smooth(span(tau, 7.9, 8.3))) * smooth(st.bridge);
      sleep.style.opacity = show(o);
      sleep.style.transform = `translate3d(0, ${((1 - o) * 16).toFixed(1)}px, 0)`;
    }
    if (skipper) {
      // On a phone the clock needs its place once the night runs.
      const end = phone ? 5.8 : 8.2;
      const on = smooth(span(tau, 0.9, 1.2)) * (1 - smooth(span(tau, end, end + 0.3))) * smooth(st.bridge) * (1 - st.leaving);
      skipper.style.opacity = on.toFixed(3);
      skipper.toggleAttribute("data-on", on > 0.4);
      ink(skipper, vw * 0.1, vh * 0.92);
    }
    if (promise && words.length) {
      const r = span(st.y, at.promise - vh * 0.45, at.promise + vh * 0.28) * (words.length + 6);
      words.forEach((w, i) => {
        w.style.opacity = lerp(0.24, 1, span(r, i, i + 5)).toFixed(3);
      });
    }
    if (close) {
      const o = smooth(span(tau, 11.84, 11.99));
      close.style.opacity = show(o);
      close.style.transform = `translate3d(0, ${((1 - o) * 32).toFixed(1)}px, 0)`;
    }
    const shut = close ? smooth(span(tau, 11.84, 11.99)) > 0.5 : false;
    header?.toggleAttribute("data-lead", shut || st.leads.some(([a, b]) => b > st.y + header.offsetHeight && a < st.y + vh));
    const here = tau >= 1 && tau < 9.4 ? "night" : tau >= 9.6 && tau < 10.9 ? "once" : "";
    links.forEach((l) => {
      if (l.dataset.nav === here) l.setAttribute("aria-current", "true");
      else l.removeAttribute("aria-current");
    });
  };

  const remeasure = () => {
    st.slipW = slipIn?.offsetWidth ?? 0;
    st.slipH = slipIn?.offsetHeight ?? 0;
    const h1 = q("h1");
    st.notesAt = notes ? docTop(notes) + notes.offsetHeight / 2 : 0;
    st.h1Top = h1 ? docTop(h1) : 0;
    st.h1End = h1 ? docTop(h1) + h1.offsetHeight : 0;
    st.leads = leads.map((b) => [docTop(b), docTop(b) + b.offsetHeight]);
    st.capEnd = caps.map((c) => c.offsetTop + c.offsetHeight);
    const [cap, line] = [caps.at(-1), caps.at(-1)?.querySelector("p")];
    st.capRight = cap && line ? cap.offsetLeft + line.offsetWidth : 0;
    measure();
    measureArc();
  };
  // Before the first frame, which would otherwise not know where it is on the page.
  remeasure();

  const follow = followScroll((y, moving) => {
    // Around the film the header would cross large text, so it leaves on the way down and returns on the way up.
    const tau = tauAt(y);
    if (Math.abs(y - st.y) > 2) root.toggleAttribute("data-nav-off", y > st.y && (tau > 8.98 || (y > st.h1Top - (header?.offsetHeight ?? 0) && tau < 0.9)));
    st.y = y;
    st.moving = moving;
    const was = st.tau;
    st.raw = tau;
    // Reduced motion: the film cuts from frame to frame and never travels.
    st.tau = !reduced ? tau : tau < 1 ? 0 : tau < 9 ? Math.floor(tau) + 0.55 : Math.round(tau);
    paint(reduced && was !== st.tau);
    wake();
  });

  // Runs while something moves by itself: water and the lamp where the page rests on them, the pointer's light, the clock settling.
  let raf = 0;
  let prev = 0;
  const tick = (now: number) => {
    raf = 0;
    const dt = Math.min(50, prev ? now - prev : 16);
    prev = now;
    const { tau } = st;
    const open = scene.ok && (tau < 0.9 || tau > 11.2);
    st.clock += dt;

    // Now and then a brighter stretch runs the length of the lit strip.
    if (st.pulse > -1) {
      const t = ((st.clock % PULSE_EVERY) - (PULSE_EVERY - PULSE_RUN)) / PULSE_RUN;
      st.pulse = t > 0 ? -0.8 + (LENGTH + 1.6) * smooth(t) : -1;
    } else if (open && st.take === 1 && tau < 0.04 && st.run === 1 && st.clock % PULSE_EVERY > PULSE_EVERY - PULSE_RUN) st.pulse = -0.8;

    st.snap = clamp(st.snap + (st.moving ? -dt / 120 : dt / 320));
    st.mx = ease(st.mx, st.tx, dt, 260);
    st.my = ease(st.my, st.ty, dt, 260);
    st.demo = ease(st.demo, st.demoOn ? 1 : 0, dt, 150);
    if (Math.abs(st.demo - Number(st.demoOn)) < 0.002) st.demo = Number(st.demoOn);
    const lampOn = skyAt(spline(tau, TIME)[0]).lamp;
    const wall = tau > WORD_FROM;
    const seen = st.px >= 0 && lampOn > 0.01;
    const hit = !seen ? null : wall ? scene.onWall(st.px, st.py, 0.3) : scene.under(st.px, st.py, 0.5);
    const over = !hit ? 0 : wall ? 1 - smooth(span(Math.max(Math.abs(hit[0]) - 5, Math.abs(hit[1] - 1.8) - 1.9), 0, 1)) : 1 - smooth(span(Math.hypot(hit[0], hit[1]), 3.4, 6));
    if (hit && over > 0) {
      // A lantern that has gone out comes back where the pointer is, not where it was.
      if (st.ptr[2] < 0.02) [st.ptr[0], st.ptr[1]] = hit;
      [st.aim[0], st.aim[1]] = hit;
    }
    // Until the first frame nothing stirs, so that it is the one in the picture.
    const begun = root.hasAttribute("data-begun");
    st.aim[2] = begun ? over * lampOn : 0;
    st.ptr = [ease(st.ptr[0], st.aim[0], dt, 90), ease(st.ptr[1], st.aim[1], dt, 90), ease(st.ptr[2], st.aim[2], dt, 160)];

    const moved = Math.abs(st.mx - st.tx) + Math.abs(st.my - st.ty) > 0.003;
    st.flow = ease(st.flow, open || moved ? 1 : 0, dt, open || moved ? 350 : 500);
    if (begun) st.water += dt * st.flow;

    // While the page travels the scroll paints every frame already.
    if (!document.hidden && !follow.running()) paint();
    const busy =
      open ||
      st.pulse > -1 ||
      (st.moving ? st.snap > 0 : st.snap < 1) ||
      st.demo !== Number(st.demoOn) ||
      moved ||
      st.flow > 0.02 ||
      Math.abs(st.ptr[2] - st.aim[2]) > 0.004 ||
      (st.aim[2] > 0 && Math.hypot(st.ptr[0] - st.aim[0], st.ptr[1] - st.aim[1]) > 0.004);
    if (busy) raf = requestAnimationFrame(tick);
    else prev = 0;
  };
  const wake = () => {
    if (!reduced) raf ||= requestAnimationFrame(tick);
  };
  let stopRun = () => undefined as void;
  /** Makes room for the push on a phone, or gives the room back. */
  const makeRoom = (on: boolean) => {
    st.demoOn = on;
    root.toggleAttribute("data-demo", on);
    wake();
  };
  const push = (field: DOMRect) => {
    stopRun();
    // The ink of an earlier push goes with the old slip, and does not fade from the new one.
    slip?.setAttribute("data-fresh", "");
    requestAnimationFrame(() => requestAnimationFrame(() => slip?.removeAttribute("data-fresh")));
    const phone = at.form === "phone";
    if (phone) {
      makeRoom(true);
      st.pushY = scrollY;
    }
    // Where the form is further down than the stone, the page goes back up to show it.
    if (at.form !== "wide" && scrollY > 4) scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" });
    st.sent = true;
    st.pulse = -1;
    st.from = [field.left, field.bottom];
    // Reduced motion: the slip is simply there, at the end of the line.
    if (reduced) {
      st.open = 1;
      st.demo = Number(phone);
      paint();
      return;
    }
    st.take = 1;
    st.run = 0;
    st.open = 0;
    stopRun = play(
      RUN,
      (t) => t,
      (t) => {
        st.run = t;
        paint();
      },
      () => {
        // A breath to read the last stamp, then the message opens out of the slip.
        stopRun = play(1350, (t) => inOut(span(t, 0.3, 1)), (t) => {
          st.open = t;
          paint();
        }, () => {
          if (!phone) return;
          // Long enough to read it. Then it folds back, and the hero's text returns.
          stopRun = play(3900, (t) => 1 - inOut(span(t, 0.86, 1)), (t) => {
            if (t === st.open) return;
            st.open = t;
            paint();
          }, () => makeRoom(false));
        });
      },
    );
    wake();
  };

  const go = (min: number, how: ScrollBehavior = "instant") => scrollTo({ top: placeOf(min), behavior: how });
  const letGo =
    dialEl && arc
      ? makeDial(dialEl, arc, {
          min: PUSHED,
          max: NINE,
          now: () => spline(tauAt(st.y), TIME)[0],
          heading: () => spline(tauAt(scrollY), TIME)[0],
          set: go,
          glide: (min) => {
            follow.hold(false);
            go(min);
          },
          hold: (on) => {
            st.held = on;
            follow.hold(on);
          },
          live: () => dialEl.hasAttribute("data-live"),
          reveal: () => {
            follow.hold(true);
            go(PUSHED);
            requestAnimationFrame(() => requestAnimationFrame(() => follow.hold(false)));
          },
          perMinute: () => st.arcW / (NINE - PUSHED),
          give: (px) => (dialEl.style.transform = px ? `translate3d(${px.toFixed(1)}px, 0, 0)` : ""),
          reduced,
        })
      : () => undefined;

  let stopSkip = () => undefined as void;
  const skip = () => {
    const morning = stops[0];
    if (!film || !morning) return;
    const land = () => root.querySelector<HTMLElement>("#morning-h")?.focus({ preventScroll: true });
    // With the night already running there is little left to play.
    if (reduced || st.raw > NIGHT[0]) {
      scrollTo({ top: docTop(morning), behavior: reduced ? "instant" : "smooth" });
      land();
      return;
    }
    stopSkip();
    const done = () => {
      stopLeave();
      stopNight();
      for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) removeEventListener(t, stopSkip);
      st.away = st.leaving = 0;
      st.bridge = 1;
      st.held = false;
      follow.hold(false);
      root.removeAttribute("data-away");
      stopSkip = () => undefined;
    };
    let stopNight = () => undefined as void;
    // Whatever the visitor does next takes over from here.
    stopSkip = done;
    root.setAttribute("data-away", "");
    const stopLeave = play(
      340,
      (t) => t,
      (t) => {
        st.away = st.leaving = t;
        paint();
      },
      () => {
        st.leaving = 0;
        for (const t of ["wheel", "touchstart", "keydown", "pointerdown"]) addEventListener(t, stopSkip, { passive: true });
        st.pose = st.cam;
        st.bridge = 0;
        st.drift += (st.tau - NIGHT[0]) * 6;
        st.held = true;
        follow.hold(true);
        const y0 = placeOf(PUSHED);
        const y1 = at.over;
        const y2 = docTop(morning);
        scrollTo({ top: y0, behavior: "instant" });
        const sine = (t: number) => 0.5 - Math.cos(Math.PI * t) / 2;
        stopNight = play(
          6300,
          (t) => t * 6300,
          (ms) => {
            st.bridge = smooth(span(ms, 0, 1500));
            const y = ms < 4950 ? lerp(y0, y1, sine(span(ms, 500, 4850))) : lerp(y1, y2, inOut(span(ms, 5100, 6300)));
            scrollTo({ top: y, behavior: "instant" });
          },
          () => {
            done();
            land();
          },
        );
      },
    );
    wake();
  };

  const onMove = (e: globalThis.PointerEvent) => {
    // A hand on the clock turns the hour, not the camera.
    if (e.pointerType !== "mouse" || st.held) return;
    st.tx = (e.clientX / innerWidth) * 2 - 1;
    st.ty = (e.clientY / innerHeight) * 2 - 1;
    st.px = e.clientX;
    st.py = e.clientY;
    wake();
  };
  const onLeave = () => {
    st.tx = st.ty = 0;
    st.px = st.py = -1;
    wake();
  };
  if (!reduced) {
    addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    if (scrollY < 40) st.take = 0;
    wake();
  }

  const ro = new ResizeObserver(() => {
    remeasure();
    paint();
  });
  ro.observe(cv);
  // Places down the page move when a font arrives or a card changes height.
  ro.observe(root);
  const stop = () => {
    gone = true;
    follow.stop();
    letGo();
    intro();
    stopRun();
    stopSkip();
    cancelAnimationFrame(raf);
    removeEventListener("pointermove", onMove);
    document.documentElement.removeEventListener("pointerleave", onLeave);
    ro.disconnect();
    scene.destroy();
  };
  // Whoever has scrolled on meanwhile is not taken back up to see it.
  if (pushed && scrollY < at.film / 2) push(pushed);
  return { push, skip, stop };
}
