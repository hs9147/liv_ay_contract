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
import type { Command, GameDefinition } from "../engine/index";
import hanabiDef from "../fixtures/hanabi-mini/definition.json";
import hanabiReplay from "../fixtures/hanabi-mini/replay.json";

const hanabi = assertDefinition(hanabiDef) as GameDefinition;

describe("hanabi-mini — K.cooperative + G.inverted hand + C.deal", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(hanabi)).not.toThrow();
  });

  it("deals initialHandSize cards from each player's own deck at setup (C.deal)", () => {
    const s0 = createInitialState(hanabi);
    expect(s0.hand).toEqual({ A: ["c1", "c3"], B: ["c2", "c3"] });
    expect(s0.deckZone).toEqual({ A: [], B: [] });
    expect(s0.stackTop).toBe(0);
    expect(s0.strikes).toBe(0);
  });

  it("view() inverts hand visibility: you see your partner's hand, never your own", () => {
    const s0 = createInitialState(hanabi);
    expect(view(hanabi, s0, "A").hand).toEqual({ A: ["hidden", "hidden"], B: ["c2", "c3"] });
    expect(view(hanabi, s0, "B").hand).toEqual({ A: ["c1", "c3"], B: ["hidden", "hidden"] });
  });

  it("offers moves by hand position only — a card id never appears in a legal move", () => {
    const moves = legalMoves(hanabi, createInitialState(hanabi));
    expect(moves).toEqual([
      { rule: "playSequence", index: 0 },
      { rule: "playSequence", index: 1 },
    ]);
    expect(moves.every((m) => m.card === undefined)).toBe(true);
  });

  it("matches the Golden Replay — the group completes the stack and wins together", () => {
    expect(replay(hanabi, hanabiReplay.commands as Command[])).toEqual(hanabiReplay.snapshots);
    const final = replay(hanabi, hanabiReplay.commands as Command[]).at(-1)!;
    expect(final.winner).toBe("team"); // a team, not any individual player (K.cooperative)
  });

  it("a wrong rank is a strike and burns the card instead of advancing the stack", () => {
    const s0 = createInitialState(hanabi);
    const bad = applyCommand(hanabi, s0, { type: "playSequence", index: 1 }); // c3 while stackTop is 0
    expect(bad.stackTop).toBe(0);
    expect(bad.strikes).toBe(1);
    expect(bad.discard!.A).toEqual(["c3"]);
    expect(bad.status).toBe("playing");
  });

  it("reaching the strike limit ends the game with nobody winning (cooperative loss)", () => {
    const s0 = createInitialState(hanabi);
    const strike1 = applyCommand(hanabi, s0, { type: "playSequence", index: 1 }); // A misplays c3
    const strike2 = applyCommand(hanabi, strike1, { type: "playSequence", index: 1 }); // B misplays c3
    expect(strike2.strikes).toBe(2);
    expect(strike2.status).toBe("ended");
    expect(strike2.winner).toBeNull(); // the group loses together
  });
});
