import { clip, firstTextLine, shortSha, truncateMessage, branchFromRef, formatDiff } from "../../src/utils/format";

describe("shortSha", () => {
  it("returns first 7 characters", () => {
    expect(shortSha("a81f23c9b42e1f6c3d82")).toBe("a81f23c");
  });
});

describe("clip", () => {
  it("keeps text that fits and marks text that was cut", () => {
    expect(clip("abcdef", 6)).toBe("abcdef");
    expect(clip("abcdefg", 6)).toBe("abc...");
  });
  it("never leaves half an emoji behind", () => {
    expect(clip("ab\u{1F680}cdef", 6)).toBe("ab...");
  });
  it("respects very small limits", () => {
    expect(clip("abcdef", 2)).toBe("..");
  });
});

describe("firstTextLine", () => {
  it("keeps text next to a comment and lines in any script", () => {
    expect(firstTextLine("Fixes <!-- note --> login")).toBe("Fixes  login");
    expect(firstTextLine("\n修正\nmore")).toBe("修正");
  });

  it("uses a heading only when there is no other text", () => {
    expect(firstTextLine("# Fix login\n## Testing")).toBe("# Fix login");
    expect(firstTextLine("#42 is fixed\nmore")).toBe("#42 is fixed");
  });

  it("stays fast on a very long description made to be slow", () => {
    const started = Date.now();
    expect(firstTextLine("<!--".repeat(16_000))).toBeUndefined();
    expect(firstTextLine("<!---->".repeat(9_000))).toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe("truncateMessage", () => {
  it("returns short messages unchanged", () => {
    expect(truncateMessage("Fix bug")).toBe("Fix bug");
  });
  it("truncates long messages", () => {
    const long = "A".repeat(100);
    const result = truncateMessage(long, 72);
    expect(result.length).toBe(72);
    expect(result.endsWith("...")).toBe(true);
  });
  it("uses only the first line of multi-line messages", () => {
    expect(truncateMessage("First line\nSecond line")).toBe("First line");
  });
});

describe("branchFromRef", () => {
  it("strips refs/heads/ prefix", () => {
    expect(branchFromRef("refs/heads/main")).toBe("main");
  });
  it("strips refs/tags/ prefix", () => {
    expect(branchFromRef("refs/tags/v1.0.0")).toBe("v1.0.0");
  });
  it("returns feature branch names correctly", () => {
    expect(branchFromRef("refs/heads/feature/my-feature")).toBe("feature/my-feature");
  });
});

describe("formatDiff", () => {
  it("formats addition and deletion counts", () => {
    expect(formatDiff(142, 37)).toBe("+142 / -37");
  });
});
