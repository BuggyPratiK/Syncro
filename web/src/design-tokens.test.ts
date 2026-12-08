// @vitest-environment node
/**
 * Guards the design system's limits in component code. Tailwind's default
 * palette, shadows, blur and large radii are cleared in styles.css, but
 * arbitrary values (bg-[#123456], shadow-[...]) would still compile, so they
 * are caught here.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Vitest runs from the web/ directory.
const SRC = join(process.cwd(), "src");

function* sourceFiles(dir: string): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(path);
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) yield path;
  }
}

const RULES = [
  { name: "hex colour (use a token)", pattern: /#[0-9a-fA-F]{3,8}\b(?![-\w])/ },
  { name: "shadow utility", pattern: /\b(?:inset-|drop-|text-)?shadow-/ },
  { name: "blur utility", pattern: /\b(?:backdrop-blur|blur-\[)/ },
  { name: "gradient utility", pattern: /\bbg-(?:linear|radial|conic|gradient)-/ },
  { name: "radius above 3px", pattern: /\brounded(?:-[trblse]{1,2})?-(?:md|lg|xl|2xl|3xl|4xl|full|\[)/ },
];

describe("design tokens in component code", () => {
  it("uses no hard-coded colours, shadows, blur, gradients or large radii", () => {
    const findings: string[] = [];
    for (const file of sourceFiles(SRC)) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        for (const { name, pattern } of RULES) {
          if (pattern.test(line)) findings.push(`${relative(SRC, file)}:${i + 1} ${name}`);
        }
      });
    }
    expect(findings).toEqual([]);
  });
});
