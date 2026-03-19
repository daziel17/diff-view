import { describe, it, expect } from "vitest";
import { computeDiffStats } from "./computeDiffStats";

describe("computeDiffStats", () => {
  it("returns zero stats for identical content", () => {
    const stats = computeDiffStats("hello\nworld", "hello\nworld");
    expect(stats).toEqual({ added: 0, removed: 0 });
  });

  it("counts added lines", () => {
    const stats = computeDiffStats("line1\n", "line1\nline2\n");
    expect(stats.added).toBe(1);
    expect(stats.removed).toBe(0);
  });

  it("counts removed lines", () => {
    const stats = computeDiffStats("line1\nline2\n", "line1\n");
    expect(stats.added).toBe(0);
    expect(stats.removed).toBe(1);
  });

  it("counts both added and removed lines", () => {
    const stats = computeDiffStats("a\nb\n", "a\nc\nd\n");
    expect(stats.removed).toBe(1);
    expect(stats.added).toBe(2);
  });

  it("handles empty strings", () => {
    const stats = computeDiffStats("", "");
    expect(stats).toEqual({ added: 0, removed: 0 });
  });
});
