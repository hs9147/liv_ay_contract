import { describe, it, expect } from "vitest";
import {
  applyCommand,
  createInitialState,
  legalMovesFor,
  pseudoMovesFor,
  isThreatened,
  replay,
  assertDefinition,
  assertSupported,
} from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import cmDef from "../fixtures/checkmate-mini/definition.json";
import cmReplay from "../fixtures/checkmate-mini/replay.json";

const cm = assertDefinition(cmDef) as GameDefinition;

describe("checkmate-mini — sliding + royal check + isThreatened + all()", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(cm)).not.toThrow();
  });

  it("mates in one: all(isThreatened, noLegalMoves) for the active player", () => {
    expect(replay(cm, cmReplay.commands as Command[])).toEqual(cmReplay.snapshots);
  });

  it("isThreatened flips from false (before) to true once the rook checks", () => {
    const start = createInitialState(cm);
    expect(isThreatened(cm, start, "B")).toBe(false);
    // Same position with the rook delivering check, as an ongoing state.
    const checked: GameState = {
      status: "playing",
      winner: null,
      turnIndex: 1,
      pieces: { wk: "r1c0", wr: "r3c3", bk: "r3c0" },
    };
    expect(isThreatened(cm, checked, "B")).toBe(true);
    // And the real move ends the game with White winning (checkmate).
    const mated = applyCommand(cm, start, { type: "move", piece: "wr", to: "r3c3" });
    expect(mated.status).toBe("ended");
    expect(mated.winner).toBe("W");
  });

  it("king-safety: a king in check may only play check-escaping moves", () => {
    // Black king on r3c0 checked by the rook along the top rank; wk parked away.
    const checked: GameState = {
      status: "playing",
      winner: null,
      turnIndex: 1,
      pieces: { wk: "r0c0", wr: "r3c3", bk: "r3c0" },
    };
    // Pseudo-moves include staying on the top rank (r3c1); legal moves exclude it.
    expect(pseudoMovesFor(cm, checked, "B").map((m) => m.to)).toContain("r3c1");
    expect(legalMovesFor(cm, checked, "B")).toEqual([
      { rule: "step", piece: "bk", to: "r2c0" },
      { rule: "step", piece: "bk", to: "r2c1" },
    ]);
  });

  it("stalemate: not in check but no legal move -> draw", () => {
    // White to move; sliding the rook to r2c3 leaves the black king boxed but not checked.
    const pre: GameState = {
      status: "playing",
      winner: null,
      turnIndex: 0,
      pieces: { wk: "r3c2", wr: "r0c3", bk: "r3c0" },
    };
    const out = applyCommand(cm, pre, { type: "move", piece: "wr", to: "r2c3" });
    expect(out.status).toBe("ended");
    expect(out.winner).toBeNull();
  });
});
