/**
 * The film on the real page, without a graphics card. The page is given a layout
 * by hand: a phone, 360 wide, whose screen is 700 high with the address bar shown.
 */

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomePage } from "../HomePage";
import { startFilm, type Film } from "./film";
import { FILM_SCREENS, FIRST } from "./timeline";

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
const clock = () => root.querySelector(".dial")!.getAttribute("aria-valuetext");
const captions = () => [...root.querySelectorAll<HTMLElement>(".cap")].map((c) => Number(c.style.opacity) > 0.5);

describe("film", () => {
  it.each([1.5, 3.9, 4.6, 5.2])("does not move when the phone's address bar comes or goes (%s screens in)", (screens) => {
    scrollTo(FILM_TOP + screens * SCREEN);
    const before = [clock(), captions()];
    vi.stubGlobal("innerHeight", SCREEN + 60);
    window.dispatchEvent(new Event("resize"));
    resized();
    vi.advanceTimersByTime(3000);
    expect([clock(), captions()]).toEqual(before);
  });

  it("runs from the push to nine", () => {
    scrollTo(FILM_TOP + 2 * SCREEN);
    expect(clock()).toMatch(/^02:14/);
    scrollTo(FILM_TOP + 4.6 * SCREEN);
    expect(clock()).toMatch(/^06:/);
    scrollTo(FILM_TOP + FILM_SCREENS * SCREEN);
    expect(clock()).toMatch(/^09:00/);
  });

  it("offers to skip the night while the captions are read", () => {
    const offered = () => root.querySelector(".film-skip")!.hasAttribute("data-on");
    expect(offered()).toBe(false);
    for (const [screens, on] of [[0.5, true], [2, true], [4.6, false]] as const) {
      scrollTo(FILM_TOP + screens * SCREEN);
      expect(offered()).toBe(on);
    }
  });

  it("goes straight to the morning when the night is already running", () => {
    scrollTo(FILM_TOP + 4.6 * SCREEN);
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
    scrollTo(FILM_TOP + 1.5 * SCREEN);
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
    scrollTo(FILM_TOP + 1.5 * SCREEN);
    expect(shown()).toBe(0);
    scrollTo(FILM_TOP + 3.8 * SCREEN);
    expect(shown()).toBe(1);
    scrollTo(FILM_TOP + 5.3 * SCREEN);
    expect(shown()).toBe(2);
    scrollTo(AFTER + 1500);
    expect(shown()).toBe(-1);
    scrollTo(AFTER + 5700);
    expect(shown()).toBe(3);
  });
});
