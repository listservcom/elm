// @vitest-environment node
// Every palette block, light and dark, must set every colour: a palette never leans on another,
// so a colour added to one block and not the others would show the wrong colour in some looks.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/styles/tokens.css", import.meta.url), "utf8");

function blocks(): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  for (const match of css.matchAll(/(:root[^{]*)\{([^}]*)\}/g)) {
    const selector = match[1]!.trim();
    const names = new Set([...match[2]!.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]!));
    if (selector.includes("data-palette") || selector.includes("data-theme")) found.set(selector, names);
  }
  return found;
}

describe("tokens", () => {
  const palettes = blocks();

  it("has three palettes, each in light and dark", () => {
    const named = [...palettes.keys()].filter((s) => s.includes("data-palette"));
    expect(named).toHaveLength(6);
  });

  it("sets the same colours in every palette block", () => {
    const [first, ...rest] = [...palettes.entries()];
    for (const [selector, names] of rest) {
      expect([...names].sort(), selector).toEqual([...first![1]].sort());
    }
  });

  it("uses no pure white or pure black", () => {
    expect(css).not.toMatch(/#fff\b|#ffffff\b|#000\b|#000000\b/i);
  });
});
