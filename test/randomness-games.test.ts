import { describe, it, expect } from "vitest";
import { createInitialState, legalMoves, applyCommand, replay, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import pigDef from "../fixtures/pig/definition.json";
import pigReplay from "../fixtures/pig/replay.json";

const pig = assertDefinition(pigDef) as GameDefinition;

describe("pig — axis H (seeded RNG) + press-luck turn continuation", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(pig)).not.toThrow();
  });

  it("seeds the PRNG and offers roll/hold each turn", () => {
    const s0 = createInitialState(pig);
    expect(s0.rng).toBe(42);
    expect(s0.pending).toBe(0);
    expect(s0.points).toEqual({ A: 0, B: 0 });
    expect(legalMoves(pig, s0)).toEqual([{ rule: "hold" }, { rule: "roll" }]);
  });

  it("matches the Golden Replay exactly (bust, accumulate, hold to win)", () => {
    expect(replay(pig, pigReplay.commands as Command[])).toEqual(pigReplay.snapshots);
  });

  it("is deterministic — same seed + commands reproduce the same states", () => {
    const cmds = pigReplay.commands as Command[];
    expect(replay(pig, cmds)).toEqual(replay(pig, cmds));
  });

  it("a bust (rolling a 1) passes the turn with nothing banked", () => {
    const s1 = applyCommand(pig, createInitialState(pig), { type: "roll" }); // seed 42 -> die 1
    expect(s1.turnIndex).toBe(1); // turn passed A -> B
    expect(s1.pending).toBe(0);
    expect(s1.points).toEqual({ A: 0, B: 0 });
  });

  it("a non-bust roll keeps the same player's turn (press-your-luck)", () => {
    // From B's turn after A busts: B rolls a 2, still B to move.
    const afterBust = applyCommand(pig, createInitialState(pig), { type: "roll" });
    const bRolled = applyCommand(pig, afterBust, { type: "roll" });
    expect(bRolled.turnIndex).toBe(1); // still B
    expect(bRolled.pending).toBe(2);
  });
});
