import { describe, it, expect } from "vitest";
import { detectLanguage } from "./detectLanguage";

describe("detectLanguage", () => {
  it("detects TypeScript from .ts extension", () => {
    expect(detectLanguage("main.ts")).toBe("typescript");
  });

  it("detects TypeScript from .tsx extension", () => {
    expect(detectLanguage("App.tsx")).toBe("typescript");
  });

  it("detects Python from .py extension", () => {
    expect(detectLanguage("script.py")).toBe("python");
  });

  it("detects Rust from .rs extension", () => {
    expect(detectLanguage("main.rs")).toBe("rust");
  });

  it("detects JSON", () => {
    expect(detectLanguage("package.json")).toBe("json");
  });

  it("falls back to plaintext for unknown extension", () => {
    expect(detectLanguage("file.xyz")).toBe("plaintext");
  });

  it("falls back to plaintext for no extension", () => {
    expect(detectLanguage("Makefile")).toBe("plaintext");
  });

  it("is case-insensitive for extensions", () => {
    expect(detectLanguage("Script.PY")).toBe("python");
  });
});
