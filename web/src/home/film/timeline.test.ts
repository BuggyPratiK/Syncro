/** The hours of the page: they run one way, meet the markup, and the sky follows them. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NINE, PUSHED } from "../times";
import { LENGTH, along } from "./mark";
import { spline, type Key } from "./math";
import { moonHeight, shown, skyAt, sunHeight, wantsInk } from "./sky";
import { CAM, CLOSE_SCREENS, FILM, FILM_SCREENS, LIGHT, NIGHT, PACE, TALL, TIME } from "./timeline";

const steps = (from: number, to: number, n = 400) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
const rises = (values: number[]) => values.every((v, i) => i === 0 || v >= values[i - 1] - 1e-9);

describe("timeline", () => {
  it.each<[string, Key[]]>([
    ["the film's pace", PACE],
    ["the clock", TIME],
    ["the camera's turn", CAM],
    ["the camera's turn on phones", TALL],
  ])("%s only ever runs forward", (_name, keys) => {
    expect(rises(steps(keys[0][0], keys.at(-1)![0]).map((p) => spline(p, keys)[0]))).toBe(true);
  });

  it("starts the night at the push and ends it at nine", () => {
    expect(spline(NIGHT[0], TIME)[0]).toBe(PUSHED);
    expect(spline(NIGHT[1], TIME)[0]).toBe(NINE);
  });

  it("has carried the light across by the time the message is out", () => {
    expect(spline(5.3, LIGHT)[0]).toBeCloseTo(LENGTH);
    expect(along(LENGTH)).toEqual(along(LENGTH + 5));
  });

  it("is as long as the stylesheet makes the film", () => {
    const css = readFileSync(join(process.cwd(), "src/home/home.css"), "utf8");
    expect(PACE.at(-1)).toEqual([FILM_SCREENS, 1 + FILM]);
    expect(css).toMatch(new RegExp(`\\.home \\.film \\{[^}]*height: ${Math.round((FILM_SCREENS + 1) * 100)}svh`));
  });

  it("leaves room in the stylesheet for the end of the close", () => {
    const css = readFileSync(join(process.cwd(), "src/home/home.css"), "utf8");
    expect(css).toMatch(new RegExp(`\\.home \\.close \\{[^}]*height: ${Math.round((CLOSE_SCREENS + 1.2) * 100)}svh`));
  });

  it("lets the hours of the night pass at an even speed", () => {
    const minute = (screen: number) => spline(spline(screen, PACE)[0], TIME)[0];
    const from = steps(4, 6, 400).find((s) => minute(s) > PUSHED)!;
    // Minutes per twentieth of a screen, leaving out the start and the rest at nine.
    const speeds = steps(from + 0.1, 7.25, 40).map((s) => minute(s + 0.05) - minute(s));
    expect(Math.max(...speeds) / Math.min(...speeds)).toBeLessThan(3);
  });
});

describe("sky", () => {
  it("has the sun rise and set, and the moon gone before first light", () => {
    expect(sunHeight(6 * 60)).toBeLessThan(0);
    expect(sunHeight(6 * 60 + 20)).toBeGreaterThan(0);
    expect(sunHeight(19 * 60)).toBeLessThan(0);
    expect(moonHeight(PUSHED)).toBeGreaterThan(0);
    expect(moonHeight(5 * 60)).toBeLessThan(0);
  });

  it("puts light type on the night and dark type on the day", () => {
    expect(wantsInk(shown(skyAt(PUSHED).mid))).toBe(false);
    expect(wantsInk(shown(skyAt(NINE).mid))).toBe(true);
  });

  it("never jumps from one minute to the next", () => {
    const light = steps(PUSHED, 22 * 60, 22 * 60 - PUSHED).map((m) => shown(skyAt(m).hor));
    expect(Math.max(...light.slice(1).map((v, i) => Math.abs(v - light[i])))).toBeLessThan(0.02);
  });
});
