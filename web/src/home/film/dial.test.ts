/** The clock as a handle: dragging, throwing, keys, and staying out of the way of scrolling. */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeDial, type DialOptions } from "./dial";

const MIN = 134;
const MAX = 540;

function setUp(overrides: Partial<Pick<DialOptions, "live" | "reduced">> = {}) {
  const el = document.createElement("div");
  const track = document.createElement("div");
  el.tabIndex = 0;
  el.append(track);
  document.body.append(el);
  el.setPointerCapture = vi.fn();
  let time = 300;
  const o = {
    min: MIN,
    max: MAX,
    now: () => time,
    heading: () => time,
    set: vi.fn((min: number) => void (time = min)),
    glide: vi.fn((min: number) => void (time = min)),
    hold: vi.fn(),
    live: () => true,
    reveal: vi.fn(),
    perMinute: () => 2,
    give: vi.fn(),
    reduced: false,
    ...overrides,
  };
  const stop = makeDial(el, track, o);
  const fire = (type: string, x: number, at: number, target: Element = el, more: PointerEventInit = {}) => {
    const e = new PointerEvent(type, { pointerId: 1, isPrimary: true, button: 0, clientX: x, bubbles: true, pointerType: "mouse", ...more });
    Object.defineProperty(e, "timeStamp", { value: at });
    target.dispatchEvent(e);
  };
  const key = (k: string, more: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent("keydown", { key: k, cancelable: true, ...more });
    el.dispatchEvent(e);
    return e;
  };
  return { el, track, o, stop, fire, key, time: () => time };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
});
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("dragging", () => {
  it("moves the time with the pointer and stays where it is let go", () => {
    const { el, o, fire, time } = setUp();
    fire("pointerdown", 100, 0);
    expect(el).toHaveAttribute("data-held");
    fire("pointermove", 140, 20);
    expect(time()).toBe(320);
    // Held still before letting go: nothing is thrown.
    fire("pointerup", 140, 500);
    vi.advanceTimersByTime(1000);
    expect(time()).toBe(320);
    expect(el).not.toHaveAttribute("data-held");
    expect(o.hold).toHaveBeenLastCalledWith(false);
  });

  it("stops at both ends and gives a little beyond them", () => {
    const { o, fire, time } = setUp();
    fire("pointerdown", 0, 0);
    fire("pointermove", 5000, 20);
    expect(time()).toBe(MAX);
    const [give] = o.give.mock.lastCall!;
    expect(give).toBeGreaterThan(0);
    expect(give).toBeLessThan(26);
    fire("pointermove", -5000, 40);
    expect(time()).toBe(MIN);
    fire("pointerup", -5000, 400);
    expect(o.give).toHaveBeenLastCalledWith(0);
  });

  it.each(["wheel", "pointerdown", "keydown"])("runs on after a throw, slows down, and is caught by a %s anywhere", (what) => {
    const { o, fire, time } = setUp();
    fire("pointerdown", 0, 0);
    fire("pointermove", 20, 20);
    fire("pointermove", 40, 40);
    fire("pointerup", 40, 45);
    const released = time();
    vi.advanceTimersByTime(100);
    const running = time();
    expect(running).toBeGreaterThan(released);
    document.body.dispatchEvent(new Event(what, { bubbles: true }));
    vi.advanceTimersByTime(1000);
    expect(time()).toBe(running);
    expect(o.hold).toHaveBeenLastCalledWith(false);
  });

  it("is not thrown under reduced motion", () => {
    const { fire, time } = setUp({ reduced: true });
    fire("pointerdown", 0, 0);
    fire("pointermove", 40, 20);
    fire("pointerup", 40, 25);
    const released = time();
    vi.advanceTimersByTime(1000);
    expect(time()).toBe(released);
  });

  it("goes to the hour that is pressed on the path", () => {
    const { o, track, fire } = setUp();
    fire("pointerdown", 200, 0, track);
    expect(o.glide).toHaveBeenCalledWith(MIN + 100);
  });

  it("ignores a second finger, other buttons, a still finger, and a clock out of sight", () => {
    const { o, fire } = setUp();
    fire("pointerdown", 0, 0, undefined, { button: 2 });
    fire("pointerdown", 0, 0, undefined, { isPrimary: false });
    expect(o.hold).not.toHaveBeenCalled();
    fire("pointerdown", 0, 0, undefined, { pointerType: "touch" });
    fire("pointermove", 4, 20, undefined, { pointerType: "touch" });
    expect(o.set).not.toHaveBeenCalled();
    const hidden = setUp({ live: () => false });
    hidden.fire("pointerdown", 0, 0);
    expect(hidden.o.hold).not.toHaveBeenCalled();
  });
});

describe("keys", () => {
  it.each([
    ["ArrowRight", 310],
    ["ArrowLeft", 290],
    ["PageUp", 360],
    ["PageDown", 240],
    ["Home", MIN],
    ["End", MAX],
  ])("%s goes to %i", (name, to) => {
    const { o, key } = setUp();
    expect(key(name).defaultPrevented).toBe(true);
    expect(o.glide).toHaveBeenCalledWith(to);
  });

  it("leaves other keys and browser shortcuts alone", () => {
    const { o, key } = setUp();
    expect(key("Tab").defaultPrevented).toBe(false);
    expect(key("ArrowLeft", { altKey: true }).defaultPrevented).toBe(false);
    expect(o.glide).not.toHaveBeenCalled();
  });
});

it("lets go of everything when it is stopped", () => {
  const { o, stop, fire, key } = setUp();
  stop();
  fire("pointerdown", 0, 0);
  key("End");
  expect(o.hold).not.toHaveBeenCalled();
  expect(o.glide).not.toHaveBeenCalled();
});
