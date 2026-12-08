import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { duration, ease, exitDuration, prefersReducedMotion, stagger, staggerDelay } from "./motion";

// Vitest runs from the web/ directory.
const css = readFileSync(join(process.cwd(), "src", "styles.css"), "utf8");

function cssVar(name: string): string | undefined {
  return new RegExp(`--${name}:\\s*([^;]+);`).exec(css)?.[1]?.trim();
}

describe("motion tokens", () => {
  it("match the CSS variables in styles.css", () => {
    for (const [name, ms] of Object.entries(duration)) {
      expect(cssVar(`duration-${name}`), name).toBe(`${ms}ms`);
    }
    expect(cssVar("ease-out")).toBe(ease.out);
    expect(cssVar("ease-in-out")).toBe(ease.inOut);
    expect(cssVar("ease-in")).toBe(ease.in);
    expect(cssVar("stagger-step")).toBe(`${stagger.step}ms`);
  });

  it("caps the stagger at six items", () => {
    expect([0, 1, 5, 6, 40].map(staggerDelay)).toEqual([0, 30, 150, 150, 150]);
    expect(staggerDelay(-1)).toBe(0);
  });

  it("runs exits at about 70 % of the enter duration", () => {
    expect(exitDuration(duration.sheet)).toBe(168);
  });

  it("reads the reduced-motion preference when asked", () => {
    const matchMedia = vi.fn().mockReturnValue({ matches: true });
    vi.stubGlobal("matchMedia", matchMedia);
    expect(prefersReducedMotion()).toBe(true);
    expect(matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
    vi.unstubAllGlobals();
  });
});
