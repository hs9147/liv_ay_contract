import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, legalMovesFor, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import cpDef from "../fixtures/chess-promotion-mini/definition.json";
import cpReplay from "../fixtures/chess-promotion-mini/replay.json";

const chess = assertDefinition(cpDef) as GameDefinition;
const commands = cpReplay.commands as Command[];
const upTo = (n: number) => replay(chess, commands.slice(0, n)).at(-1)!;

describe("chess-promotion-mini — E.moveEffects (an effect feeds back into rule filtering)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(chess)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(chess, commands)).toEqual(cpReplay.snapshots);
  });

  it("does not fire mid-board: the when gate holds the effect back", () => {
    // Two pushes in, the pawn is still a pawn — same rule, same effects, gate not met.
    expect(upTo(3).kinds).toBeUndefined();
  });

  it("fires exactly on the far rank", () => {
    expect(upTo(5).kinds).toEqual({ pawn: "queen" });
  });

  it("redirects every kind-filtered rule to the new kind", () => {
    // Before: one creeping forward move. After: the same piece id slides backward,
    // sideways and diagonally — the pawn rule no longer matches it, the queen rule does.
    expect(legalMoves(chess, upTo(4)).map((m) => m.to)).toEqual(["r3c0"]);
    const promoted = upTo(6);
    expect(legalMovesFor(chess, promoted, "A").map((m) => m.to)).toEqual(["r0c0", "r1c0", "r2c0", "r2c1", "r3c1"]);
  });

  it("wins with powers the printed kind never had", () => {
    const final = replay(chess, commands).at(-1)!;
    expect(final.pieces.king).toBeNull(); // a pawn cannot capture at all in this reduction
    expect(final.winner).toBe("A");
  });

  it("advertises the effect on the legal move, like die and cost (regression)", () => {
    const [first] = legalMoves(chess, createInitialState(chess));
    expect(first.effects).toEqual([{ op: "transformKind", kind: "queen" }]);
    expect(first.when).toEqual({ farRank: true });
  });
});
