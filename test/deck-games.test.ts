import { describe, it, expect } from "vitest";
import {
  createInitialState,
  legalMoves,
  applyCommand,
  replay,
  view,
  assertDefinition,
  assertSupported,
} from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import dkDef from "../fixtures/deck-mini/definition.json";
import dkReplay from "../fixtures/deck-mini/replay.json";

const dk = assertDefinition(dkDef) as GameDefinition;

describe("deck-mini — deck/hand/discard zones + draw/play + hidden info", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(dk)).not.toThrow();
  });

  it("deals per-player deck zones and an empty hand", () => {
    const s0 = createInitialState(dk);
    expect(s0.deckZone).toEqual({ A: ["gold", "estate"], B: ["gold", "estate"] });
    expect(s0.hand).toEqual({ A: [], B: [] });
    // With an empty hand, only draw is available (nothing to play yet).
    expect(legalMoves(dk, s0)).toEqual([{ rule: "draw" }]);
  });

  it("matches the Golden Replay (draw to hand, play to discard, score)", () => {
    expect(replay(dk, dkReplay.commands as Command[])).toEqual(dkReplay.snapshots);
  });

  it("reshuffles the discard into the deck (seeded) when drawing from an empty deck", () => {
    const base = createInitialState(dk);
    const state: GameState = {
      ...base,
      deckZone: { A: [], B: ["gold"] },
      discard: { A: ["gold", "estate"], B: [] },
      hand: { A: [], B: [] },
    };
    const drawn = applyCommand(dk, state, { type: "draw" });
    expect(drawn.hand!.A).toHaveLength(1); // one card drawn
    expect(drawn.discard!.A).toEqual([]); // discard emptied into deck
    expect(drawn.deckZone!.A).toHaveLength(1); // two reshuffled minus one drawn
    expect(drawn.rng).not.toBe(1); // PRNG advanced by the shuffle
  });

  it("view() hides opponents' hands and all deck order (axis G)", () => {
    const mid = replay(dk, (dkReplay.commands as Command[]).slice(0, 2)).at(-1)!;
    const asA = view(dk, mid, "A");
    expect(asA.hand!.A).toEqual(["gold"]); // own hand visible
    expect(asA.hand!.B).toEqual(["hidden"]); // opponent's hand redacted
    expect(asA.deckZone!.A).toEqual(["hidden"]); // deck order hidden even for the owner
    expect(asA.deckZone!.B).toEqual(["hidden"]);
    expect(asA.discard).toEqual(mid.discard); // discards are public
  });
});
