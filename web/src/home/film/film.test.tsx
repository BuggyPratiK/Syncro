/**
 * The film on the real page, without a graphics card. The page is given a layout
 * by hand: a phone, 360 wide, whose screen is 700 high with the address bar shown.
 */

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomePage } from "../HomePage";
import { startFilm, type Film } from "./film";
import { spline } from "./math";
import { Scene } from "./scene";
import { FILM_SCREENS, FIRST, PACE } from "./timeline";

const SCREEN = 700;
const FILM_TOP = SCREEN;
const FILM_HEIGHT = (FILM_SCREENS + 1) * SCREEN;
const AFTER = FILM_TOP + FILM_HEIGHT;
/** Class to top and height, down the page. */
const LAYOUT: Record<string, [number, number]> = {
  film: [FILM_TOP, FILM_HEIGHT],
  "film-in": [0, SCREEN],
  morning: [AFTER, 1400],
  once: [AFTER + 1400, 1800],
  promise: [AFTER + 3200, 1900],
  notes: [AFTER + 4700, 250],
  close: [AFTER + 5100, 1120],
};
const { project } = Scene.prototype;
const size = (el: Element) => LAYOUT[el.classList[0]] ?? [0, 0];

/** Only the scene gets the card: the word is drawn on a 2D canvas, which jsdom does not have. */
const graphicsCard = (gl: unknown) => ((kind: string) => (kind === "webgl2" ? gl : null)) as never;

let film: Film;
/** Tells the film that something on the page has changed size, as the browser would. */
let resized: () => void;
let root: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
  const watchers: ((entries: unknown[]) => void)[] = [];
  resized = () => watchers.forEach((w) => w([]));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(changed: (entries: unknown[]) => void) {
        watchers.push(changed);
      }
      observe() {}
      disconnect() {}
    },
  );
  Object.defineProperty(document, "fonts", { configurable: true, value: { ready: Promise.resolve(), load: async () => [] } });
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  Element.prototype.animate = vi.fn() as never;
  window.scrollTo = vi.fn() as never;
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(function (this: HTMLElement) {
    return size(this)[0];
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return size(this)[1];
  });
  vi.spyOn(HTMLElement.prototype, "offsetParent", "get").mockReturnValue(null);
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(360);
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(760);
  vi.stubGlobal("innerWidth", 360);
  vi.stubGlobal("innerHeight", SCREEN);
  vi.stubGlobal("scrollY", 0);
  root = render(<HomePage />).container.firstElementChild as HTMLElement;
  film = startFilm(root, null);
});
afterEach(() => {
  film.stop();
  vi.useRealTimers();
});

function scrollTo(y: number) {
  vi.stubGlobal("scrollY", y);
  window.dispatchEvent(new Event("scroll"));
  vi.advanceTimersByTime(3000);
}
/** Scrolls to a point of the film's timeline, wherever the pace puts it on the page. */
function scrollToTau(tau: number) {
  let screens = 0;
  while (screens < FILM_SCREENS && spline(screens, PACE)[0] < tau) screens += 0.01;
  scrollTo(FILM_TOP + screens * SCREEN);
}
const clock = () => root.querySelector(".dial")!.getAttribute("aria-valuetext");
const captions = () => [...root.querySelectorAll<HTMLElement>(".cap")].map((c) => Number(c.style.opacity) > 0.5);

