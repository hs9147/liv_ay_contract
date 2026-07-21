import { describe, it, expect } from "vitest";
import {
  applyCommand,
  createInitialState,
  legalMoves,
  lineOfN,
  replay,
  assertDefinition,
  assertSupported,
} from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import tttDef from "../fixtures/tic-tac-toe/definition.json";
import tttReplay from "../fixtures/tic-tac-toe/replay.json";
import gomokuDef from "../fixtures/gomoku/definition.json";

const ttt = assertDefinition(tttDef) as GameDefinition;

describe("tic-tac-toe — cells A.squareGrid + E.place + J.lineOfN", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(ttt)).not.toThrow();
  });

  it("opens with a place onto each of the 9 empty cells", () => {
    const moves = legalMoves(ttt, createInitialState(ttt));
    expect(moves).toHaveLength(9);
    expect(moves.every((m) => m.rule === "place")).toBe(true);
    expect(moves.map((m) => m.to)).toContain("r1c1");
  });

  it("matches the Golden Replay snapshots exactly (X wins top row)", () => {
    expect(replay(ttt, tttReplay.commands as Command[])).toEqual(tttReplay.snapshots);
  });

  it("is deterministic", () => {
    const cmds = tttReplay.commands as Command[];
    expect(replay(ttt, cmds)).toEqual(replay(ttt, cmds));
  });

  it("ends in a draw when the board fills with no line (noLegalMoves)", () => {
    // X O X / X O O / O X X — no three-in-a-row for either side.
    const cmds: Command[] = [
      { type: "place", to: "r0c0" }, // X
      { type: "place", to: "r0c1" }, // O
      { type: "place", to: "r0c2" }, // X
      { type: "place", to: "r1c1" }, // O
      { type: "place", to: "r1c0" }, // X
      { type: "place", to: "r1c2" }, // O
      { type: "place", to: "r2c1" }, // X
      { type: "place", to: "r2c0" }, // O
      { type: "place", to: "r2c2" }, // X
    ];
    const final = replay(ttt, cmds).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.winner).toBeNull();
  });

  it("rejects placing on an occupied cell", () => {
    const s1 = applyCommand(ttt, createInitialState(ttt), { type: "place", to: "r1c1" });
    expect(() => applyCommand(ttt, s1, { type: "place", to: "r1c1" })).toThrow(/ILLEGAL_MOVE/);
  });
});

describe("gomoku — same cells, data only (5x5, n=5)", () => {
  const gomoku = assertDefinition(gomokuDef) as GameDefinition;

  it("is a different game from the identical cell set, no engine change", () => {
    expect(() => assertSupported(gomoku)).not.toThrow();
    // X fills the top row of five; O fills the row below.
    const cmds: Command[] = [
      { type: "place", to: "r0c0" },
      { type: "place", to: "r1c0" },
      { type: "place", to: "r0c1" },
      { type: "place", to: "r1c1" },
      { type: "place", to: "r0c2" },
      { type: "place", to: "r1c2" },
      { type: "place", to: "r0c3" },
      { type: "place", to: "r1c3" },
      { type: "place", to: "r0c4" },
    ];
    const final = replay(gomoku, cmds).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.winner).toBe("X");
    expect(lineOfN(gomoku, final, "X", 5)).toBe(true);
    // The same five-in-a-row is not a win under tic-tac-toe's n=3? It is >=3, so
    // confirm gomoku's n=5 is what's enforced: four in a row is not yet a win.
    const four = replay(gomoku, cmds.slice(0, 7)).at(-1)!;
    expect(four.status).toBe("playing");
  });
});
