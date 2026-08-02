import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildManifest, findDrift, structurallyEqual, PROTOCOL_VERSION } from "../tools/conformance";
import manifest from "../fixtures/manifest.json";

describe("conformance suite (decision B3 — the drift control between two engines)", () => {
  it("replays every fixture in the repo, not only the ones a test imports", () => {
    // The per-cell tests each import their own fixture; nothing swept the whole
    // directory, so a fixture could rot unnoticed. This is that sweep.
    expect(findDrift()).toEqual([]);
  });

  it("keeps the checked-in manifest current", () => {
    // Regenerate with: npm run conformance -- --write
    expect(buildManifest()).toEqual(manifest);
  });

  it("indexes the whole corpus with its terminal outcomes", () => {
    const withReplay = manifest.fixtures.filter((f) => f.replay);
    expect(manifest.fixtures).toHaveLength(46);
    expect(withReplay).toHaveLength(45);
    expect(manifest.protocolVersion).toBe(PROTOCOL_VERSION);
    // Every replay's declared command count matches the file it points at.
    for (const f of withReplay) {
      const file = JSON.parse(readFileSync(join(import.meta.dirname, "..", "fixtures", f.replay!), "utf8"));
      expect(file.commands).toHaveLength(f.commands!);
    }
  });
});

describe("the protocol's comparison rule", () => {
  it("ignores object key order — no port can reproduce JS insertion order", () => {
    expect(structurallyEqual({ a: 1, rng: 2 }, { rng: 2, a: 1 })).toBe(true);
  });

  it("holds array order strictly — a hand's order is a rule, not a detail", () => {
    expect(structurallyEqual([1, 2], [2, 1])).toBe(false);
  });

  it("treats a key holding undefined as a difference", () => {
    // This is what caught the engine clearing proposedTeam by assigning undefined:
    // the key survived in memory and vanished in JSON, so the state stopped
    // matching its own serialization. JSON.stringify comparison could not see it.
    expect(structurallyEqual({ a: 1, b: undefined }, { a: 1 })).toBe(false);
  });
});
