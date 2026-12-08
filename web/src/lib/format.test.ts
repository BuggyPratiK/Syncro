import { describe, expect, it } from "vitest";
import { formatRelative, formatUtc } from "./format";

const now = Date.parse("2026-12-06T19:40:00.000Z");

describe("formatRelative", () => {
  it.each([
    ["2026-12-06T19:39:30.000Z", "just now"],
    ["2026-12-06T19:41:00.000Z", "just now"],
    ["2026-12-06T19:28:00.000Z", "12 min ago"],
    ["2026-12-06T14:10:00.000Z", "5 h ago"],
  ])("%s reads %s", (iso, expected) => {
    expect(formatRelative(iso, now)).toBe(expected);
  });

  it("switches to a date once the item is a day old", () => {
    expect(formatRelative("2026-12-04T10:00:00.000Z", now)).not.toMatch(/ago/);
  });

  it("shows only the date for older items, so the row never wraps", () => {
    const shown = formatRelative("2026-12-04T10:00:00.000Z", now);
    expect(shown).not.toMatch(/\d{1,2}:\d{2}/);
    expect(shown).not.toMatch(/2026/);
  });

  it("adds the year for items from an earlier year", () => {
    expect(formatRelative("2025-11-04T10:00:00.000Z", now)).toMatch(/2025/);
  });
});

describe("formatUtc", () => {
  it("gives the full time in UTC", () => {
    expect(formatUtc("2026-12-06T19:33:12.000Z")).toBe("6 Dec 2026, 19:33:12 UTC");
  });
});