describe("film", () => {
  it.each([3.7, 7.1, 8, 8.75])("does not move when the phone's address bar comes or goes (at %s)", (tau) => {
    scrollToTau(tau);
    const before = [clock(), captions()];
    vi.stubGlobal("innerHeight", SCREEN + 60);
    window.dispatchEvent(new Event("resize"));
    resized();
    vi.advanceTimersByTime(3000);
    expect([clock(), captions()]).toEqual(before);
  });

  it("runs from the push to nine", () => {
    scrollToTau(4.5);
    expect(clock()).toMatch(/^02:14/);
    scrollToTau(8);
    expect(clock()).toMatch(/^06:/);
    scrollTo(FILM_TOP + FILM_SCREENS * SCREEN);
    expect(clock()).toMatch(/^09:00/);
  });

  it("offers to skip the night while the captions are read", () => {
    const offered = () => root.querySelector(".film-skip")!.hasAttribute("data-on");
    expect(offered()).toBe(false);
    for (const [tau, on] of [[2, true], [4.5, true], [8, false]] as const) {
      scrollToTau(tau);
      expect(offered()).toBe(on);
    }
  });

  it("goes straight to the morning when the night is already running", () => {
    scrollToTau(8);
    film.skip();
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: AFTER, behavior: "smooth" });
    expect(document.activeElement?.id).toBe("morning-h");
  });

  it("keeps the strip behind the menu for as long as text can pass under it", () => {
    const bar = () => root.querySelector(".hdr")!.hasAttribute("data-bar");
    const notesEnd = AFTER + 4950;
    scrollTo(notesEnd - 30);
    expect(bar()).toBe(true);
    scrollTo(notesEnd + 10);
    expect(bar()).toBe(false);
  });

  it("shows the visitor's push without the ink of an earlier one, and makes room for it on a phone", () => {
    const slip = root.querySelector(".slip")!;
    film.push(new DOMRect(24, 560, 312, 50));
    expect(slip).toHaveAttribute("data-fresh");
    expect(root).toHaveAttribute("data-demo");
    vi.advanceTimersByTime(100);
    expect(slip).not.toHaveAttribute("data-fresh");
    expect(slip.querySelectorAll("li[data-on]")).toHaveLength(0);
    vi.advanceTimersByTime(5000);
    expect(slip.querySelectorAll("li[data-on]")).toHaveLength(4);
    vi.advanceTimersByTime(1500);
    expect(slip).toHaveAttribute("data-open");
    // Read, then folded back in view and not all at once.
    const flap = () => Number(slip.querySelector<HTMLElement>(".leaf-flap")!.style.transform.match(/-?[\d.]+/)![0]);
    const angles = new Set<number>();
    for (let i = 0; i < 100; i++) {
      vi.advanceTimersByTime(50);
      angles.add(flap());
    }
    expect(angles.size).toBeGreaterThan(5);
    expect(root).not.toHaveAttribute("data-demo");
    expect(slip).not.toHaveAttribute("data-open");
  });

  it.each([
    ["a wide window", 1280, 720],
    ["a phone", 360, SCREEN],
  ])("keeps a push on the light in %s, and its slip on the pole, also while the page scrolls down and back up", (_name, width, height) => {
    film.stop();
    vi.stubGlobal("innerWidth", width);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width);
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(height);
    // The headline ends lower than the far end of the mark, so a slip kept under it would leave the light.
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
      return this.tagName === "H1" ? 420 : this.className === "slip-in" ? 133 : size(this)[1];
    });
    // The light is the only point the film asks for without naming a camera.
    let light = [NaN, NaN];
    vi.spyOn(Scene.prototype, "project").mockImplementation(function (this: Scene, point, cam) {
      const spot = project.call(this, point, cam);
      if (!cam) light = spot;
      return spot;
    });
    // jsdom throws away a transform with a calc() in it, so it is caught as it is set.
    let card = "";
    Object.defineProperty(root.querySelector<HTMLElement>(".slip-in")!.style, "transform", { set: (v: string) => (card = v) });
    film = startFilm(root, null);
    const style = (part: string) => root.querySelector<HTMLElement>(part)!.style.transform;
    const check = () => {
      const [x, y] = style(".slip").match(/-?[\d.]+(?=px)/g)!.map(Number);
      expect(Math.hypot(x - light[0], y - light[1])).toBeLessThan(0.2);
      const above = Number(card.match(/- (-?[\d.]+)px/)![1]);
      const pole = Number(style(".slip-pole").match(/scaleY\(([\d.]+)/)![1]) * 64;
      expect(Math.abs(pole - Math.max(0, above))).toBeLessThan(0.2);
    };
    film.push(new DOMRect(24, 560, 312, 50));
    // It has taken off from the form and landed on the light.
    vi.advanceTimersByTime(800);
    for (let t = 0; t < 5400; t += 100) {
      vi.advanceTimersByTime(100);
      check();
    }
    expect(root.querySelector(".slip")).toHaveAttribute("data-open");
    for (const part of [0.08, 0.16, 0.24, 0.4, 0.24, 0.16, 0.08, 0]) {
      vi.stubGlobal("scrollY", part * SCREEN);
      window.dispatchEvent(new Event("scroll"));
      for (let i = 0; i < 6; i++) {
        vi.advanceTimersByTime(50);
        check();
      }
    }
    // The stamps come and go as ink only: a blow to the slip looks like a flutter.
    expect(root.querySelectorAll(".slip li[data-on]")).toHaveLength(4);
    expect(vi.mocked(Element.prototype.animate).mock.contexts).not.toContain(root.querySelector(".slip-in"));
  });

  it.each([
    ["shows a push made before it was loaded", 0, true],
    ["does not take a visitor who has scrolled on back up to such a push", FILM_TOP + SCREEN, false],
  ])("%s", (_name, y, shown) => {
    film.stop();
    vi.stubGlobal("scrollY", y);
    film = startFilm(root, new DOMRect(24, 560, 312, 50));
    expect(root.hasAttribute("data-demo")).toBe(shown);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("falls back to the pictures when the graphics card refuses the scene at once", () => {
    film.stop();
    root.removeAttribute("data-still");
    const known: Record<string, unknown> = {
      getExtension: (name: string) => (name.startsWith("EXT_color") ? {} : null),
      getParameter: () => "A graphics card",
      getProgramParameter: () => false,
      getAttachedShaders: () => [],
    };
    const gl = new Proxy(known, { get: (t, k: string) => t[k] ?? (/^[A-Z0-9_]+$/.test(k) ? 0 : () => ({})) });
    vi.spyOn(console, "error").mockImplementation(() => {});
    HTMLCanvasElement.prototype.getContext = graphicsCard(gl);
    film = startFilm(root, null);
    expect(root).toHaveAttribute("data-still");
    scrollToTau(3.7);
    expect(root.querySelector(".stills > div")).toHaveAttribute("data-on");
  });

  it("takes over from its picture without a jump, and only then starts the opening", async () => {
    film.stop();
    root.removeAttribute("data-still");
    const sent: Record<string, number[]> = {};
    const known: Record<string, unknown> = {
      getExtension: (name: string) => (name.startsWith("EXT_color") ? {} : null),
      getParameter: () => "A graphics card",
      getProgramParameter: () => true,
      getAttachedShaders: () => [],
      getUniformLocation: (_: unknown, name: string) => name,
      uniform1f: (name: string, ...v: number[]) => (sent[name] = v),
      uniform2f: (name: string, ...v: number[]) => (sent[name] = v),
    };
    const gl = new Proxy(known, { get: (t, k: string) => t[k] ?? (/^[A-Z0-9_]+$/.test(k) ? 0 : () => ({})) });
    HTMLCanvasElement.prototype.getContext = graphicsCard(gl);
    film = startFilm(root, null);
    // Someone who moves the pointer meanwhile sees the same first frame.
    window.dispatchEvent(new MouseEvent("pointermove", { clientX: 300, clientY: 90 }));
    for (let i = 0; i < 400 && !root.hasAttribute("data-begun"); i++) await vi.advanceTimersByTimeAsync(5);
    expect(root).toHaveAttribute("data-ready", "now");
    const { sx, sy } = FIRST.phone;
    expect(sent.uShift).toEqual([expect.closeTo(sx), expect.closeTo(sy)]);
    expect(sent.uProg).toEqual([0]);
    expect(sent.uTime).toEqual([0]);
    await vi.advanceTimersByTimeAsync(200);
    expect(sent.uShift).toEqual([expect.closeTo(sx), expect.closeTo(sy)]);
    await vi.advanceTimersByTimeAsync(5000);
    expect(sent.uShift[1]).not.toBeCloseTo(sy);
    expect(sent.uProg[0]).toBeGreaterThan(1);
    // When the graphics card is taken away later, the picture of the beginning does not come back.
    root.querySelector("canvas")!.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    expect(root).toHaveAttribute("data-still");
    expect(root).toHaveAttribute("data-begun");
  });

  it("shows the message beside the text, under the menu, on a phone held sideways", () => {
    film.stop();
    LAYOUT["film-in"] = [0, 300];
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("max-height") }));
    vi.stubGlobal("innerWidth", 800);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(300);
    vi.stubGlobal("scrollY", 200);
    film = startFilm(root, null);
    LAYOUT["film-in"] = [0, SCREEN];
    film.push(new DOMRect(24, 200, 352, 50));
    // The form is further down than the stone, and nothing has to make room.
    expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    expect(root).not.toHaveAttribute("data-demo");
    vi.advanceTimersByTime(7000);
    const [x, y] = root.querySelector<HTMLElement>(".slip")!.style.transform.match(/-?[\d.]+(?=px)/g)!.map(Number);
    expect(x).toBeGreaterThanOrEqual(400);
    expect(y).toBeGreaterThanOrEqual(60);
  });

  it("stands in with a picture for each part of the night", () => {
    const shown = () => [...root.querySelectorAll(".stills > div")].findIndex((d) => d.hasAttribute("data-on"));
    expect(root).toHaveAttribute("data-still");
    expect(shown()).toBe(-1);
    scrollToTau(3.7);
    expect(shown()).toBe(0);
    scrollToTau(7);
    expect(shown()).toBe(1);
    scrollToTau(8.85);
    expect(shown()).toBe(2);
    scrollTo(AFTER + 1500);
    expect(shown()).toBe(-1);
    scrollTo(AFTER + 5700);
    expect(shown()).toBe(3);
  });
});
