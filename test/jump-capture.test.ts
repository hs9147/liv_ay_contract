import { describe, it, expect } from "vitest";
import { createInitialState, legalMovesFor, replay, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import ckDef from "../fixtures/checkers-mini/definition.json";
import ckReplay from "../fixtures/checkers-mini/replay.json";

const ck = assertDefinition(ckDef) as GameDefinition;

// Base pieces for constructed positions on the 5x5 board.
function state(pieces: Record<string, string | null>, turnIndex = 0): GameState {
  return { status: "playing", winner: null, turnIndex, pieces };
}

describe("checkers-mini — E.jump-capture", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(ck)).not.toThrow();
  });

  it("wins by a jump that removes the leapt piece (Golden Replay)", () => {
    expect(replay(ck, ckReplay.commands as Command[])).toEqual(ckReplay.snapshots);
  });

  it("offers a quiet step and a jump when an enemy sits diagonally ahead", () => {
    // a1 at (1,1); enemy b1 at (2,2); landing (3,3) empty.
    const moves = legalMovesFor(ck, state({ a1: "r1c1", b1: "r2c2" }), "A");
    expect(moves).toEqual([
      { rule: "jump-capture", piece: "a1", to: "r3c3", captures: "b1" },
      { rule: "step", piece: "a1", to: "r2c0" },
    ]);
  });

  it("cannot jump when the landing square is occupied", () => {
    const moves = legalMovesFor(ck, state({ a1: "r1c1", b1: "r2c2", b2: "r3c3" }), "A");
    expect(moves.some((m) => m.rule === "jump-capture")).toBe(false);
  });

  it("men jump forward only — a backward enemy is not jumpable", () => {
    // Enemy diagonally behind A's man (A faces +y): no jump vector covers it.
    const moves = legalMovesFor(ck, state({ a1: "r2c2", b1: "r1c1" }), "A");
    expect(moves.some((m) => m.rule === "jump-capture")).toBe(false);
  });
});
