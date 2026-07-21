import { describe, it, expect } from "vitest";
import {
  createInitialState,
  legalMoves,
  legalMovesFor,
  replay,
  assertDefinition,
  assertSupported,
} from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import fhDef from "../fixtures/fox-and-hounds/definition.json";
import fhReplay from "../fixtures/fox-and-hounds/replay.json";

const fh = assertDefinition(fhDef) as GameDefinition;

describe("fox-and-hounds — typed per-kind movement (axis B)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(fh)).not.toThrow();
  });

  it("moves each kind by its own rule", () => {
    const s0 = createInitialState(fh);
    // Fox (all four diagonals from (1,0)): only the two forward diagonals are on-board.
    expect(legalMoves(fh, s0)).toEqual([
      { rule: "step", piece: "fox", to: "r1c0" },
      { rule: "step", piece: "fox", to: "r1c2" },
    ]);
    // A hound moves diagonally forward only (toward y=0), never the fox's backward diagonals.
    const houndMoves = legalMovesFor(fh, s0, "H");
    expect(houndMoves).toEqual([
      { rule: "step", piece: "h1", to: "r1c1" },
      { rule: "step", piece: "h2", to: "r1c1" },
    ]);
  });

  it("matches the Golden Replay (fox reaches the far rank)", () => {
    expect(replay(fh, fhReplay.commands as Command[])).toEqual(fhReplay.snapshots);
  });

  it("credits raceToGoal to the fox by literal-player subject, not whoever last moved", () => {
    const final = replay(fh, fhReplay.commands as Command[]).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.winner).toBe("F");
  });
});
