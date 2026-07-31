import { describe, it, expect } from "vitest";
import {
  replay,
  createInitialState,
  legalMoves,
  applyCommand,
  assertDefinition,
  assertSupported,
  EngineError,
} from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import wotrDef from "../fixtures/war-of-the-ring-mini/definition.json";
import wotrReplay from "../fixtures/war-of-the-ring-mini/replay.json";

const wotr = assertDefinition(wotrDef) as GameDefinition;
const goldenCommands = wotrReplay.commands as Command[];

describe("war-of-the-ring-mini — H.actionDice (the roll decides what you may do)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(wotr)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(wotr, goldenCommands)).toEqual(wotrReplay.snapshots);
  });

  it("rolls the opening pool from the seed, not from the board", () => {
    const init = createInitialState(wotr);
    expect(init.dicePool).toEqual(["muster", "travel", "travel"]);
    // Same definition, same seed, same pool — nothing else in setup can change it (B4).
    expect(createInitialState(wotr).dicePool).toEqual(init.dicePool);
  });

  it("offers a move only when its face is in the pool, and says which die it costs", () => {
    const init = createInitialState(wotr);
    expect(legalMoves(wotr, init)).toEqual([{ rule: "step", piece: "ring", to: "r1c0", die: "travel" }]);

    const afterF = applyCommand(wotr, init, goldenCommands[0]);
    expect(legalMoves(wotr, afterF)).toEqual([{ rule: "step", piece: "army", to: "r4c1", die: "muster" }]);
  });

  it("withholds the move when the pool has no die of that face", () => {
    const init = createInitialState(wotr);
    // The Fellowship's only rule requires a `travel`; a pool of pure `muster` leaves it nothing to do.
    const noTravel = { ...init, dicePool: ["muster", "muster"] };
    expect(legalMoves(wotr, noTravel)).toEqual([]);
    expect(() => applyCommand(wotr, noTravel, goldenCommands[0])).toThrow(EngineError);
  });

  it("spends exactly the die the move costs", () => {
    const init = createInitialState(wotr);
    const afterF = applyCommand(wotr, init, goldenCommands[0]);
    // One `travel` gone; the rest of the pool is untouched.
    expect(afterF.dicePool).toEqual(["muster", "travel"]);
  });

  it("re-rolls a fresh pool when play wraps back to the first seat", () => {
    const states = replay(wotr, goldenCommands);
    // Snapshot 0 ends the Fellowship's turn mid-round: two dice left, round still 0.
    expect(states[0].dicePool).toHaveLength(2);
    expect(states[0].round).toBe(0);
    // Snapshot 1 closes the round: three dice again, and the PRNG has advanced.
    expect(states[1].dicePool).toHaveLength(3);
    expect(states[1].round).toBe(1);
    expect(states[1].rng).not.toBe(states[0].rng);
    // Every round opens with a full pool and closes short of one.
    for (const s of states) expect(s.dicePool!.length).toBe(s.turnIndex === 0 ? 3 : 2);
  });

  it("leaves games without action dice unaffected (regression)", () => {
    const noDice = { ...wotr, actionDice: undefined, moves: wotr.moves.map((m) => ({ ...m, requiresDie: undefined })) };
    const init = createInitialState(noDice as GameDefinition);
    expect(init.dicePool).toBeUndefined();
    expect(legalMoves(noDice as GameDefinition, init)).toEqual([{ rule: "step", piece: "ring", to: "r1c0" }]);
  });
});
