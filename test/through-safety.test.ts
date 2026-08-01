import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMovesFor, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import ccDef from "../fixtures/chess-castling-mini/definition.json";
import ccReplay from "../fixtures/chess-castling-mini/replay.json";

const chess = assertDefinition(ccDef) as GameDefinition;
const after = (n: number) => replay(chess, (ccReplay.commands as Command[]).slice(0, n)).at(-1)! as GameState;
const kingMoves = (state: GameState) =>
  legalMovesFor(chess, state, "A")
    .filter((m) => m.piece === "king")
    .map((m) => m.to);

describe("chess-castling-mini — E.throughSafety + movePiece (castling as data)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(chess)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(chess, ccReplay.commands as Command[])).toEqual(ccReplay.snapshots);
  });

  it("refuses to castle through the enemy's reach", () => {
    // Every square is empty and both pieces are unmoved — the enemy rook's cover
    // of the transit square r0c2 is the only reason r0c3 is not on offer.
    expect(kingMoves(createInitialState(chess))).toEqual(["r0c0", "r0c2", "r1c1"]);
  });

  it("offers the castle the moment the cover leaves", () => {
    expect(kingMoves(after(2))).toContain("r0c3");
  });

  it("moves two pieces with one command and closes both histories", () => {
    const castled = after(3);
    expect(castled.pieces.king).toBe("r0c3");
    expect(castled.pieces.rookA).toBe("r0c2");
    expect(castled.moved).toMatchObject({ king: true, rookA: true });
  });

  it("dies once the king has moved — and once the rook has", () => {
    const ready = after(2);
    expect(kingMoves({ ...ready, moved: { ...ready.moved, king: true } })).not.toContain("r0c3");
    expect(kingMoves({ ...ready, moved: { ...ready.moved, rookA: true } })).not.toContain("r0c3");
  });

  it("refuses a transit square that is merely occupied — even by a friend", () => {
    const ready = after(2);
    expect(kingMoves({ ...ready, pieces: { ...ready.pieces, pawn: "r0c2" } })).not.toContain("r0c3");
  });

  it("refuses to castle out of an attacked square", () => {
    // The enemy rook drops onto the king's own file: the from-square is now in
    // its reach, and the castle vanishes while the plain king steps remain.
    const ready = after(2);
    const checked = { ...ready, pieces: { ...ready.pieces, rookB: "r2c1" } };
    expect(kingMoves(checked)).not.toContain("r0c3");
  });

  it("wins the race by exactly the tempo the compound saved", () => {
    const final = replay(chess, ccReplay.commands as Command[]).at(-1)!;
    expect(final.pieces.rookA).toBe("r3c2");
    expect(final.winner).toBe("A");
  });
});
