import { describe, it, expect } from "vitest";
import {
  applyCommand,
  createInitialState,
  legalMoves,
  elimination,
  raceToGoal,
  replay,
  assertDefinition,
  assertSupported,
} from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import btDef from "../fixtures/breakthrough/definition.json";
import btReplay from "../fixtures/breakthrough/replay.json";

const bt = assertDefinition(btDef) as GameDefinition;

describe("breakthrough — cells E.step + capture + J.raceToGoal/elimination", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(bt)).not.toThrow();
  });

  it("offers a forward advance and a diagonal capture from the start", () => {
    const moves = legalMoves(bt, createInitialState(bt));
    // a1 at (0,0): advance to r1c0 (empty), and take r1c1 (captures b1).
    expect(moves).toEqual([
      { rule: "step", piece: "a1", to: "r1c0" },
      { rule: "step", piece: "a1", to: "r1c1", captures: "b1" },
    ]);
  });

  it("matches the Golden Replay (capture then race to the far rank)", () => {
    expect(replay(bt, btReplay.commands as Command[])).toEqual(btReplay.snapshots);
  });

  it("removes the captured piece from the board", () => {
    const s1 = applyCommand(bt, createInitialState(bt), { type: "move", piece: "a1", to: "r1c1" });
    expect(s1.pieces.b1).toBeNull();
  });

  it("forbids a straight-ahead capture (capture is diagonal only)", () => {
    // Put a1 directly behind b1: a1 at (1,0), b1 at (1,1). Straight move needs an
    // empty target, so it is blocked; no capture rule covers the straight vector.
    const s0 = createInitialState(bt);
    const blocked = { ...s0, pieces: { ...s0.pieces, a1: "r0c1", b1: "r1c1" } };
    expect(() => applyCommand(bt, blocked, { type: "move", piece: "a1", to: "r1c1" })).toThrow(/ILLEGAL_MOVE/);
  });

  it("elimination primitive: subject wins once every opponent piece is off-board", () => {
    const s0 = createInitialState(bt);
    const noB = { ...s0, pieces: { ...s0.pieces, b1: null, b2: null } };
    expect(elimination(bt, noB, "A")).toBe(true);
    expect(elimination(bt, s0, "A")).toBe(false);
  });

  it("raceToGoal primitive respects owner-relative facing", () => {
    const s0 = createInitialState(bt);
    const aAtFar = { ...s0, pieces: { ...s0.pieces, a1: "r2c0" } }; // A (faces +y) on y=2
    expect(raceToGoal(bt, aAtFar, "A")).toBe(true);
    expect(raceToGoal(bt, aAtFar, "B")).toBe(false); // B's goal is y=0
  });
});
