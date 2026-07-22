import { describe, it, expect } from "vitest";
import { createInitialState, replay, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import ssDef from "../fixtures/splendor-shuffled/definition.json";
import ssReplay from "../fixtures/splendor-shuffled/replay.json";

const ss = assertDefinition(ssDef) as GameDefinition;

describe("splendor-shuffled — axis H (seeded shuffle)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(ss)).not.toThrow();
  });

  it("shuffles the deck at setup so the market is not the definition order", () => {
    const s0 = createInitialState(ss);
    expect(s0.deck).toEqual(["c2", "c1", "c4", "c3"]); // shuffled from [c1,c2,c3,c4]
    expect(s0.market).toEqual(["c2", "c1"]);
    expect(s0.market).not.toEqual(ss.market!.deck.slice(0, ss.market!.size));
    expect(s0.deckPos).toBe(2);
  });

  it("matches the Golden Replay (refill draws from the shuffled order)", () => {
    expect(replay(ss, ssReplay.commands as Command[])).toEqual(ssReplay.snapshots);
    // c4 (shuffled deck[2]) refills the market, not c3 (definition deck[2]).
    expect(replay(ss, ssReplay.commands as Command[]).at(-1)!.market).toEqual(["c1", "c4"]);
  });

  it("is deterministic — same seed reproduces the same shuffle", () => {
    expect(createInitialState(ss).deck).toEqual(createInitialState(ss).deck);
  });
});
