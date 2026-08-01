import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import dsDef from "../fixtures/chess-double-step-mini/definition.json";
import dsReplay from "../fixtures/chess-double-step-mini/replay.json";

const chess = assertDefinition(dsDef) as GameDefinition;
const commands = dsReplay.commands as Command[];
const mv = (piece: string, to: string): Command => ({ type: "move", piece, to });

describe("chess-double-step-mini — E.unmovedOnly (a rule that closes the first time you move)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(chess)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(chess, commands)).toEqual(dsReplay.snapshots);
  });

  it("offers both distances to a pawn that has never moved", () => {
    // r1c0 appears from both rules — the same square offered twice is two rules agreeing.
    expect(new Set(legalMoves(chess, createInitialState(chess)).map((m) => m.to))).toEqual(
      new Set(["r1c0", "r2c0"]),
    );
  });

  it("closes the double step forever after the first move", () => {
    const after = replay(chess, commands.slice(0, 2)).at(-1)!;
    expect(after.moved).toEqual({ pawnA: true, pawnB: true });
    expect(legalMoves(chess, after).map((m) => m.to)).toEqual(["r3c0"]); // a single push, nothing else
  });

  it("records exactly the pieces that moved, as they move", () => {
    const states = replay(chess, commands);
    expect(states[0].moved).toEqual({ pawnA: true });
    expect(states[1].moved).toEqual({ pawnA: true, pawnB: true });
  });

  it("wins the race by the tempo the double step grants", () => {
    expect(replay(chess, commands).at(-1)!.winner).toBe("A");
  });

  it("loses the same race by declining it", () => {
    // A pushes one square instead; B doubles, and the four-square journey costs A the game.
    const declined = replay(chess, [
      mv("pawnA", "r1c0"), mv("pawnB", "r2c1"),
      mv("pawnA", "r2c0"), mv("pawnB", "r1c1"),
      mv("pawnA", "r3c0"), mv("pawnB", "r0c1"),
    ]).at(-1)!;
    expect(declined.winner).toBe("B");
  });
});
