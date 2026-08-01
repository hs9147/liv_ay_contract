import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, legalMovesFor, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import epDef from "../fixtures/chess-en-passant-mini/definition.json";
import epReplay from "../fixtures/chess-en-passant-mini/replay.json";

const chess = assertDefinition(epDef) as GameDefinition;
const commands = epReplay.commands as Command[];
const mv = (piece: string, to: string): Command => ({ type: "move", piece, to });

describe("chess-en-passant-mini — E.lastMoveGuard (a window the next move closes)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(chess)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(chess, commands)).toEqual(epReplay.snapshots);
  });

  it("offers nothing while no move has passed over a square", () => {
    // lastMove is null at setup, so the guarded rule is silent; only push/double exist.
    expect(new Set(legalMoves(chess, createInitialState(chess)).map((m) => m.to))).toEqual(
      new Set(["r1c0", "r2c0"]),
    );
  });

  it("opens exactly on the flown-over square after the double step", () => {
    const afterDash = replay(chess, commands.slice(0, 2)).at(-1)!;
    expect(afterDash.lastMove).toEqual({ piece: "pawnB", from: "r3c1", to: "r1c1" });
    const enPassant = legalMoves(chess, afterDash).find((m) => m.effects);
    expect(enPassant?.to).toBe("r2c1"); // the square pawnB flew over — not where it stands
  });

  it("removes the piece that rushed past, not one on the destination", () => {
    const final = replay(chess, commands).at(-1)!;
    expect(final.pieces.pawnA).toBe("r2c1"); // white stands on the empty square it stepped to
    expect(final.pieces.pawnB).toBeNull(); // the pawn that was on r1c1 is gone
    expect(final.winner).toBe("A");
  });

  it("closes the window the moment any move overwrites lastMove", () => {
    const missed = replay(chess, [mv("pawnA", "r1c0"), mv("pawnB", "r1c1"), mv("pawnA", "r2c0")]);
    // A declined; A's own move is now the lastMove (distance 1, nothing flown over).
    expect(legalMovesFor(chess, missed.at(-1)!, "A").map((m) => m.to)).toEqual(["r3c0"]);
  });

  it("makes missing the window cost the race the double step started", () => {
    const lost = replay(chess, [
      mv("pawnA", "r1c0"), mv("pawnB", "r1c1"),
      mv("pawnA", "r2c0"), mv("pawnB", "r0c1"),
    ]).at(-1)!;
    expect(lost.winner).toBe("B"); // raceToGoal — the dash finishes
  });

  it("does not open for a single-square move (regression)", () => {
    // B pushes one square: nothing is flown over, so no en passant against it.
    const afterPush = replay(chess, [mv("pawnA", "r1c0"), mv("pawnB", "r2c1")]).at(-1)!;
    expect(legalMoves(chess, afterPush).find((m) => m.effects)).toBeUndefined();
  });
});
